# WiFiPass — Connect. Pay. Surf.

A responsive voucher portal and local demo admin dashboard for a small paid-WiFi business.

## Preview
Open `index.html` in a browser, or enable GitHub Pages (Settings → Pages → Deploy from a branch → `main` → `/ (root)`).

## Current features
- Customer voucher-code entry screen
- Demo plan cards and editable plan pricing
- Local demo voucher generation (10 at a time)
- Voucher inventory, search, status and CSV export
- Responsive customer/admin interface
- Browser-local persistence using localStorage

## Important: demo, not live hotspot control
This repository currently contains a **front-end prototype**. Voucher records are stored in the visitor's browser and are not secure or shared between devices. The customer form does not authenticate against the Huawei EchoLife EG8245H5, disconnect clients, limit bandwidth, or grant internet access. Do not sell vouchers based on this demo as if it were already enforcing access.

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
