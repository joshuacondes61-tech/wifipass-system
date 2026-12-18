# WiFiPass Cloudflare Worker + D1

This is the hosted replacement for the local Node/SQLite API. It runs on Cloudflare Workers and stores data in Cloudflare D1. No Node.js or VS Code is required on the laptop for deployment through the Cloudflare dashboard.

## 1. Create the D1 database
In Cloudflare Dashboard, open **Workers & Pages → D1 SQL Database → Create database**. Name it `wifipass-db`. Open the database's **Console** and run the complete contents of `schema.sql`.

## 2. Create the Worker
Open **Workers & Pages → Create → Worker**, name it `wifipass-api`, then open **Edit code**. Paste the complete contents of `src/index.js` and deploy.

## 3. Bind D1
Open the Worker → **Settings → Bindings → Add → D1 database**.
- Variable name: `DB`
- Database: `wifipass-db`
Save and deploy.

The repository's `wrangler.toml` is provided for a future CLI workflow. The dashboard binding is the important part when deploying without local tools.

## 4. Add secrets and variables
Worker → **Settings → Variables and Secrets**:
- Add secret `JWT_SECRET`: use a unique random value at least 32 characters long. Never commit it to GitHub or put it in frontend JavaScript.
- Add secret `BOOTSTRAP_ADMIN_PASSWORD`: choose a strong unique admin password.
- Add variable `BOOTSTRAP_ADMIN_EMAIL`: your private admin email.
- Add variable `CORS_ORIGIN`: your exact published Pages site origin, e.g. `https://YOUR-SITE.pages.dev`. Do not use a wildcard for a public admin portal.

## 5. Create the first admin
This Worker intentionally does not expose a public admin-registration route. To create the first admin, use the D1 Console after replacing the placeholders below with the email and generated password hash. The password hash format is PBKDF2-SHA256 with 210,000 iterations and a random 16-byte salt. Easiest secure bootstrap: ask me to add a one-time, secret-protected bootstrap route before deploying, then remove it after first use. Do not store a plaintext password in D1.

## API
- `GET /api/v1/health`
- `GET /api/v1/plans`
- `POST /api/v1/auth/login` — JSON: `{"email":"...","password":"..."}`
- `GET /api/v1/admin/vouchers` — Bearer token required
- `POST /api/v1/admin/vouchers` — Bearer token; JSON: `{"planId":1,"quantity":10}`
- `POST /api/v1/vouchers/validate` — JSON: `{"code":"WP-ABCDE-12345"}`

## Important limitation
A successful voucher validation is not internet authorization. Health reports `gatewayConnected: false`, and validation returns `gatewayAction: "NOT_CONNECTED"`. The Huawei EchoLife EG8245H5 is not controlled by this Worker. A compatible captive-portal gateway must still enforce client access, start timed sessions and disconnect clients at expiry before this can be sold as voucher-gated Wi-Fi.
