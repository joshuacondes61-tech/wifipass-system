# WiFiPass Gateway Session API Contract (Design Only)

Status: **proposal; not implemented or deployed**.

This contract defines the trust boundary between the Windows gateway and the Cloudflare Worker. It deliberately does not add routes, change D1, redeem vouchers, or enable traffic enforcement.

## Trust model

- The customer browser is untrusted. It may submit a voucher code, but it cannot declare its own IP address, MAC address, gateway identity, session ID, or authorization result.
- The Windows gateway is the enforcement point. It must observe the client on the hotspot interface and independently associate that observation with the portal request.
- The Worker is the authority for voucher validity, atomic redemption, plan duration, and revocation state.
- Only the gateway may call gateway-management endpoints. The gateway credential must be a high-entropy secret stored outside the repository and outside browser code. Prefer a rotatable per-installation credential; never reuse the admin JWT or bootstrap token.
- All gateway API traffic must use HTTPS. Requests must be authenticated, timestamped, replay-resistant, and rate-limited.

## Proposed flow

1. The portal submits only the voucher code to a public portal endpoint. It does not submit a trusted client identity.
2. The gateway observes the connecting client and creates a short-lived, one-time pairing challenge associated with its own observation.
3. The portal receives a non-authorizing challenge reference. It cannot choose or alter the observed client identity.
4. The gateway submits the challenge reference and voucher to the Worker over its authenticated HTTPS channel.
5. The Worker validates the voucher and atomically reserves/redeems it while creating one session record. A uniqueness constraint prevents the same voucher from creating multiple active sessions.
6. The Worker returns a signed/opaque session grant containing a unique session ID, expiry, and gateway installation ID. The grant is intended only for the gateway.
7. The gateway validates the grant, installs the tested local enforcement state, and acknowledges activation. If enforcement installation fails, it must report failure and the Worker must mark the session inactive or allow a controlled recovery path.
8. The gateway enforces expiry locally using a monotonic timer and periodically reconciles revocation with the Worker. After a gateway restart, sessions remain blocked until safely reconciled.

## Proposed endpoint responsibilities (names are provisional)

| Endpoint | Caller | Responsibility |
|---|---|---|
| POST /api/v1/portal/challenges | Browser | Create/obtain a short-lived opaque pairing challenge; never authorize access |
| POST /api/v1/gateway/sessions/activate | Gateway only | Validate voucher + challenge; atomically create session/grant |
| POST /api/v1/gateway/sessions/heartbeat | Gateway only | Report gateway health and active session IDs |
| POST /api/v1/gateway/sessions/revoke | Gateway only | Revoke a session and return authoritative state |
| GET /api/v1/gateway/sessions/reconcile | Gateway only | Return current desired state for this gateway |

These are design names, not live routes. Do not call them until implemented and reviewed.

## Minimum data model (proposal)

A future session record should include:
- opaque session ID (random, unguessable);
- voucher ID (never the plaintext voucher);
- gateway installation ID;
- gateway-observed client binding (prefer a short-lived internal binding ID; IP/MAC alone are not sufficient authentication);
- created-at and expires-at timestamps from the server;
- status such as pending, active, revoked, expired, or failed;
- idempotency key and audit timestamps.

The database must enforce atomic voucher redemption and uniqueness. A browser retry must not create a second session or consume a second voucher. Expiry must be calculated by the server; the gateway may enforce earlier on local clock uncertainty, but must never extend a server expiry.

## Failure behavior

- Invalid/disabled/already-used voucher: deny; no session.
- Challenge missing, expired, replayed, or bound to a different observed client: deny.
- Gateway authentication failure: deny; do not expose whether a voucher exists.
- Worker/API unavailable: no new session. Existing sessions may continue only until their already-issued local expiry; revocation freshness must be bounded by a documented maximum.
- Local enforcement failure: do not tell the customer that internet is active; mark activation failed and safely release/recover the voucher according to an audited policy.
- Gateway restart: fail closed for unverified sessions; reconcile before restoring access.
- Duplicate activation request: return the same result for the same idempotency key, never create another session.

## Security review gates before implementation

- Define a reliable way to pair a portal request with the gateway's live client observation. Neighbor-cache entries are observations only; a stale ARP/neighbor entry is not proof of a connected client.
- Demonstrate that another client cannot claim or reuse a challenge.
- Choose and test a traffic enforcement mechanism on an isolated client/network. Do not assume Windows Firewall rules on a forwarded ICS interface will reliably control hotspot clients.
- Verify that host traffic and the HYDROGEN 2.0 uplink remain unaffected.
- Add automated tests for atomic redemption, replay, duplicate requests, expiry, revocation, restart, API outage, and failed enforcement.
- Add an operator rollback that restores the exact prior network/firewall state.
- Only after those gates pass should routes or schema be implemented, and then only on a development deployment first.

## Current state

The live API still only validates voucher codes. The current laptop probe is read-only and reports enforcementEnabled: false. This document does not change that state.
