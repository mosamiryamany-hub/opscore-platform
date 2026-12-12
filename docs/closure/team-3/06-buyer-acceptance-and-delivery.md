# 06 — Buyer acceptance and delivery requirements (no acceptance claimed)

This document records what the seller can hand over today, what the buyer must run in their own
environment, and the exact evidence each buyer row requires. It claims **no buyer acceptance**: no
buyer has run anything, and no signature or receipt exists.

## What is deliverable now

| Artifact | State | Where |
| --- | --- | --- |
| Source of the mobile application and its contracts | present, verified | `mobile/`, 79 source checks + 33 tests + 2 new acceptance tools |
| Reproducible build-input and bundle evidence | **proven on this branch** | `02-reproducible-build-evidence.md` |
| Static permission/accessibility/compatibility audit | **proven on this branch** | `04-native-permissions-accessibility-compatibility.md` |
| Offline/sync/network-loss behaviour at contract level | **proven** | `03-offline-sync-and-network-loss.md` |
| Buyer acceptance checklist with pass criteria | present | `docs/ops/BUYER_ACCEPTANCE_CHECKLIST.md` |
| Buyer evidence package builder + tamper-tested verifier | present | `scripts/buyer-evidence-package.js`, `scripts/verify-buyer-evidence-package.js`; `backend/test/verify_buyer_evidence_package.test.js` passes when the CI run identity is supplied (1/1, run locally with `GITHUB_RUN_ID=1 GITHUB_RUN_ATTEMPT=1 GITHUB_SHA=<head>`) |
| Residuals disclosed to the buyer | present | `docs/BUYER_RESIDUALS.md`; also surfaced live by `/api/verify/release` → `buyerResiduals` (4 items) |

## What the buyer must run, and why the seller cannot

| Buyer row | Required evidence | Why it is not the seller's to produce |
| --- | --- | --- |
| Clean install on the buyer host | install log + `/api/health` on an empty host | Runs on buyer infrastructure and credentials (item 232) |
| Upgrade with data retained | before/after row counts and a completed upgrade log | Buyer data and buyer host |
| Restore matching the backup manifest | restore log + attachment hashes | Buyer storage destination and keys |
| Tenant isolation in the buyer's environment | Org B denied Org A attachment, 404/403 transcript | Buyer's two real organizations |
| Core business flows end to end | create work order, upload evidence, list map viewport, on the buyer's deployment | Buyer deployment (items 234) |
| Mobile store artifacts | signed AAB/IPA, store listing, install on buyer devices | Owner-held signing + store accounts (items 126–128) |
| Hardware sizing (item 235) | measured min/recommended profile | Buyer or seller measured hardware |
| Package received == package tested (item 241) | buyer-held HMAC key, signed receipt, delivery-chain proof | The key is buyer-held by design; a seller-signed receipt proves nothing about the copy the buyer received |

## The delivery chain that does exist, and its exact gap for item 241

`scripts/buyer-evidence-package.js` refuses to build a package without a trusted HMAC key and key ID,
requires `GITHUB_SHA` to equal the checked-out `HEAD`, requires a CI run id/attempt, hashes every file,
and writes a manifest over a fixed evidence set. `scripts/verify-buyer-evidence-package.js` re-hashes
everything, rejects symlinks, path traversal, duplicate destinations, a schema mismatch, a CI provenance
mismatch, and an HMAC mismatch — all covered by tests.

The gap is not code: it is the buyer-held key and a signed receipt from the buyer's side. Until the
buyer generates a key and shares the key ID (not the key), no package can be built that proves
"received == tested". This is why item 241 stays PARTIAL and not CLOSED.

## Anti-claims (things that must not be said in a delivery pack)

- The mobile app is not certified for any store; no store submission has occurred.
- Production (`1e39edc`) is 204 commits behind `main` as of 2026-12-11, and the site itself reports its
  release proof as `UNVERIFIED` (see `05-`). No sentence may describe `main` as "the deployed release".
- No buyer environment has been exercised; `232` is blocked, not "pending paperwork".
- No hardware minimum or SLA is measured; `235` is blocked.
