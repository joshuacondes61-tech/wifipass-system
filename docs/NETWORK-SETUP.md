# Network readiness checklist

## Known equipment
- ISP router/ONT: Huawei EchoLife EG8245H5
- Router administration is ISP-managed/locked.
- Existing business Wi-Fi must remain private and uninterrupted.
- One unused LAN port is available.

## Recommended topology
```
Internet
   |
Huawei EchoLife EG8245H5
   | (available LAN port, subject to ISP configuration)
Hotspot gateway/controller
   |
Dedicated customer Wi-Fi access point
   |
Customers — captive portal — voucher validation
```

The gateway must support captive portal vouchers (or RADIUS/API integration), timed sessions, client tracking and disconnect/expiry enforcement. Confirm compatibility before buying hardware. A normal static website cannot intercept Wi-Fi clients or enforce access by itself.

## Before installation
- Ask the ISP whether the unused LAN port can provide internet to a downstream gateway.
- Confirm whether the ISP permits a downstream router/hotspot controller.
- Choose a gateway and customer access point that support isolated guest networking.
- Keep business Wi-Fi and customer Wi-Fi on separate networks/VLANs where supported.
- Do not reset the Huawei device or modify locked settings without ISP approval.
- Test with a separate customer device before offering paid access.

## Do not expose
Never publish the Huawei admin password, Wi-Fi password, gateway API key, RADIUS secret, or payment credentials in this repository.
