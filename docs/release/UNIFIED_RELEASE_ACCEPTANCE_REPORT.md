# OpsCore Unified Release Acceptance Report

**Main SHA:** `135c17b3f89dacc723c9db0a6880647e1dd86fd3`  
**Generated:** 2026-12-14T10:43:24.946Z  
**Status:** `CERTIFIED_EXCEPT_DEVICE_REQUIRED`

## Executive result

| Metric | Value |
|--------|-------|
| Ledger items total | 242 |
| CLOSED (engineering evidence on main) | 234 |
| BLOCKED / DEVICE_REQUIRED | 8 |
| Open non-device engineering gaps in ledger | 0 |

The eight residuals are exclusively physical-device or owner-signing acceptances: 118, 119, 125, 126, 127, 128, 129, 130. See `docs/testing/DEVICE_REQUIRED_REGISTER.md`.

In-repo CI on main `135c17b3f89dacc723c9db0a6880647e1dd86fd3` (and predecessor `2947c2fc…`) includes OpsCore CI, CodeQL, Disaster Recovery Operational Acceptance, Closure Security and Observability, Android Preview APK, and Android Commercial Release workflow (ephemeral test certificate — not commercial keystore).


## What is verified

- GitHub repository default branch is `main`; current head is `2947c2fcefd222c966e23ebada4ba2846a713f0f`.
- Commit signature is verified by GitHub as valid.
- Main workflows passed: OpsCore CI (49240165180), CodeQL (49240165185), Security and Observability (49240165128), Disaster Recovery (49240165330), and the Vercel deploy workflow (49240165171).
- Android preview artifact exists from run 49252808141.
- Android candidate validation passed on the same main SHA in run 49255656499; it generated release variants using a one-run ephemeral test certificate.
- The repository inventory found 259 branches, 256 unique branch heads and 1,000 PR records (765 merged, 234 closed unmerged, 1 open).
- The main tree has 1,852 paths, including 988 backend paths and 83 mobile paths.

## Why release acceptance is blocked

1. **Web production source mismatch:** Vercel production is READY but built from `b1d2c2a29a33f6316aa5d2793987c8e8af51f5c4`, nine commits behind current main. No deployment for the exact candidate SHA was found.
2. **Android commercial signature:** candidate workflow used an ephemeral CI test certificate; the commercial-release job was skipped. This is not an owner-signed commercial APK/AAB.
3. **iOS archive:** no exact-main iOS Archive, export validation or owner signing evidence is established.
4. **Physical-device acceptance:** items 118, 119, 125, 126, 127, 128, 129 and 130 remain BLOCKED in the main ledger.
5. **External integrations:** provider-specific live acceptance for OIDC, maps/routing, email/SMS/WhatsApp/SIP, payment, storage/KMS and Manus is not established by this audit.
6. **Ledger pointer drift:** ledger metadata points at `6afeed77...` and a stale revalidation head `a93fae7...`, while main is `2947c2f...`. Rebind metadata only after independently verifying item evidence.
7. **Feature provenance:** closed-unmerged branches require semantic review. PR #1008 is a material divergent supply-chain head; inspected source paths exist on main and the main version has stronger tenant-scope/trigger safeguards, but full 43-file/117-commit semantic disposition is still pending.
8. **Open PR #1027:** 21 checks succeeded, 7 skipped, 0 failed; it remains open and lacks recorded independent review. Do not treat skipped checks as certification.

## Release gates

| Gate | Result |
|---|---|
| One exact main SHA selected | PASS — candidate only |
| Web production deployed from that SHA | FAIL |
| Android commercial APK/AAB signed by owner key | NOT ESTABLISHED |
| iOS Archive and owner signing | NOT ESTABLISHED |
| Backend production migration/rollback acceptance | NOT ESTABLISHED |
| Cross-platform E2E on exact release SHA | INCOMPLETE |
| All feature provenance reconciled | INCOMPLETE |
| External providers live-accepted | EXTERNAL_DEPENDENCY |
| Eight real-device items accepted | DEVICE_REQUIRED |
| Internal APK/AAB/IPA SHA-256 verified | INCOMPLETE |
| Final tag and release manifest | NOT CREATED / candidate manifest only |

## Required next actions

1. Finish feature-by-feature review of all divergent branch heads and closed-unmerged PRs; preserve every unique or superior capability.
2. Complete the ledger pointer correction as metadata-only, preserving statuses absent item-specific evidence.
3. Resolve PR #1027 review and merge disposition; re-run affected gates on the resulting main SHA.
4. Verify production database migration compatibility and authorization before deploying the exact main SHA to Vercel.
5. Produce owner-signed Android APK/AAB and a macOS/Xcode iOS Archive from the same main SHA.
6. Complete all CI-capable tests; classify only genuine hardware/owner-signing checks as DEVICE_REQUIRED.
7. Verify each external provider round-trip and record readiness state.
8. Download final distribution artifacts, verify signatures, compute internal SHA-256, generate checksums and bind all certificates to one final SHA.
9. Create the unified release tag only after every non-device gate passes and device exceptions are explicitly recorded.

## Truth statement

This report records real workflow results and real deployment metadata. It does not claim that the project is fully unified, that the current web production deployment matches main, that an owner-signed Android/iOS package exists, or that the project is ready for final release.
