# WiFiPass Gateway Acceptance Test Matrix

Status: **test plan only; no enforcement is enabled**.

Run these tests only on a disposable/isolated client network after a candidate enforcement mechanism has been selected. Do not run packet-blocking experiments against the live GoinsMonter hotspot.

| ID | Scenario | Expected result | Evidence required |
|---|---|---|---|
| NET-01 | Gateway starts with existing uplink | Host retains internet; hotspot remains available | Before/after uplink and hotspot status |
| AUTH-01 | Client has no session | Client cannot reach public internet; portal and required API remain reachable | Client-side DNS/HTTP/HTTPS checks |
| AUTH-02 | Valid voucher, enforcement succeeds | Exactly one session becomes active and internet works | Session ID, server expiry, gateway audit event |
| AUTH-03 | Invalid, disabled, or redeemed voucher | No session; internet remains blocked | API response and gateway log |
| AUTH-04 | Browser forges IP/MAC/session fields | Forged values are ignored; no access granted | Captured request and denial log |
| AUTH-05 | Challenge replay or challenge from another client | Request denied; no second session | Challenge ID and audit log |
| TIME-01 | Session reaches server expiry | Client internet is blocked at or before expiry | Monotonic timer log and client connectivity checks |
| REV-01 | Active session is revoked | Client internet is blocked within documented revocation bound | Revoke event and measured block time |
| API-01 | Worker unavailable before activation | No new session; client stays blocked | Simulated API failure and gateway log |
| API-02 | Worker unavailable during an active session | Existing access never exceeds its already-issued expiry | Offline test log and expiry evidence |
| REC-01 | Gateway service restarts | No unverified session is restored; reconciliation occurs before access | Restart log and session reconciliation |
| FAIL-01 | Local enforcement installation fails | Portal does not report success; session is safely failed/recovered | Injected failure and database state |
| SAFE-01 | Rollback invoked | Exact prior firewall/network state restored; host uplink remains online | Exported before/after state and connectivity |
| LOAD-01 | Multiple clients activate concurrently | No cross-client session binding; voucher uniqueness holds | Concurrent test log and database rows |

## Required evidence bundle

For each run, record the test ID, timestamp, Windows build, adapter names/indices, candidate enforcement mechanism/version, client-side connectivity results, gateway logs, API response IDs, and rollback result. Redact voucher plaintext, gateway credentials, tokens, and customer-identifying data.

## Pass criteria

- Every test passes twice from a clean test state.
- No test causes loss of host uplink connectivity.
- No voucher is consumed unless a session can be safely activated or a documented recovery state is recorded.
- No client can gain access by supplying another client's IP, MAC, challenge, or session identifier.
- The measured expiry/revocation behavior meets the published limits.
- Rollback restores the exact recorded pre-test state.

A failed or unmeasured test blocks deployment. Passing this matrix on an isolated setup is required before touching the live GoinsMonter hotspot.
