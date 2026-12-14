# OpsCore Integration Gaps and Remediation Register

**Snapshot:** 2026-12-14  
**Current main:** `2947c2fcefd222c966e23ebada4ba2846a713f0f`  
**Status:** OPEN — no final release certification.

| ID | Gap | Verified evidence | Required remediation | State |
|---|---|---|---|---|
| GAP-001 | Vercel production is not on current main | Latest production deployment `dpl_5Ye1vAhjVqST9oWqVWCB4JBeNURS`, READY, source `b1d2c2a29a33f6316aa5d2793987c8e8af51f5c4`; current main is 9 commits ahead; zero deployments found for exact main SHA. | Verify project build/root/env and database compatibility; deploy exact main SHA only after migration/production gates; verify aliases and live version endpoint. | BLOCKING |
| GAP-002 | Android production signing not proven | Run 49255656499 candidate-validation passed but used one-run ephemeral test certificate; artifact 16735954994 is named CI test; commercial-release job skipped. | Build with owner-controlled keystore, verify certificate fingerprint and package signature; install/upgrade acceptance; store distribution package. | EXTERNAL_DEPENDENCY |
| GAP-003 | iOS Archive and signing not proven | Mobile source and cross-platform export contracts exist; no exact-main iOS Archive artifact established in this snapshot. | Run macOS/Xcode archive, validate export options, provisioning and owner Apple credentials; verify resulting archive digest. | OPEN / EXTERNAL_DEPENDENCY |
| GAP-004 | Eight device acceptance items | Ledger on main lists 118,119,125,126,127,128,129,130 as BLOCKED. | Follow `DEVICE_REQUIRED_REGISTER.md`; do not reclassify source tests as device acceptance. | DEVICE_REQUIRED |
| GAP-005 | PR #1027 pending review | One-line login-screen overflow fix; 21 successful checks, 7 skipped, 0 failures; no independent review observed. | Review source and test evidence; merge only after required review; rerun affected checks on resulting main. | INCOMPLETE |
| GAP-006 | Closed-unmerged feature branches need semantic disposition | 259 branch refs, 256 unique heads; 1,000 PR records: 765 merged, 234 closed unmerged, 1 open. | Finish ahead/behind and per-feature source/test mapping before branch cleanup. | INCOMPLETE |
| GAP-007 | PR #1008 supply-chain branch diverges materially | 117 commits ahead / 10 behind current main; 43 changed paths, all paths present on main. Main has stronger organization-scoped update predicates and trigger handling in inspected files. | Complete semantic diff of all 43 files and 117 commits; record any remaining unique behavior and test coverage. | INCOMPLETE |
| GAP-008 | Mobile parity for newer enterprise modules | Web/backend supply chain and enterprise modules exist; mobile parity for supply chain, finance, Contact Center and full command surfaces is not established by current evidence. | Map native screens, API use, offline behavior, authorization and E2E per capability. | INCOMPLETE |
| GAP-009 | Provider readiness | Integration contract explicitly leaves OIDC/JWKS, telephony, email/SMS/WhatsApp, payments, storage/KMS, maps/routing and buyer systems to owner configuration and qualification. | Per-provider test credentials, signed callbacks, round-trip, delivery receipt, failure path and revocation evidence. | EXTERNAL_DEPENDENCY |
| GAP-010 | Manus integration evidence | No exact Manus project binding, authorized task result or backend round-trip was verified in this repository snapshot. | Provide/verify the connected Manus project and the intended authorized integration; record task IDs and evidence. | EXTERNAL_DEPENDENCY |
| GAP-011 | Release ledger pointer drift | Ledger JSON has top-level `main=6afeed77...` and revalidation currentMain `a93fae7d...`; actual main is `2947c2f...`. | Metadata-only rebind to actual main after validating item evidence; do not alter item statuses without item-specific evidence. | BLOCKING |
| GAP-012 | Release package checksums | GitHub artifact digest exists for artifact ZIP only; internal APK/AAB SHA-256 and iOS Archive digest are not established here. | Download exact artifacts, compute internal hashes, verify signatures and bind them to manifest. | OPEN |

## Guardrails

- Do not deploy production until migration state and production database compatibility are proven.
- Do not mark an external adapter connected from credential presence.
- Do not mark a skipped job as successful certification.
- Do not use a debug or ephemeral certificate as commercial signing.
- Do not change closure ledger statuses as a substitute for source/runtime evidence.
