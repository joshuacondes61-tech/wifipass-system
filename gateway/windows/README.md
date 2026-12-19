# WiFiPass Windows Gateway Prototype

This branch is a **development-only** Windows 11 gateway prototype. It does not change the live Worker, D1 database, current hotspot, ICS settings, firewall, or network adapters.

## Target topology

- Uplink: existing Wi-Fi connection (currently HYDROGEN 2.0).
- Client network: Windows hosted hotspot (currently GoinsMonter).
- Portal/API: existing WiFiPass Cloudflare Workers + D1.
- Gateway agent: a local Windows component that observes clients and may apply/revoke access only after the enforcement mechanism is proven.

## Non-negotiable security rules

1. A voucher is not considered redeemed merely because a browser submits it.
2. Never trust a client-supplied IP or MAC address as proof of identity.
3. Bind a session to a gateway-observed client identity and a server-issued session ID.
4. The gateway must fail closed for new sessions if authorization cannot be verified.
5. Expiry and revocation must be enforced locally even if Cloudflare is temporarily unreachable.
6. Never expose an unauthenticated localhost control endpoint to the hotspot network.
7. Do not install firewall rules, stop ICS, or change the active hotspot as part of diagnostics.

## Prototype stages

1. Read-only network inventory.
2. Loopback-only gateway probe (current stage): expose local health and neighbor-cache observations without controlling traffic.
3. Enforcement proof: on an isolated test client, prove that a gateway-owned rule can block and restore forwarding without disrupting the uplink or host.
4. Captive portal: redirect unauthenticated clients to WiFiPass and allow only the minimum portal/API traffic.
5. Voucher activation: server-side atomic redemption and session creation after gateway identity is verified.
6. Session enforcement: monotonic local expiry timer, revocation, reconnect handling, and safe recovery after restart.
7. Acceptance test: no voucher = no internet; valid voucher = internet; expired/revoked voucher = blocked; API outage = no new authorization.

## Current limitation

Windows Mobile Hotspot + Internet Connection Sharing currently allows internet before voucher login. A portal page alone cannot enforce paid access. The current Cloudflare API validates vouchers but does not redeem them or authorize sessions. The probe below is **not** a captive portal and does **not** enforce access or expiry.

## Run the read-only inventory

Open PowerShell and run:

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
& "C:\WiFiPass\Get-WiFiPassNetworkInventory.ps1"
```

## Run the local gateway probe

The probe requires Windows PowerShell 5.1 or later and uses the already observed hotspot address `192.168.5.1` to identify its interface. It binds only to `127.0.0.1`, accepts GET requests only, and has no firewall/NAT/ICS/adapter/hotspot modification code.

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
$url = "https://raw.githubusercontent.com/joshuacondes61-tech/wifipass-system/windows-gateway-prototype/gateway/windows/tools/Start-WiFiPassGatewayProbe.ps1"
$out = "C:\WiFiPass\Start-WiFiPassGatewayProbe.ps1"
Invoke-WebRequest -Uri $url -OutFile $out
& $out
```

While it is running, open these addresses **on the laptop itself**:

- `http://127.0.0.1:8765/health` — local adapter/ICS observations and the current Cloudflare API health response.
- `http://127.0.0.1:8765/clients` — read-only neighbor-cache entries for the hotspot interface.

Stop it with `Ctrl+C`. The probe reports `enforcementEnabled: false` deliberately. Do not expose port 8765 to the hotspot/LAN and do not port-forward it.

## Next engineering gate

Before any packet blocking is implemented, choose and test a Windows traffic-control mechanism on an isolated client, with a rollback that restores the exact prior state. Do not change the active GoinsMonter configuration or enable voucher sales until every acceptance test passes.


## Run the read-only Windows capability inventory

This inventory reports Windows build, firewall profile status, required service status, adapters, and IP configuration. It does not create firewall rules, install drivers, change adapters, alter ICS/hotspot settings, or modify routes/services.

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
$url = "https://raw.githubusercontent.com/joshuacondes61-tech/wifipass-system/windows-gateway-prototype/gateway/windows/tools/Get-WiFiPassCapabilityInventory.ps1"
$out = "C:\WiFiPass\Get-WiFiPassCapabilityInventory.ps1"
Invoke-WebRequest -Uri $url -OutFile $out
& $out
```

Copy the complete output back for review. Do not run firewall reset/disable commands or install packet-filter drivers.


## Run the read-only WFP inspection

This optional diagnostic checks WFP/firewall service and driver presence, runs `netsh wfp show options`, and attempts a temporary WFP state snapshot. The snapshot is parsed for element counts and deleted afterward. It does not add/remove WFP filters, providers, callouts, firewall rules, drivers, routes, adapters, services, ICS, or hotspot settings.

Run PowerShell as Administrator for the fullest result. If the state export is denied, the script reports that limitation; do not change permissions or disable security controls to work around it.

```powershell
Set-ExecutionPolicy -Scope Process Bypass -Force
$url = "https://raw.githubusercontent.com/joshuacondes61-tech/wifipass-system/windows-gateway-prototype/gateway/windows/tools/Get-WiFiPassWfpInspection.ps1"
$out = "C:\WiFiPass\Get-WiFiPassWfpInspection.ps1"
Invoke-WebRequest -Uri $url -OutFile $out
& $out
```

Share the complete output for review. This is an inventory only; it is not proof that a particular filtering design is safe for the live shared Wi-Fi adapter.
