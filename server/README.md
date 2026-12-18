# WiFiPass API starter

This is a local development API for administrator sign-in, plans, voucher generation, and voucher validation.

## Requirements
- Node.js 20 or newer
- Windows 11, macOS, or Linux

## Run locally on Windows 11
1. Open PowerShell in the repository's `server` folder.
2. Install dependencies:

   ```powershell
   npm install
   ```

3. Copy the environment template and edit it:

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

4. Set a long random `JWT_SECRET` (at least 32 characters), a private admin email and a strong unique admin password. Keep `HOST=127.0.0.1` for local-only testing.
5. Start the API:

   ```powershell
   npm start
   ```

6. Check `http://127.0.0.1:3001/api/v1/health`.

## API routes
- `GET /api/v1/health` — service health and gateway connection status
- `GET /api/v1/plans` — active plans
- `POST /api/v1/auth/login` — admin sign-in; JSON body: `{"email":"...","password":"..."}`
- `GET /api/v1/admin/vouchers` — list recent vouchers; requires Bearer token
- `POST /api/v1/admin/vouchers` — generate 1–100 vouchers; JSON body: `{"planId":1,"quantity":10}`; requires Bearer token
- `POST /api/v1/vouchers/validate` — JSON body: `{"code":"WP-ABCDE-12345"}`; checks a voucher without redeeming it

## Important limitations
- This is a development API, not a production deployment.
- Voucher codes are stored as SHA-256 hashes; the full code is returned only once when generated.
- The initial admin is created from environment variables on first startup. Changing those variables later does not rotate an existing admin password.
- There is no payment integration, customer-facing frontend integration, RADIUS integration, or captive-portal gateway integration yet.
- A successful validation response explicitly reports `gatewayAction: "NOT_CONNECTED"`. It does not authorize internet access, mark a voucher used, or disconnect a client.
- Keep the API bound to localhost during testing. Do not expose it publicly or put the `.env` file in GitHub.

## Next production requirements
Use a compatible router/gateway as the enforcement point. It must control DHCP/DNS and forwarding for a separate customer network, call a secure WiFiPass authorization endpoint, track client sessions, and revoke access at expiry. The API must be extended with gateway-specific authentication, transactional redemption, audit logs, backups, HTTPS and operational monitoring before production.
