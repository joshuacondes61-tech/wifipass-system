# WiFiPass — Connect. Pay. Surf.

A responsive voucher portal and local demo admin dashboard for a small paid-WiFi business, with a new local API starter.

## Preview
Open `index.html` in a browser, or enable GitHub Pages (Settings → Pages → Deploy from a branch → `main` → `/ (root)`).

## Current features
- Customer voucher-code entry screen
- Demo plan cards and editable plan pricing
- Local demo voucher generation (10 at a time)
- Voucher inventory, search, status and CSV export
- Responsive customer/admin interface
- Browser-local persistence using localStorage

## Hosted backend: Cloudflare Workers + D1

A Cloudflare deployment package is available in [`cloudflare-worker/`](cloudflare-worker/README.md). It includes a D1 schema and Worker API for admin authentication, plans, voucher generation, and voucher validation. Deploy and configure it using the dashboard instructions; no local Node.js installation is needed.

**Important:** The static `index.html` is still a prototype and has not yet been connected to this hosted API. The API also does not control the Huawei router or authorize internet sessions until a compatible captive-portal gateway is integrated.

## New: local backend starter
The `server/` folder contains a Node.js API starter with SQLite storage, admin sign-in, plan listing, voucher generation, and voucher validation. See [server setup instructions](server/README.md).

This API is a development scaffold. It is not yet connected to the static customer/admin interface or a hotspot gateway. Voucher validation does not grant internet access.

## Current network test
The Windows 11 laptop successfully shares its Huawei Wi-Fi internet connection through Windows Mobile Hotspot to a phone. This confirms basic connection sharing only; it does not prove captive-portal enforcement or per-voucher access control.

## Important: demo, not live hotspot control
The existing `index.html` is still a browser-only prototype. Voucher records are stored in the visitor's browser and are not secure or shared between devices. The customer form does not authenticate against the Huawei EchoLife EG8245H5, disconnect clients, limit bandwidth, or grant internet access. Do not sell vouchers based on this demo as if it were already enforcing access.

## Production architecture
A live deployment needs:
1. A compatible hotspot gateway/controller that can enforce captive-portal authentication, session duration and client disconnection.
2. A server-side API and database for administrator accounts, plans, voucher hashes, redemption and session records.
3. A gateway integration (for example, a supported RADIUS/API integration) to authorize and terminate sessions.
4. HTTPS, secure admin authentication, rate limiting, backups and audit logs.

Suggested network layout: ISP Huawei ONT/router → hotspot gateway → separate customer Wi-Fi access point. Keep business devices on a separate private network. Do not factory-reset or change ISP-managed router settings without the ISP's guidance.

## Deployment note
GitHub Pages can host this static prototype only. It cannot run the required server-side API or database. A backend host and compatible network equipment are needed before real customer access can be controlled.

## Security
The demo intentionally has no real admin password or payment collection. Never put router credentials, API secrets, or customer data in frontend JavaScript or a public repository.
