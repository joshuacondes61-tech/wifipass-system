# WiFiPass Windows Gateway Prototype

This branch is a **development-only** Windows 11 gateway prototype. It does not change the live Worker, D1 database, current hotspot, ICS settings, firewall, or network adapters.

## Target topology

- Uplink: existing Wi-Fi connection (currently HYDROGEN 2.0).
- Client network: Windows hosted hotspot (currently GoinsMonter).
- Portal/API: existing WiFiPass Cloudflare Workers + D1.
- Gateway agent: a local Windows service that observes clients and applies/revokes access only after the enforcement mechanism is proven.

## Non-negotiable security rules

1. A voucher is not considered redeemed merely because a browser submits it.
2. Never trust a client-supplied IP or MAC address as proof of identity.
3. Bind a session to a gateway-observed client identity and a server-issued session ID.
4. The gateway must fail closed for new sessions if authorization cannot be verified.
5. Expiry and revocation must be enforced locally even if Cloudflare is temporarily unreachable.
6. Never expose an unauthenticated localhost control endpoint to the hotspot network.
7. Do not install firewall rules, stop ICS, or change the active hotspot as part of diagnostics.

## Prototype stages

1. Read-only network inventory (this branch): record adapter aliases, IPv4 addresses, route, ICS service state, and hotspot-related interfaces.
2. Enforcement proof: on an isolated test client, prove that a gateway-owned rule can block and restore forwarding without disrupting the uplink or host.
3. Captive portal: redirect unauthenticated clients to WiFiPass and allow only the minimum portal/API traffic.
4. Voucher activation: server-side atomic redemption and session creation after gateway identity is verified.
5. Session enforcement: monotonic local expiry timer, revocation, reconnect handling, and safe recovery after restart.
6. Acceptance test: no voucher = no internet; valid voucher = internet; expired/revoked voucher = blocked; API outage = no new authorization.

## Current limitation

Windows Mobile Hotspot + Internet Connection Sharing currently allows internet before voucher login. A portal page alone cannot enforce paid access. This prototype must first prove a reliable Windows traffic-control path. No claim of working captive portal or automatic disconnection is made yet.

## Run the read-only inventory

Open PowerShell as Administrator and run:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\tools\windows\Get-WiFiPassNetworkInventory.ps1
```

The script only reads network configuration and prints a report. It does not change settings.
