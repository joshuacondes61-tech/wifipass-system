# PC hotspot architecture (Windows 11 laptop)

## Confirmed setup
- Host computer: laptop
- OS: Windows 11
- Wi-Fi: Intel Dual Band Wireless-AC 7265
- Internet source: Huawei EchoLife EG8245H5
- Goal: customer SSID with no Wi-Fi password; voucher is required before public internet access
- Existing business Wi-Fi must remain private and unchanged
- No Ethernet cable is currently available

## Confirmed test result
The laptop can stay connected to the Huawei Wi-Fi while Windows 11 Mobile Hotspot is enabled. A phone can connect to the laptop hotspot and successfully access the internet.

This proves ordinary Wi-Fi connection sharing works in the current setup. It does NOT prove that Windows can provide a no-password captive portal or enforce voucher-based access. Keep the hotspot password-protected during testing; do not sell access through it.

## Important distinction
Windows 11 Mobile Hotspot is useful for ordinary connection sharing. Microsoft documents sharing a Wi-Fi, Ethernet, or cellular connection over Wi-Fi/Bluetooth, with a configurable network name and password. It does not provide a documented per-voucher firewall/session controller. Therefore, turning on Mobile Hotspot and displaying our website is NOT enough: customers could receive internet without voucher enforcement, or Windows may require a Wi-Fi password before they can reach the portal.

Official reference: https://support.microsoft.com/en-us/windows/experience/connectivity-networking/use-your-windows-device-as-a-mobile-hotspot

## Recommended architecture for the requested behavior

```
Internet
  |
Huawei EG8245H5 (leave ISP settings untouched)
  |
Laptop uplink (currently Wi-Fi; Ethernet unavailable)
  |
WiFiPass gateway service (voucher API + database + firewall/session enforcement)
  |
Open customer access point / SSID (no Wi-Fi password)
  |
Customer device -> captive portal -> voucher validation -> internet allowed
```

The component that enforces the voucher must sit in the network path between customers and the internet. It must block forwarding by default, allow only portal/DNS/DHCP before login, authorize a client after successful voucher validation, apply a timer, and revoke access at expiry. The web page alone cannot do this.

## Options

### Option A — Windows 11 Mobile Hotspot (connectivity test only)
Completed successfully: the laptop shares its Huawei Wi-Fi internet connection to a phone. This is only a connection-sharing test and is not the final paid-hotspot setup.

### Option B — Laptop as the actual captive-portal gateway (advanced)
A supported Linux gateway environment with a Wi-Fi adapter capable of AP mode, an open SSID, a captive portal such as openNDS, firewall rules, and a server-side WiFiPass voucher API may be used. The laptop needs a reliable uplink to the Huawei and a separate AP-capable radio/interface for customers. Windows 11 Mobile Hotspot alone is not the recommended enforcement platform. Verify adapter AP-mode and simultaneous client/AP support before attempting this design.

### Option C — Dedicated hotspot gateway/AP (most practical later)
When budget allows, connect a compatible hotspot gateway to the Huawei LAN, then a dedicated customer AP. Host the WiFiPass admin/API on the laptop or a server. This is the most reliable way to keep business Wi-Fi separate and ensure expired vouchers are blocked.

## No-cost development stage
Until additional hardware is available:
1. Build and test the WiFiPass API locally on the laptop.
2. Keep the existing Mobile Hotspot password-protected and for private testing only.
3. Test plan management, admin login, voucher generation and validation without claiming that internet access is authorized.
4. Add and test gateway integration only after a compatible gateway/network interface is available.

## Checks before any live deployment
- Confirm a supported gateway can be placed between the Huawei and customer network.
- Verify the laptop Wi-Fi adapter's AP mode and simultaneous client + AP operation if using the laptop as a gateway.
- Confirm the ISP allows a downstream gateway on the spare LAN port.
- Keep business devices separate from customer devices.
- Do not reset the Huawei router or share its admin/Wi-Fi credentials.
- Do not sell vouchers until a real gateway test proves unauthenticated clients cannot reach the internet and expired sessions are disconnected.

## Current WiFiPass code status
- `index.html` remains a browser-only demo using localStorage.
- `server/` now contains a local Node.js/SQLite API starter for admin login, plans, voucher generation and voucher validation.
- The API is not yet connected to a captive-portal gateway. Validation returns `gatewayAction: NOT_CONNECTED` and does not grant internet access.
