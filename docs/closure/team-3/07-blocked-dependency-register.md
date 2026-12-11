# 07 — Blocked dependency register (Team 3)

Source of the per-item detail: `team-3-item-status.json` in this directory.

This register is deliberately blunt: **no Team 3 item is closed by this work.** Each one needs an input
that a source change cannot produce — a device, an owner-held signing key, a buyer environment, a
buyer-held key, or a decision to deploy production. What changed is that each dependency is now named,
owned and measured rather than described generically.

This file does not modify the authoritative ledger.

## Blocked on physical devices and/or owner-held signing

| Item | Title | What is proven now | Missing input | Owner | Next step |
| --- | --- | --- | --- | --- | --- |
| 118 | Two devices, two tenants | Scope-keyed queue and cache isolation (source) | Two signed-in devices, two real orgs | Mohamed Samir | Run the two-tenant sync script, capture both device logs |
| 119 | Network loss mid-send | Retry/backoff vs auth-gate split; idempotent chunk replay (source) | Radio-level interruption + raw device logs | Mohamed Samir | Airplane-mode interrupt mid-upload, capture logcat/console, restart, attach |
| 125 | A11y keyboard/screen reader | 26/26 roles, labels, ≥44pt targets enforced statically | VoiceOver/TalkBack, focus order, keyboard | Mohamed Samir | Run the recorded screen-reader script on signed builds |
| 127 | Android install/upgrade | Monotonic versionCode, signed-build wiring | Signed artifact + physical install/upgrade | Mohamed Samir | Install previous, upgrade in place, capture logs |
| 129 | Camera/location/storage permissions | Minimal permission set, media/background blocked, cleartext off (static) | Real grant/deny/revoke behaviour | Mohamed Samir | Run the permission matrix on both platforms |
| 130 | Slow device, weak network | Bounded queues, backoff, reproducible bundles | Measured low-end + throttled network | Mohamed Samir | Name device + network profile, record frame times and sync |
| 235 | Hardware min/recommended | Nothing claimed (policy refuses a quota before measurement) | Measured memory/storage/CPU | Mohamed Samir | Measure named devices, publish the table with attachments |
| 126 | Android signed artifact | Signing wiring + App Bundle profile | Owner keystore/upload key | Mohamed Samir | Provide key via secret card, build, attach signed hash |
| 128 | iOS signing on device | Bundle id, build number, usage strings, privacy manifest | Apple certificate/profile, device | Mohamed Samir | Provide signing assets via secret card, build, run device acceptance |

## Blocked on a buyer environment or a buyer-held key

| Item | Title | What is proven now | Missing input | Owner | Next step |
| --- | --- | --- | --- | --- | --- |
| 232 | Buyer env acceptance | Checklist + tamper-tested evidence verifier | A real buyer environment and operator | Mohamed Samir with the buyer | Agree the window, run `docs/ops/BUYER_ACCEPTANCE_CHECKLIST.md` bound to one commit and run URL |
| 241 | Package received == tested | Builder refuses unsigned packages; verifier rejects tampering (tests pass) | Buyer-held HMAC key ID + signed receipt | The buyer (key holder) | Buyer generates the key, shares the key ID, returns a signed receipt |

## Partial items with a production-deployment dependency

| Item | Title | What is proven now | Missing input | Owner | Next step |
| --- | --- | --- | --- | --- | --- |
| 199 | Commit→build→artifact→deploy | Deployed commit identified (`1e39edc`) and measured against `main` (`8ccfabf`): **204 commits behind**; release proof `UNVERIFIED`, 13 unverified gates | Production deploy of current `main` + verified attestation and signature at that commit | Mohamed Samir | Deploy `main`, require `verify-deployed-release.js` exit 0 |
| 233 | Customer install/upgrade/restore | Install/upgrade/restore scripts and CI acceptance on `main` | Current-head deployment + buyer site run | Mohamed Samir | After the deploy, run the customer sequence and bind it to the deployment id |
| 234 | Core business-flow E2E | CI E2E/contract checks pass on source | Current-head deployment + device matrix | Mohamed Samir | After deploy and signed builds, run create/upload/map flows on device |
| 120 | Session expiry with offline queue | 401/403 gates, queue preservation, same-identity recovery (source) | Device session-expiry recovery | Mohamed Samir | Expire the token mid-upload on device, restart, re-auth, attach log |
| 124 | No cross-tenant cache bleed | Scope-bound cache keys and AAD (source) | Live two-tenant cache proof | Mohamed Samir | Run after 118/120 against the deployed stack |
| 221 | Full mobile/PWA tests | 79 source contracts, 33 tests, 26-element a11y audit, reproducible bundles, PWA cache suite | Device matrix, store build/install/upgrade | Mohamed Samir | Execute the device matrix on signed builds |

## Summary

| Group | Items |
| --- | --- |
| Device / owner signing | 118, 119, 125, 126, 127, 128, 129, 130, 235 |
| Buyer environment / buyer key | 232, 241 |
| Production deployment (also partly buyer) | 199, 233, 234 |
| Device plus deployment | 120, 124, 221 |

Nothing in this list is a code defect. Every one is an evidence dependency with a named owner and a
single next action.
