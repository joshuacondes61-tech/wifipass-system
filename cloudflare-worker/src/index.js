const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });

const encoder = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes)))
  .replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const fromB64url = value => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - value.length % 4) % 4)), c => c.charCodeAt(0));

async function sha256(value) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(value));
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}
async function passwordHash(password, saltHex) {
  const salt = saltHex ? Uint8Array.from(saltHex.match(/.{2}/g).map(x => parseInt(x, 16))) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), { name: "PBKDF2" }, false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 100000, hash: { name: "SHA-256" } }, key, 256);
  const saltString = [...salt].map(x => x.toString(16).padStart(2, "0")).join("");
  return { encoded: saltString + ":" + b64url(bits), saltString };
}
async function verifyPassword(password, stored) {
  const [salt, expected] = String(stored).split(":");
  if (!salt || !expected) return false;
  const actual = await passwordHash(password, salt);
  return actual.encoded.split(":")[1] === expected;
}
async function signToken(admin, secret) {
  const header = b64url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
  const now = Math.floor(Date.now() / 1000);
  const payload = b64url(encoder.encode(JSON.stringify({ sub: String(admin.id), email: admin.email, iat: now, exp: now + 28800, iss: "wifipass-api" })));
  const data = header + "." + payload;
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(data));
  return data + "." + b64url(signature);
}
async function verifyToken(token, secret) {
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return null;
    const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    const valid = await crypto.subtle.verify("HMAC", key, fromB64url(parts[2]), encoder.encode(parts[0] + "." + parts[1]));
    if (!valid) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(parts[1])));
    if (payload.iss !== "wifipass-api" || payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch { return null; }
}
function makeCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(5));
  const raw = [...bytes].map(x => x.toString(16).padStart(2, "0")).join("").toUpperCase();
  return "WP-" + raw.slice(0, 5) + "-" + raw.slice(5);
}
async function readBody(request) {
  try { return await request.json(); } catch { return {}; }
}
async function requireAdmin(request, env) {
  const auth = request.headers.get("authorization") || "";
  if (!auth.startsWith("Bearer ")) return null;
  return verifyToken(auth.slice(7), env.JWT_SECRET || "");
}
function corsHeaders(request, env) {
  const origin = request.headers.get("origin");
  const allowed = (env.CORS_ORIGIN || "").split(",").map(x => x.trim()).filter(Boolean);
  const headers = { "access-control-allow-methods": "GET,POST,OPTIONS", "access-control-allow-headers": "Content-Type,Authorization,x-bootstrap-token" };
  if (origin && (allowed.includes("*") || allowed.includes(origin))) headers["access-control-allow-origin"] = origin;
  return headers;
}
async function handle(request, env) {
  if (!env.DB) return json({ error: "database_not_configured", message: "Bind your D1 database as DB in wrangler.toml." }, 503);
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32) return json({ error: "configuration_error", message: "Set JWT_SECRET as a Worker secret with at least 32 characters." }, 503);
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;

  if (method === "GET" && path === "/api/v1/health") {
    return json({ ok: true, service: env.APP_NAME || "WiFiPass API", databaseConnected: true, gatewayConnected: false, note: "Voucher management is online. Internet access is not controlled until a compatible captive-portal gateway is integrated." });
  }
  if (method === "POST" && path === "/api/v1/setup/bootstrap") {
    const setupToken = request.headers.get("x-bootstrap-token") || "";
    if (!env.BOOTSTRAP_ADMIN_TOKEN || setupToken.length < 32 || setupToken !== env.BOOTSTRAP_ADMIN_TOKEN) {
      return json({ error: "forbidden", message: "Bootstrap token is missing or incorrect." }, 403);
    }
    const existing = await env.DB.prepare("SELECT COUNT(*) AS total FROM admins").first();
    if (Number(existing?.total || 0) > 0) return json({ error: "setup_locked", message: "An administrator already exists. Bootstrap is permanently locked." }, 409);
    const body = await readBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12) {
      return json({ error: "invalid_request", message: "Provide a valid email and a password with at least 12 characters." }, 400);
    }
    const hashed = await passwordHash(password);
    await env.DB.prepare("INSERT INTO admins(email,password_hash) VALUES(?,?)").bind(email, hashed.encoded).run();
    return json({ ok: true, message: "Initial administrator created. Remove the BOOTSTRAP_ADMIN_TOKEN secret now." }, 201);
  }
  if (method === "GET" && path === "/api/v1/plans") {
    const { results } = await env.DB.prepare("SELECT id,name,duration_minutes AS durationMinutes,price_centavos AS priceCentavos FROM plans WHERE active=1 ORDER BY id").all();
    return json({ plans: results });
  }
  if (method === "POST" && path === "/api/v1/auth/login") {
    const body = await readBody(request);
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const admin = await env.DB.prepare("SELECT id,email,password_hash FROM admins WHERE email=?").bind(email).first();
    if (!admin || !(await verifyPassword(password, admin.password_hash))) return json({ error: "invalid_credentials", message: "Email or password is incorrect." }, 401);
    return json({ token: await signToken(admin, env.JWT_SECRET), tokenType: "Bearer", expiresIn: 28800, admin: { email: admin.email } });
  }
  if (path.startsWith("/api/v1/admin/")) {
    const admin = await requireAdmin(request, env);
    if (!admin) return json({ error: "unauthorized", message: "Please sign in again." }, 401);
    if (method === "GET" && path === "/api/v1/admin/vouchers") {
      const { results } = await env.DB.prepare(`SELECT v.id,v.code_hint AS codeHint,v.status,v.created_at AS createdAt,p.name AS planName,p.duration_minutes AS durationMinutes,p.price_centavos AS priceCentavos FROM vouchers v JOIN plans p ON p.id=v.plan_id ORDER BY v.id DESC LIMIT 500`).all();
      return json({ vouchers: results });
    }
    if (method === "POST" && path === "/api/v1/admin/vouchers") {
      const body = await readBody(request);
      const planId = Number(body.planId);
      const quantity = Number(body.quantity || 1);
      if (!Number.isInteger(planId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 100) return json({ error: "invalid_request", message: "Choose a valid plan and quantity from 1 to 100." }, 400);
      const plan = await env.DB.prepare("SELECT id,name,duration_minutes,price_centavos FROM plans WHERE id=? AND active=1").bind(planId).first();
      if (!plan) return json({ error: "plan_not_found" }, 404);
      const created = [];
      for (let i = 0; i < quantity; i++) {
        let inserted = false;
        for (let attempt = 0; attempt < 4 && !inserted; attempt++) {
          const code = makeCode();
          try {
            await env.DB.prepare("INSERT INTO vouchers(code_hash,code_hint,plan_id) VALUES(?,?,?)").bind(await sha256(code), code.slice(-4), plan.id).run();
            created.push({ code, planName: plan.name, durationMinutes: plan.duration_minutes, priceCentavos: plan.price_centavos });
            inserted = true;
          } catch (error) {
            if (!String(error).includes("UNIQUE")) throw error;
          }
        }
        if (!inserted) throw new Error("Could not generate a unique voucher code.");
      }
      return json({ created, warning: "Codes are shown only once. This API does not activate or enforce internet access." }, 201);
    }
  }
  if (method === "POST" && path === "/api/v1/vouchers/validate") {
    const body = await readBody(request);
    const code = String(body.code || "").trim().toUpperCase();
    if (!/^WP-[A-F0-9]{5}-[A-F0-9]{5}$/.test(code)) return json({ valid: false, reason: "invalid_format" }, 400);
    const voucher = await env.DB.prepare("SELECT v.status,p.name AS planName,p.duration_minutes AS durationMinutes FROM vouchers v JOIN plans p ON p.id=v.plan_id WHERE v.code_hash=?").bind(await sha256(code)).first();
    if (!voucher) return json({ valid: false, reason: "not_found" }, 404);
    if (voucher.status !== "available") return json({ valid: false, reason: voucher.status }, 409);
    return json({ valid: true, plan: { name: voucher.planName, durationMinutes: voucher.durationMinutes }, gatewayAction: "NOT_CONNECTED", message: "Voucher is valid, but no internet session has been authorized. A compatible captive-portal gateway must complete redemption." });
  }
  return json({ error: "not_found", message: "Route not found." }, 404);
}
export default {
  async fetch(request, env) {
    const headers = corsHeaders(request, env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    try {
      const response = await handle(request, env);
      const merged = new Headers(response.headers);
      for (const [key, value] of Object.entries(headers)) merged.set(key, value);
      merged.set("x-content-type-options", "nosniff");
      merged.set("referrer-policy", "no-referrer");
      return new Response(response.body, { status: response.status, headers: merged });
    } catch (error) {
      console.error("WiFiPass API error:", {
        name: error?.name || "Error",
        message: error?.message || String(error),
        stack: error?.stack || null
      });
      const response = json({ error: "server_error", message: "Temporary diagnostic: " + String(error?.name || "Error") + ": " + String(error?.message || error).slice(0, 240) }, 500);
      const merged = new Headers(response.headers);
      for (const [key, value] of Object.entries(headers)) merged.set(key, value);
      merged.set("x-content-type-options", "nosniff");
      merged.set("referrer-policy", "no-referrer");
      return new Response(response.body, { status: response.status, headers: merged });
    }
  }
};
