# The 29 PARTIAL items — measured status after the 2026-12-11 closure cycle

This is the follow-up report the closure order asks for, written from runs and code on
`main`, not from intent. Every row names what is proven, the run that proves it, and the
one thing still missing. Nothing here changes a row's status by description: a row is
`CLOSED` only where a run on `main` carries the acceptance criterion.

Baseline `main` for this cycle: `fdb8ff9`, then `ebfaa50` for the container work. Ledger after the cycle:
**155 CLOSED · 24 PARTIAL · 0 OPEN · 63 BLOCKED** (computed from `items`, not headers).

| Item | Owner | Status now | Evidence / remaining gap |
|---|---|---|---|
| 40 FK/composite/unique/check | Dev 1 + reviewer | PARTIAL | PR #906 gate passes on PostgreSQL 18: 139 tables, 296/296 validated FKs, zero tenant FKs missing the tenant column, 63 unique and 168 check constraints in the reviewed baseline. Gap: the per-table matrix document with a recorded exception per reviewed finding. |
| 41 Types/indexes/query plans | Dev 1 + reviewer | PARTIAL | Index-coverage gate merged (#906); measured 0 FKs without a covering index on the production primary. Gap: migration `085` not applied on the production-named branch — needs backup, isolated restore and operator approval before any production change. |
| 49 System operations respect tenant bounds | Dev 1 + reviewer | PARTIAL | Source-derived scope gate merged (#906) blocks unscoped system routes. Gap: the inventory of backup, maintenance, monitoring and administration operations with the permission and audit row for each. |
| 109 MapLibre/PMTiles/Martin | Dev 2 + owner | PARTIAL | ADR-006 variance documented and merged (#905). Gap: the Dispatcher Map still loads MapLibre from unpkg and tiles from `tiles.openfreemap.org` by default. Closing needs an opt-in default plus a browser test proving zero external requests, which is an owner decision on ADR-006 (self-host or amend). |
| 111 Coordinates not leaked | Dev 2 + reviewer | PARTIAL | Tenant A/B API, forged-tenant and audit-redaction proofs pass on main. Gap: same browser network-boundary proof as 109 — external tile/glyph requests in the default mode are the open leak. |
| 120 Session expiry with offline queue | Dev 3 + QA | PARTIAL | Server-side 401 and durable gates pass. Gap: physical device test of expiry with queued items, re-auth with the same identity and replay without loss or duplication. |
| 124 No cross-tenant cache bleed | Dev 3 + QA | PARTIAL | Scope keys include server/user/organisation; PWA cache tests pass. Gap: physical device account switch including SQLCipher and queues. |
| 148 Worker crash lease concurrent delivery | Dev 4 + reviewer | PARTIAL | Delivery, DLQ, replay and idempotency contracts pass 26/26. Gap: a concurrency test that crashes a worker after claim and before ack on a real PostgreSQL. The worker only delivers to a public HTTPS target (`validateWebhookUrl` + `resolvePublicWebhookHost` reject loopback), so this needs one allowlisted receiver the operator owns; it cannot be proven inside CI with a local mock. |
| 159 Telegram integration | Dev 4 + owner | PARTIAL | Webhook foundation is on main. Gap: a real Bot Token in secret storage and a live send/receive test. Blocked on the owner's token. |
| 161 Complete white-label assets | Dev 5 | PARTIAL | Contract test and demo matrix merged. Gap: complete asset pack per tenant plus a run on an isolated demo environment. |
| 162 No branding bleed | Dev 5 | PARTIAL | Branding resolves only from the authenticated organisation id; malformed maps fail closed (#868). Gap: concurrent A/B CDN and cache proof against a live environment. |
| 163 Domains and certificates | Dev 5 + owner | PARTIAL | Domain lifecycle code exists. Gap: real authorised domain, DNS/CNAME records, certificate issue/renew/revoke evidence. Blocked on an owner-held domain. |
| 164 QR mobile setup per customer | Dev 5 + QA | PARTIAL | Per-tenant QR issuance and expiry exist. Gap: physical device scan matrix binding QR to customer, device and result, plus revocation and cross-tenant reuse denial. |
| 167 Realistic reseedable data | Dev 5 | **CLOSED** | Run 48849922724 / job 150212713272 on `fdb8ff9`: every migration applied, seed twice, identical counts, one tenant, zero orphans and zero cross-tenant FKs. Two seed defects fixed while proving it. Named Neon demo branch not migrated (needs operator approval). |
| 170 Isolate users/roles/files/maps/notifications | Dev 5 | PARTIAL | 346/346 unauthenticated denials, 101/101 foreign-id denials, 12/12 cross-tenant fixtures, notification A/B proven. Gap: map scope depends on 109/111. |
| 171 Tenant onboarding/offboarding | Dev 5 + operator | PARTIAL | Contract and matrix evidence merged. Gap: a run of the full lifecycle with an audit log and a signed operator review. |
| 191 License NOTICE attributions | Dev 6 | **CLOSED** | Run 48849922724 / job 150212713976: bundle of 534 components (474 with upstream text, 58 upstream-textless by metadata, 2 first-party), index binds each text by SHA-256, verified byte for byte against the committed bundle. Legal clearance stays with 194. |
| 193 Components without license expression | Dev 6 | **CLOSED** | PR #910 (`fdb8ff9`): both first-party packages state `UNLICENSED`, the generator records it, inventory shows 534 components / 0 unclassified, and `sbom-release-gate` passes on main. |
| 194 Commercial licence review maps and fonts | Owner + lawyer | PARTIAL | Inventory, corrected NOTICE and terms snapshot are prepared. Gap: a signed legal memo. Only a lawyer can close it. |
| 195 Dependency and container vulnerability scan | Dev 6 | **CLOSED** | Run 48865180698 on `ebfaa50`: `app` critical=1 high=8 highWithFix=0 blocking=0, `backup-tools` the same. 30 HIGH -> 8 and 75 HIGH -> 8 by removing what the images did not need (npm, and curl/unzip from the backup image). The gate now blocks on HIGH as well as CRITICAL; the 8 remaining findings are 5 Debian CVEs with no published fix, registered with owner and a 2027-03-31 expiry. The CRITICAL is the documented zlib false positive. |
| 196 CodeQL / secrets / SAST / DAST | Dev 6 | **CLOSED** | 0 open code-scanning alerts (14 dismissed with reason, 9 fixed), SARIF uploaded on every main push, workflown CodeQL green on `fdb8ff9`, DAST run 48849932164 / job 150212339622 returned `high=0`, with the 21 alert types dispositioned in `docs/closure/team-4/DAST_BASELINE_2026-12-11.md`. Independent attestation remains item 231. |
| 198 Attestation key rotation | Owner | PARTIAL | Runbook exists. Gap: rotating the GitHub/Vercel attestation key needs the secret owner's approval and an independent signed review. Not started by an agent on purpose. |
| 199 Commit → build → artifact → deploy | Dev 6 + operator | PARTIAL | Production still serves `1e39edc` (v0.11.62) while `main` is `fdb8ff9`; `/api/verify/release` is UNVERIFIED. Gap: a production promotion run on current main, which needs the `production` environment approval and the Neon preview acceptance that has been failing. |
| 201 Reproducible / verifiable builds | Dev 6 + QA | PARTIAL | SBOM determinism and clean-archive verification pass; mobile bundle reproducibility proven. Gap: signed Android/iOS artefacts (keystore) and bit-reproducible container images (timestamps and mirror drift). |
| 221 Full mobile/PWA tests | Dev 3 + QA | PARTIAL | Mobile contracts 33/33 and PWA gates pass in CI. Gap: device matrix with install, upgrade, permissions, offline, deep links and notifications. CI alone is not the criterion. |
| 231 Independent security code review | Owner | PARTIAL | Dossier prepared (`docs/closure/team-4/INDEPENDENT_REVIEW_DOSSIER_2026-12-11.md`). Gap: an independent human reviewer who did not build the system. No agent can be that reviewer. |
| 233 Customer-perspective install/upgrade/restore | Operator | PARTIAL | Self-hosted install, backup and restore acceptance workflows exist and pass. Gap: a run in an environment comparable to the buyer's, with measured timings and an operator signature. |
| 234 Core business flows E2E | Dev 5 + business rep | PARTIAL | Route-level acceptance covers the flows. Gap: a run against a valid deployment of current `main`, with traces and a business acceptance signature. Depends on 199. |
| 241 Package received equals tested package | Owner + recipient | PARTIAL | Signed bundle and manifest tooling exist. Gap: a key held by the receiving party — the proof is two-party by definition. |

## What this cycle actually changed

Two merged PRs and four ledger rows:

- **#909** (`db74e96`) — the third-party licence bundle generator, the bundle and its index, and the
  `closure-evidence-2026-12-11.yml` workflow that proves 191 and 167 on the commit it runs on.
- **#910** (`fdb8ff9`) — explicit `UNLICENSED` for the first-party packages, the SBOM generator fix
  that made them resolvable, regenerated SBOM and inventory, plus two real seed defects fixed
  (missing signed RLS request scope, inserts predating the migrated schema).
- **#915** (`ebfaa50`) — npm removed from the runtime image (its bundled `tar` was 22 HIGH findings),
  the `curl`/`unzip` download tooling purged from the backup image after rclone verifies (75 HIGH ->
  8), and the scan gate extended to block HIGH with a published fix.
- **Closed with evidence on `main`:** 191, 167, 193, 196, 195.
- **Not closed, with the measured reason:** the remaining 24 rows, each of which needs a device, a
  real domain, a real secret, an allowlisted webhook receiver, a lawyer, an independent human
  reviewer, the receiving party's key, a production migration with backup and operator approval, or
  an owner approval.

## Items that need the owner, not more code

159 Telegram token · 163 domain and DNS · 198 attestation key rotation approval · 194 legal memo ·
231 independent reviewer · 241 recipient key · 199/233/234 production promotion and buyer environment ·
120/124/221/164/201 physical devices and Android signing.
