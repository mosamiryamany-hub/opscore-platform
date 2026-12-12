# 03 — Offline sessions, sync and network-loss evidence

Every statement below is bound to an executable artifact in this repository. The right-hand column
says what the artifact cannot prove, which is why items 118, 119, 125–130 and 235 stay blocked.

## What is executed, not asserted

| Behaviour | Proof | Re-run |
| --- | --- | --- |
| 401 persists `auth_required`, stops replay, and clears only after `/me` returns the same user **and** organization | `mobile/scripts/section7-residual.test.mjs` → "authorization expiry and identity recovery preserve queued work"; `sync-access-policy.test.mjs` (5 tests) | `cd mobile && npm run verify` |
| 403 is an authorization block, not a sign-out; the queue and evidence survive; replay needs an explicit operator retry | `mobile/scripts/sync-access-policy.test.mjs` → "HTTP 403 is an authorization block, not a sign-out condition" | same |
| Transport failures (timeout, 408/425/429/5xx) are retry/backoff, never an auth gate | `sync-access-policy.test.mjs` → "network/server retry statuses do not incorrectly set auth gates" | same |
| Queue and evidence replay are idempotent and recover a lost completion response (closed upload → idempotent completion → digest match) | `section7-residual.test.mjs` → "queue and evidence replay are idempotent and recover lost completion responses" | same |
| Evidence bytes are hashed over decoded bytes, chunked at the server-provided size, reassembled byte-for-byte, and fail closed on bad base64 or bad chunk metadata | `mobile/scripts/evidence-chunks.test.mjs` (4 tests) | same |
| Scope is server origin + user + organization; a scope change stops new network work for the previous scope | `section7-residual.test.mjs`, `server-config.test.js` → "sync replay compares the canonical server-origin and tenant scope used at login" | same |
| Mission cache and encrypted queue rows are keyed by scope and refuse foreign ciphertext | `section7-residual.test.mjs` → "mission cache and encrypted sync data are isolated…"; merged in `#842` (`91e6451`) | same |
| SQLCipher key loss or a failed migration fails closed and never drops queued work | `section7-residual.test.mjs` → "SQLCipher key loss and migration fail closed without deleting source data" | same |
| Backgrounding locks the biometric session and network reconnect cannot replay while locked | `biometric-qr-ui.test.js` → "backgrounding locks biometric memory session and network reconnect cannot replay while locked" | same |
| Offline write scope is bounded and explicit (no offline users, orgs, permissions, invites) | `section7-residual.test.mjs` → "offline-write policy is bounded and explicit"; `mobile/docs/OFFLINE_WRITE_POLICY.md` | same |

The targeted backend revalidation also passes **9/9**: five item-119 tests cover stable-key replay, content mismatch rejection, key-required writes, replayed batches and reconnect equivalence; four item-120 tests cover expiry rejection, stale-authority flush blocking, same-session recovery and mobile queue hooks. Re-run with:

```sh
cd backend
node --test test/item119_offline_resend_idempotency.test.js test/item120_session_offline_queue.test.js
```

These backend results strengthen the deterministic/source evidence; they do not replace the required physical-device runs below.

Totals for the mobile source suite on this branch: **79/79** `verify-mobile.js` contracts, **33/33**
`node --test` tests, 0 failures, 0 skips.

## What no source test can prove (and therefore is not claimed)

| Claim | Status | Why |
| --- | --- | --- |
| Two physical devices, two tenants, one sync run, no cross-tenant bleed | **BLOCKED (118)** | Needs two real organizations with real identities on two devices; also needs the two organizations to exist in a live database. Source-level scope isolation is proven; the device run is not. |
| Network loss in the middle of a send, with raw device logs | **BLOCKED (119)** | Needs a real radio-level interruption (airplane mode, tunnel, packet filter on device) and the device log capture. A simulated timeout in Node is a different event. |
| Session expiry mid-queue on a device, with recovery | **PARTIAL (120)** | 401/403 gate behaviour, queue preservation and same-identity recovery are proven in source. The physical expiry-and-recovery run is outstanding. |
| Cross-tenant cache bleed on live infrastructure | **PARTIAL (124)** | Scope-keyed cache isolation is proven in source; a live two-tenant shared-cache proof needs two real tenants on the deployed stack. |
| Low-end device, weak network, measured behaviour | **BLOCKED (130)** | Needs measured frame times and throttled-network runs on named hardware. |
| Process kill / restart replay on device | **BLOCKED (as part of the above)** | Described as required device acceptance in `mobile/docs/OFFLINE_SYNC_AND_EVIDENCE_UPLOAD.md` §"Required device acceptance"; a Node process restart is not a device process restart. |

## The required device script (ready to run, not run)

`mobile/docs/OFFLINE_SYNC_AND_EVIDENCE_UPLOAD.md` already carries the five acceptance sequences
(multi-chunk upload interrupted after one accepted chunk; lost completion response; token expiry
mid-upload; 403 with permission restoration; identity switch while queued). The missing input is a
device with the signed build, not a description of the test.

Owner of that input: Mohamed Samir (owner-held signing material + device access). Next step is recorded
in `07-blocked-dependency-register.md`.
