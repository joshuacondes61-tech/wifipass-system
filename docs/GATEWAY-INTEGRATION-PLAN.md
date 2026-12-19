# WiFiPass Gateway Integration Plan

## Current status

The Cloudflare Worker and D1 database manage plans and vouchers. The customer page can validate a voucher and load live plans. This does **not** grant network access: the current API health response reports `gatewayConnected: false`.

Keep the existing GoinsMonter / Windows Internet Connection Sharing setup unchanged until a replacement gateway passes the acceptance tests below. Do not advertise or sell voucher-gated access yet.

## Required gateway responsibilities

A compatible gateway must sit in the traffic path for every customer device and be able to:

1. Block internet traffic before authentication (while allowing DHCP, DNS, the portal, and required connectivity checks).
2. Redirect or otherwise present the WiFiPass customer portal.
3. Identify the connecting client from gateway-observed data, not values supplied by browser JavaScript.
4. Ask the WiFiPass API to redeem a voucher and create a timed session.
5. Enforce the granted session duration locally and deny/terminate access at expiry.
6. Report session start, stop, and disconnect events to the API.
7. Fail closed if authorization cannot be verified; never grant access just because the API is unavailable.

## Proposed trust boundary

- **Customer browser:** submits only the voucher code to the public API. It must not be trusted to choose its own MAC address, IP address, session duration, plan price, or authorization state.
- **Gateway:** observes the client identity and network state. It authenticates to the API using a per-gateway credential kept on the gateway, never in HTML or frontend JavaScript.
- **Cloudflare Worker + D1:** validates and atomically redeems a voucher, stores the session, and returns only the authorization result to an authenticated gateway.
- **Gateway enforcement:** remains responsible for allowing/denying packets and disconnecting the client when the session expires. A Cloudflare Worker cannot directly filter packets on the local Windows hotspot.

## API capabilities still needed (not implemented)

The following is a design contract, not a claim that these routes already exist:

- Gateway heartbeat / health registration, authenticated with a gateway-specific secret.
- Create or redeem session, requiring a gateway-authenticated request and gateway-observed client identifier.
- Atomic voucher transition from `available` to `redeemed` so two clients cannot spend the same code.
- Session record containing an opaque session ID, voucher ID, plan ID, client identity, start time, expiry time, status, and gateway ID.
- Session status lookup and authenticated stop/disconnect event.
- Replay protection / idempotency key for redemption retries.
- Audit events for redemption, authorization, expiry, manual disconnect, and errors.

Do not implement a public endpoint that accepts arbitrary client MAC/IP values and treats them as proof of a real connected device. Do not mark a voucher redeemed until the gateway can actually enforce the resulting session, or provide a safe recovery path for a failed authorization.

## Gateway selection gate

Before writing a vendor-specific adapter, verify all of these against the exact software edition and hardware:

- Supports Windows 11 and the intended Wi-Fi hotspot mode.
- Can use the laptop's available network interfaces in the required public/private roles.
- Can block unauthenticated clients before login.
- Supports an external authentication mechanism that can securely call WiFiPass (documented API, RADIUS, or a documented server-side CGI integration).
- Can enforce a session timeout and actively terminate/deny the client at expiry.
- Can provide a reliable client identifier to the authentication integration.
- Does not require changing the ISP-managed Huawei router.

A product having a built-in voucher list or a customizable login page is not, by itself, proof that it can authenticate against WiFiPass D1.

## Current hardware constraint

The laptop has one physical Wi-Fi adapter in use for the HYDROGEN 2.0 uplink, a Wi-Fi Direct virtual adapter for GoinsMonter, and a disconnected Ethernet adapter. A gateway that requires two independent physical interfaces may not work with this arrangement. This must be confirmed before installation or changing ICS. No assumption should be made that a virtual adapter satisfies a vendor's two-interface requirement.

## Acceptance tests before production

1. Connect a phone to the test SSID without entering a voucher: internet access must be blocked.
2. Open the portal and submit an invalid voucher: access remains blocked and the code is not consumed.
3. Submit a valid voucher: exactly one session is created and internet access starts.
4. Submit the same voucher from another device: it must be rejected.
5. Confirm the remaining time matches the plan and survives page refresh / reconnect according to the defined policy.
6. At expiry, internet access is blocked automatically without relying on the customer closing the browser.
7. Disconnect/reconnect and gateway/API outage tests must not create free access or consume vouchers incorrectly.
8. Confirm the admin dashboard shows accurate voucher and session states.

