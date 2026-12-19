# Windows Traffic Enforcement: Candidate Assessment

Status: **engineering assessment only**. No filtering rule, driver, service, route, ICS setting, or adapter setting is installed or changed by this document.

## Current constraints

- Windows 11 laptop is both the Wi-Fi uplink client (HYDROGEN 2.0) and the hotspot host (GoinsMonter).
- The hotspot client interface is Microsoft Wi-Fi Direct Virtual Adapter #2, currently `192.168.5.1` / interface index 7.
- Internet sharing is provided by Windows Internet Connection Sharing (SharedAccess).
- There is no spare Ethernet cable or additional network adapter available.
- The read-only probe confirms the API and D1 are online, but gateway enforcement is false.

## Candidate mechanisms

| Candidate | Advantages | Risks / gaps | Current decision |
|---|---|---|---|
| Windows Defender Firewall rules | Built into Windows; no extra driver | Forwarded ICS traffic may not be classified as expected; rule scoping and packet path must be proven; broad rules can cut off the laptop or uplink | Do not assume it works; test only on an isolated network with a verified rollback |
| Windows Filtering Platform (WFP) callout | Native Windows packet-filtering architecture; can filter at defined network layers | A robust callout generally requires a signed kernel driver, installation and maintenance work; not a quick PowerShell-only feature | Technically capable, but too heavy for the first no-budget prototype |
| WinDivert-style packet interception | User-mode controller can apply dynamic packet filters and log decisions | Requires a third-party driver, elevated installation, compatibility/signing review, and careful handling of forwarded/NAT traffic; a crash or bad filter can disrupt connectivity | Research candidate only; do not download/install on the live laptop yet |
| Keep MyPublicWiFi as the enforcement engine | Already designed for hotspot voucher authentication and timed access | Does not meet the goal of replacing it; no verified public API callback for the existing Cloudflare voucher service | Useful fallback, not the target architecture |
| External router / dedicated gateway | Clear separation of uplink, client network, and policy enforcement | Requires hardware and possibly cabling that are not currently available | Future option, not available for current prototype |

## Decision

Do **not** write or run a firewall-blocking script against the current GoinsMonter hotspot. The existing laptop is simultaneously the user's internet path and hotspot gateway, and the observed neighbor-cache entry is not proof that a client is actively forwarding traffic. A mistaken rule could disconnect the laptop or fail to block clients while appearing to work.

The next safe step is a read-only capability inventory and a design review of the packet path. A candidate is not accepted until an isolated test demonstrates all of the following:

1. It can distinguish forwarded hotspot-client traffic from laptop-originated traffic.
2. It can deny one test client while leaving the laptop and uplink online.
3. It can restore that test client's connectivity without restarting or resetting the uplink.
4. It survives client reconnect, DHCP address change, and gateway service restart safely.
5. Its failure mode is closed for new clients and does not strand the host without a rollback path.

## Read-only inventory to collect later

The following commands only report operating-system and firewall capability information. They do not create or change rules:

```powershell
Get-ComputerInfo | Select-Object WindowsProductName, WindowsVersion, OsBuildNumber
Get-Service -Name BFE, MpsSvc, SharedAccess | Select-Object Name, Status, StartType
Get-NetFirewallProfile | Select-Object Name, Enabled, DefaultInboundAction, DefaultOutboundAction
Get-NetAdapter -IncludeHidden | Select-Object Name, InterfaceDescription, ifIndex, Status
Get-NetIPConfiguration
```

Do not run `netsh advfirewall reset`, disable the firewall, stop SharedAccess, change network sharing, or install a packet-filter driver as part of this inventory.

## Go / no-go gate

No voucher redemption or customer-facing claim of paid access is allowed until the enforcement candidate passes isolated-client tests and the gateway/API session contract is implemented. The live Worker, D1, and GoinsMonter configuration remain untouched until then.
