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
- Add secret `BOOTSTRAP_ADMIN_TOKEN`: a separate random value of at least 32 characters. It is used only once to create the first admin.
- Add variable `CORS_ORIGIN`: your exact published Pages site origin, e.g. `https://YOUR-SITE.pages.dev`. Do not use a wildcard for a public admin portal.

## 5. Create the first admin (one time)
After deploying and setting the secrets, send a POST request to `https://YOUR-WORKER.workers.dev/api/v1/setup/bootstrap` with header `x-bootstrap-token: YOUR_BOOTSTRAP_ADMIN_TOKEN` and JSON body:

```json
{"email":"your-private-admin-email@example.com","password":"a-unique-password-at-least-12-chars"}
```

Use an API client such as the browser-based Cloudflare API playground or a REST client. This route only works while the admins table is empty. After it succeeds, delete the `BOOTSTRAP_ADMIN_TOKEN` secret from Worker settings. Passwords are stored as PBKDF2-SHA256 hashes, never plaintext.

## API
- `GET /api/v1/health`
- `GET /api/v1/plans`
- `POST /api/v1/auth/login` — JSON: `{"email":"...","password":"..."}`
- `GET /api/v1/admin/vouchers` — Bearer token required
- `POST /api/v1/admin/vouchers` — Bearer token; JSON: `{"planId":1,"quantity":10}`
- `POST /api/v1/vouchers/validate` — JSON: `{"code":"WP-ABCDE-12345"}`

## Important limitation
A successful voucher validation is not internet authorization. Health reports `gatewayConnected: false`, and validation returns `gatewayAction: "NOT_CONNECTED"`. The Huawei EchoLife EG8245H5 is not controlled by this Worker. A compatible captive-portal gateway must still enforce client access, start timed sessions and disconnect clients at expiry before this can be sold as voucher-gated Wi-Fi.