## Rollback

Keep the current hotspot configuration documented and do not stop ICS or change adapter sharing until the candidate gateway has been configured for a separate test path and a rollback procedure is ready. If any acceptance test fails, restore the previous hotspot configuration and keep voucher sales disabled.

## Candidate evaluation: MyPublicWiFi + custom portal

**Promising for the current laptop, but not yet a verified WiFiPass gateway.**

MyPublicWiFi's official feature page says it supports Windows 10/11 Wi-Fi Direct, captive-portal user authentication, voucher codes, and per-device session information. That makes it a better hardware fit to investigate than a gateway that insists on two physical Ethernet interfaces.

However, its public documentation describes its own voucher authentication and code-list manager; it does not document an external REST authentication callback or a supported way to redeem vouchers against an outside database such as WiFiPass D1.

A third-party Windows hotspot portal project was inspected as a possible bridge. Its integration replaces MyPublicWiFi's login page with a redirect to a separate local web application. That application records guest submissions in its own SQLite database and reads MyPublicWiFi lease/log data. It is useful evidence that a custom portal page can be presented on top of MyPublicWiFi, but it does **not** demonstrate that a WiFiPass-approved voucher can unlock MyPublicWiFi's firewall or that a D1 session can disconnect a client at expiry.

Therefore:
- Do not install that third-party project on the production laptop.
- Do not replace MyPublicWiFi's login page yet.
- Do not treat a successful D1 voucher check as network authorization.
- Do not copy voucher records into a second database as a substitute for live D1 authentication.
- The next proof needed is a documented MyPublicWiFi server-side authentication hook/API, or a controlled test showing that an approved local integration can invoke the actual MyPublicWiFi authorization and deauthorization mechanism.

ARPMiner is not the first choice for this hardware: its official requirements specify separate Ethernet interfaces for the private hotspot and public internet zones, and its NAT mode stops Windows ICS. The currently observed laptop arrangement does not meet that documented physical-interface requirement.

## Vendor support questions (pending; not yet answered)

The vendor's public feature page documents built-in voucher authentication and automatic expiry, but not external D1 authentication. Before any integration attempt, obtain written answers to these exact questions:

1. Does MyPublicWiFi 31.3 provide a supported **external authentication callback/API** that can validate each voucher against a remote HTTPS endpoint instead of its local voucher list?
2. If yes, what is the documented request/response format, authentication method, timeout behavior, and exact client/session fields supplied by the server?
3. Can a successful external callback cause MyPublicWiFi itself to authorize that specific client, without creating a duplicate local voucher account?
4. Is there a supported API, command-line interface, or service interface to disconnect/revoke one authenticated client immediately?
5. Can external session expiry or a remote revocation event terminate the client's internet access, and what happens if the laptop temporarily loses internet access to the API?
6. Does this external-authentication workflow work with Windows 11 Wi-Fi Direct / Mobile Hotspot and Router Mode (NAT), using one Wi-Fi adapter for the uplink and its virtual adapter for clients?
7. Is this feature available in the current free version, or does it require a paid edition/license?

**Support contact:** https://mypublicwifi.com/publicwifi/en/contact.php

Do not infer that the answer is yes from the presence of a customizable login page, local voucher manager, session counter, or automatic expiry feature. Proceed only after the vendor confirms the supported external-authentication and client-revocation interfaces.

## Research references

- MyPublicWiFi official feature and authentication overview: https://mypublicwifi.com/publicwifi/en/index.html
- MyPublicWiFi official support contact: https://mypublicwifi.com/publicwifi/en/contact.php
- ARPMiner official support / interface requirements: https://www.kaplansoft.com/arpminer/support.html
- ARPMiner official manual: https://www.kaplansoft.com/arpminer/ARPMiner-Manual.pdf
- Third-party Windows portal project inspected for architecture only: https://github.com/SelimOZD/windows-hotspot-captive-portal
