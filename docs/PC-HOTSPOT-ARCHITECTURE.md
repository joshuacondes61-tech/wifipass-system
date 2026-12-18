# PC hotspot architecture (Windows 11 laptop)

## Confirmed setup
- Host computer: laptop
- OS: Windows 11
- Wi-Fi: built-in adapter
- Internet source: Huawei EchoLife EG8245H5
- Goal: customer SSID with no Wi-Fi password; voucher is required before public internet access
- Existing business Wi-Fi must remain private and unchanged

## Important distinction
Windows 11 Mobile Hotspot is useful for ordinary connection sharing. Microsoft documents sharing a Wi-Fi, Ethernet, or cellular connection over Wi-Fi/Bluetooth, with a configurable network name and password. It does not document an open/no-password captive-portal mode or a per-voucher firewall/session controller. Therefore, turning on Mobile Hotspot and displaying our website is NOT enough: customers could receive internet without voucher enforcement, or Windows may require a Wi-Fi password before they can reach the portal.

Official reference: https://support.microsoft.com/en-us/windows/experience/connectivity-networking/use-your-windows-device-as-a-mobile-hotspot

## Recommended architecture for the requested behavior

```
Internet
  |
Huawei EG8245H5 (leave ISP settings untouched)
  |
Laptop uplink (prefer Ethernet if available; Wi-Fi uplink needs adapter/driver testing)
  |
WiFiPass gateway service (voucher API + database + firewall/session enforcement)
  |
Open customer access point / SSID (no Wi-Fi password)
  |
Customer device -> captive portal -> voucher validation -> internet allowed
```

The component that enforces the voucher must sit in the network path between customers and the internet. It must block forwarding by default, allow only portal/DNS/DHCP before login, authorize a client after successful voucher validation, apply a timer, and revoke access at expiry. The web page alone cannot do this.

## Options

### Option A — Windows 11 Mobile Hotspot (quick connectivity test only)
1. On the laptop open Settings → Network & internet → Mobile hotspot.
2. Select the Huawei-connected Wi-Fi as the source if Windows offers it.
3. Set a temporary SSID/password and enable the hotspot.
4. Connect a phone and confirm internet sharing.
5. Turn it off after testing. This test does not implement voucher control and is not the final paid-hotspot setup.

### Option B — Laptop as the actual captive-portal gateway (advanced)
Use a supported Linux gateway environment with a Wi-Fi adapter capable of AP mode, an open SSID, a captive portal such as openNDS, firewall rules, and a server-side WiFiPass voucher API. The laptop needs a reliable uplink to the Huawei (preferably Ethernet) and a separate AP-capable radio/interface for customers. Windows 11 by itself is not the recommended enforcement platform for this design. Verify adapter AP-mode support before investing time.

### Option C — Dedicated hotspot gateway/AP (most practical)
Connect a compatible hotspot gateway to the Huawei LAN, then a dedicated customer AP. Host the WiFiPass admin/API on the laptop or a server. This is the most reliable way to keep business Wi-Fi separate and ensure expired vouchers are blocked.

## Checks to perform before implementation
- Find out whether the laptop can connect to the Huawei by Ethernet without changing router configuration.
- Identify the built-in Wi-Fi adapter model and driver.
- Check whether the adapter supports AP mode and simultaneous client + AP operation.
- Confirm whether the ISP allows a downstream gateway on the spare LAN port.
- Do not reset the Huawei router or share its admin/Wi-Fi credentials.
- Do not sell vouchers until a real gateway test proves that unauthenticated clients cannot reach the internet and expired sessions are disconnected.

## Windows adapter information (read-only)
Open Windows Terminal or Command Prompt and run:

```powershell
netsh wlan show drivers
Get-NetAdapter | Format-Table Name, InterfaceDescription, Status, LinkSpeed
```

These commands only display adapter/driver information. They do not change network settings. Send the output (hide any personal device names if desired) so adapter support can be assessed.

## Current WiFiPass code status
The repository's `index.html` remains a browser-only demo. Its voucher list is local to one browser and is not connected to a gateway, database, or real session enforcement. Do not expose it as a production paid hotspot yet.
