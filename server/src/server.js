require("dotenv").config();
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const rateLimit = require("express-rate-limit");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const Database = require("better-sqlite3");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const required = ["JWT_SECRET", "ADMIN_EMAIL", "ADMIN_PASSWORD"];
for (const key of required) {
  if (!process.env[key]) {
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}
if (process.env.JWT_SECRET.length < 32) {
  console.error("JWT_SECRET must be at least 32 characters.");
  process.exit(1);
}

const app = express();
const port = Number(process.env.PORT || 3001);
const host = process.env.HOST || "127.0.0.1";
const dbFile = path.resolve(process.env.DATABASE_FILE || "./data/wifipass.sqlite");
fs.mkdirSync(path.dirname(dbFile), { recursive: true });
const db = new Database(dbFile);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS plans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK(duration_minutes > 0),
    price_centavos INTEGER NOT NULL CHECK(price_centavos >= 0),
    active INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS vouchers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code_hash TEXT NOT NULL UNIQUE,
    code_hint TEXT NOT NULL,
    plan_id INTEGER NOT NULL REFERENCES plans(id),
    status TEXT NOT NULL DEFAULT 'available' CHECK(status IN ('available','redeemed','disabled')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    redeemed_at TEXT
  );
  CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

const countPlans = db.prepare("SELECT COUNT(*) AS n FROM plans").get().n;
if (!countPlans) {
  const add = db.prepare("INSERT INTO plans(name,duration_minutes,price_centavos) VALUES(?,?,?)");
  const seed = db.transaction(() => {
    add.run("Quick Surf", 60, 500);
    add.run("Study Break", 180, 1000);
    add.run("Half Day", 360, 1500);
    add.run("Day Pass", 720, 2000);
    add.run("Full Day", 1440, 3000);
  });
  seed();
}
const adminEmail = process.env.ADMIN_EMAIL.trim().toLowerCase();
if (!db.prepare("SELECT id FROM admins WHERE email = ?").get(adminEmail)) {
  const passwordHash = bcrypt.hashSync(process.env.ADMIN_PASSWORD, 12);
  db.prepare("INSERT INTO admins(email,password_hash) VALUES(?,?)").run(adminEmail, passwordHash);
}

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",").map(x => x.trim()) : false
}));
app.use(express.json({ limit: "20kb" }));
app.use("/api/", rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: "draft-8", legacyHeaders: false }));
app.use("/api/v1/auth/login", rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: "draft-8", legacyHeaders: false }));

const shaCode = code => crypto.createHash("sha256").update(code).digest("hex");
const makeCode = () => {
  const raw = crypto.randomBytes(5).toString("hex").toUpperCase();
  return `WP-${raw.slice(0,5)}-${raw.slice(5)}`;
};
const signToken = admin => jwt.sign({ sub: String(admin.id), email: admin.email }, process.env.JWT_SECRET, { expiresIn: "8h", issuer: "wifipass-api" });

function requireAdmin(req, res, next) {
  const header = req.get("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET, { issuer: "wifipass-api" });
    req.admin = payload;
    next();
  } catch {
    res.status(401).json({ error: "unauthorized", message: "Please sign in again." });
  }
}

app.get("/api/v1/health", (_req, res) => res.json({
  ok: true,
  service: "WiFiPass API",
  gatewayConnected: false,
  note: "Voucher management API only; internet access is not controlled by this service yet."
}));

app.get("/api/v1/plans", (_req, res) => {
  const plans = db.prepare("SELECT id,name,duration_minutes AS durationMinutes,price_centavos AS priceCentavos FROM plans WHERE active=1 ORDER BY id").all();
  res.json({ plans });
});

app.post("/api/v1/auth/login", (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const admin = db.prepare("SELECT id,email,password_hash FROM admins WHERE email=?").get(email);
  if (!admin || !bcrypt.compareSync(password, admin.password_hash)) {
    return res.status(401).json({ error: "invalid_credentials", message: "Email or password is incorrect." });
  }
  res.json({ token: signToken(admin), tokenType: "Bearer", expiresIn: 28800, admin: { email: admin.email } });
});

app.get("/api/v1/admin/vouchers", requireAdmin, (_req, res) => {
  const vouchers = db.prepare(`
    SELECT v.id,v.code_hint AS codeHint,v.status,v.created_at AS createdAt,
           p.name AS planName,p.duration_minutes AS durationMinutes,p.price_centavos AS priceCentavos
    FROM vouchers v JOIN plans p ON p.id=v.plan_id ORDER BY v.id DESC LIMIT 500
  `).all();
  res.json({ vouchers });
});

app.post("/api/v1/admin/vouchers", requireAdmin, (req, res) => {
  const planId = Number(req.body?.planId);
  const quantity = Number(req.body?.quantity || 1);
  if (!Number.isInteger(planId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
    return res.status(400).json({ error: "invalid_request", message: "Choose a valid plan and quantity from 1 to 100." });
  }
  const plan = db.prepare("SELECT id,name,duration_minutes,price_centavos FROM plans WHERE id=? AND active=1").get(planId);
  if (!plan) return res.status(404).json({ error: "plan_not_found" });

  const created = [];
  const insert = db.prepare("INSERT INTO vouchers(code_hash,code_hint,plan_id) VALUES(?,?,?)");
  const transaction = db.transaction(() => {
    for (let i = 0; i < quantity; i++) {
      const code = makeCode();
      insert.run(shaCode(code), code.slice(-4), plan.id);
      created.push({ code, planName: plan.name, durationMinutes: plan.duration_minutes, priceCentavos: plan.price_centavos });
    }
  });
  transaction();
  res.status(201).json({
    created,
    warning: "Codes are shown only once. This API does not activate or enforce internet access."
  });
});

app.post("/api/v1/vouchers/validate", (req, res) => {
  const code = String(req.body?.code || "").trim().toUpperCase();
  if (!/^WP-[A-F0-9]{5}-[A-F0-9]{5}$/.test(code)) {
    return res.status(400).json({ valid: false, reason: "invalid_format" });
  }
  const voucher = db.prepare(`
    SELECT v.status,p.name AS planName,p.duration_minutes AS durationMinutes
    FROM vouchers v JOIN plans p ON p.id=v.plan_id WHERE v.code_hash=?
  `).get(shaCode(code));
  if (!voucher) return res.status(404).json({ valid: false, reason: "not_found" });
  if (voucher.status !== "available") return res.status(409).json({ valid: false, reason: voucher.status });
  res.json({
    valid: true,
    plan: { name: voucher.planName, durationMinutes: voucher.durationMinutes },
    gatewayAction: "NOT_CONNECTED",
    message: "Voucher is valid, but no internet session has been authorized. A compatible captive-portal gateway must complete redemption."
  });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: "server_error", message: "An unexpected server error occurred." });
});

app.listen(port, host, () => {
  console.log(`WiFiPass API listening on http://${host}:${port}`);
  console.log("Gateway enforcement: NOT CONNECTED");
});
