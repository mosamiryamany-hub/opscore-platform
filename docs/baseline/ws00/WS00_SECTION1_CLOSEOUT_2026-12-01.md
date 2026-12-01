# OpsCore — WS-00 Section 1 Source Baseline & PR Audit

**Repository:** `mosamiryamany-hub/opscore-platform`  
**Audited main:** `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`  
**Snapshot date:** 2026-12-01  
**State:** Section 1 IN PROGRESS — not commercially closed.

## 1. Source baseline

- Current `main` is still `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`; no main write occurred during this audit.
- Recursive Git tree: 1,082 entries, `truncated=false`.
- PostgreSQL SQL files: 76.
- GitHub workflow YAML files: 41.
- Paths containing a `test` or `tests` directory segment: 218.
- Historical 242-item ledger baseline SHA: `10108717133b834d10f8a3457dc5b0c701e6ad7c`.

### Merged main delta since the historical ledger baseline

`main` is four commits ahead of the historical ledger baseline, with no behind commits:

| Commit | Merged PR | Main change |
|---|---:|---|
| `cc362384` | #576 | Signed tenant-context fail-closed database access; A7 audit accuracy; original 242-item ledger |
| `ddc9559b` | #577 | Production tenant HMAC key published as Vercel `sensitive`; key ID remains encrypted |
| `dae046f7` | #490 | Isolated Keycloak multi-provider OIDC/PKCE login flow |
| `c9b3a5cc` | #580 | Reject empty/unreadable encrypted PostgreSQL artifacts and preserve existing files on output collision |

PR #580 merged 2026-11-30 19:22:09Z. These four merges are included in the current-main baseline; the historical ledger must not be treated as current.

## 2. Canonical 14-section commercial closure plan

| # | Workstream | Items |
|---:|---|---:|
| 1 | Source baseline, branches, PR overlap, dependencies and evidence inventories | 12 |
| 2 | Tenant isolation, PostgreSQL security, identity, secrets and access control | 23 |
| 3 | PostgreSQL migrations, schema integrity and upgrade/rollback | 14 |
| 4 | Backup, paired recovery, off-site storage, immutability, PITR and RPO/RTO | 32 |
| 5 | Self-hosted installation, runtime, Docker operations and host resilience | 19 |
| 6 | GIS, PostGIS, spatial performance, map security and providers | 12 |
| 7 | Mobile/PWA, offline sync, Android/iOS release and device acceptance | 19 |
| 8 | File/object storage, tenant isolation, lifecycle and attachment recovery | 12 |
| 9 | Webhooks, transactional outbox, retries, DLQ and redrive | 16 |
| 10 | White-label branding, tenant onboarding and isolated demo | 12 |
| 11 | Observability, alerts, SLOs, load and recovery monitoring | 18 |
| 12 | SBOM, licensing, dependency/container security and release provenance | 15 |
| 13 | Hosted production controls: Neon, Vercel, GitHub rulesets and approvals | 15 |
| 14 | Full integration, independent security review and buyer acceptance package | 23 |
| **Total** | | **242** |

Execution remains in the ledger's numbered order. No later section is considered started or closed.

## 3. Section 1 item-by-item status

| ID | Ledger item | Status | Current decision / evidence boundary |
|---:|---|---|---|
| 1 | Re-match main/commits/tags/branches | PARTIAL | Current main c9b3a5cc21990997cfa89a1e8625bb0a1170d076 is four commits ahead of historical ledger main 10108717133b834d10f8a3457dc5b0c701e6ad7c; the four merged PRs and 14 changed paths are mapped. Complete branch name inventory no |
| 2 | Review all open PRs for overlap | PARTIAL | Historical 38-PR ancestry matrix exists; latest open set is 39. PR #603 and #602 require full current-head reconciliation. Submitted-review inventory independently checked: 35 PRs have no submitted review, 3 PRs have C |
| 3 | Deduplicate PR #575 vs #558 HMAC | CLOSED | PRs #575/#558 closed unmerged; current main production-migration workflow publishes OPSC_TENANT_CONTEXT_HMAC_KEY as sensitive and KEY_ID as encrypted; production-tenant-hmac-rotation-workflow.test.js 6/6 passed in current-main PR  |
| 4 | Review PR #497 vs encrypted backup | OPEN | PR #497 is broad/diverged (90 ahead/34 behind, 100+ files in PR file list). File-level comparison proves its encrypted backup script/test are older than current main (8,182/3,387 chars vs 10,277/6,875) and lack current-main empty/ |
| 5 | Unify webhook PR family #545-#548 | PARTIAL | PRs #545-#548 closed unmerged; current main has signed-tenant transactional DLQ replay, tenant-scoped health route, worker idempotency header and migration 077. Unit tests passed: worker 9/9, DLQ alerts 5/5, replay 9/9, idempotent |
| 6 | Review PRs 559/562/563/567/568/522/528 | PARTIAL | Combined PR #601 includes HMAC-vs-detached-Sigstore correction: HMAC archive attestation true, detached signature explicitly NOT_VERIFIED, invalid cases false; targeted release-proof.test.js passed 18/18 on the predecessor #600 ca |
| 7 | Dependency audit full tree | PARTIAL | Mobile-only #598 was closed unmerged after its exact-head implementation/evidence was carried into combined PR #601. Parent #598 proved npm ci, mobile guards, full+production audit gate zero unaccepted, SBOM/license verification,  |
| 8 | Pin supported Node/PG/PostGIS/Docker versions | PARTIAL | Current main runtime preflight reports Node 22.23.4 and declared range >=22.23.4 <23; complete buyer-tested PostgreSQL/PostGIS/Docker runtime matrix remains. |
| 9 | Remove unused packages/workflows after proof | OPEN |  |
| 10 | Regenerate inventories on final tip | PARTIAL | Current-main SBOM/license inventory remains 491 components, 15 license expressions, 2 unclassified, status INVENTORY_ONLY_NOT_LEGAL_CLEARANCE; NOTICE/upstream license collection is incomplete and external legal review not performe |
| 11 | Update evidence matrix for current main | PARTIAL | WS-00 report now includes complete 38-PR ancestry comparison, submitted-review inventory, four merged-main commits since historical ledger SHA, current combined security candidate #601 and exact-head evidence boundaries. Full 242- |
| 12 | Prove integration branches rebased cleanly | OPEN | All 38 currently open PR heads have current-main ancestry and merge-base comparisons recorded. No claim that all integration branches are rebased cleanly: GIS, buyer-delivery, i18n, PITR, accessibility and old baseline branches re |

Only item #3 is CLOSED. The other 11 items remain PARTIAL or OPEN; Section 1 itself is not closed.

## 4. Historical 38-PR ancestry snapshot — current 39-PR refresh outstanding

The table below is a historical 38-PR snapshot, not the current full set. Current open-PR API returns 39. PR #603 is newer, and PR #602's branch ref/PR metadata mismatch is unresolved. Do not treat this table as a completed all-current-PR audit. Ahead/behind counts below describe the PR head relative to current main; for stacked PRs they include inherited history and are not unique PR-diff size.

| PR | PR base branch | Head branch | Head | Relation | Ahead | Behind | Merge base |
|---:|---|---|---|---|---:|---:|---|
| #601 | `main` | `fix/security-mobile-and-release-attestation` | `d78d4c01` | ahead | 8 | 0 | `c9b3a5cc...` |
| #603 | `main` | `docs/ws00-section1-closeout-20261201` | `SELF` | ahead | 3 | 0 | `c9b3a5cc...` |
| #593 | `feat/self-hosted-paired-offhost-backup-20261130` | `feat/self-hosted-backup-schedule-alerting` | `9586e94a` | ahead | 202 | 0 | `c9b3a5cc...` |
| #592 | `main` | `dependabot/mobile/expo-location-58.0.23` | `92e6b547` | ahead | 1 | 0 | `c9b3a5cc...` |
| #591 | `main` | `dependabot/mobile/expo-58.1.0` | `b14ea192` | ahead | 1 | 0 | `c9b3a5cc...` |
| #590 | `main` | `dependabot/actions/checkout-7` | `57cb65bf` | ahead | 1 | 0 | `c9b3a5cc...` |
| #589 | `main` | `dependabot/mobile/expo-network-58.0.6` | `c92e3ce4` | ahead | 1 | 0 | `c9b3a5cc...` |
| #588 | `main` | `dependabot/actions/setup-java-6.3.0` | `077c5842` | ahead | 1 | 0 | `c9b3a5cc...` |
| #587 | `main` | `dependabot/actions/cosign-installer-4.1.4` | `92695560` | ahead | 1 | 0 | `c9b3a5cc...` |
| #586 | `fix/self-hosted-encrypted-atomic-recovery-20261130` | `feat/self-hosted-paired-offhost-backup` | `f1096166` | ahead | 140 | 0 | `c9b3a5cc...` |
| #585 | `main` | `feat/offhost-s3-object-lock-recovery` | `97fc4b1f` | ahead | 32 | 0 | `c9b3a5cc...` |
| #584 | `main` | `docs/ledger-close-item-52-backup-empty-boundary` | `ef073b27` | ahead | 2 | 0 | `c9b3a5cc...` |
| #583 | `main` | `docs/current-commercial-evidence-refresh` | `fe5a076a` | diverged | 3 | 1 | `dae046f7...` |
| #582 | `main` | `docs/p0-offhost-backup-recovery-gap` | `c7d4cc94` | diverged | 1 | 1 | `dae046f7...` |
| #581 | `main` | `fix/self-hosted-encrypted-atomic-recovery` | `a2f8d45a` | ahead | 67 | 0 | `c9b3a5cc...` |
| #571 | `main` | `docs/ws01-neon-ws02-compat` | `c496a4e3` | diverged | 1 | 7 | `54023cd9...` |
| #570 | `main` | `docs/ws01-infrastructure-audit` | `3cb2761d` | diverged | 1 | 7 | `54023cd9...` |
| #569 | `main` | `docs/ws00-source-baseline` | `a4e3847d` | diverged | 1 | 7 | `54023cd9...` |
| #568 | `main` | `fix/a11y-browser-audit-violations` | `50fa767c` | diverged | 5 | 7 | `54023cd9...` |
| #567 | `main` | `fix/i18n-100-no-legacy-pricing` | `93fe0700` | diverged | 109 | 7 | `54023cd9...` |
| #566 | `main` | `fix/i18n-100-remove-obsolete-pricing` | `b59c9121` | diverged | 100 | 7 | `54023cd9...` |
| #563 | `main` | `fix/neon-pitr-sequential-branch-capacity` | `3076045a` | diverged | 2 | 7 | `54023cd9...` |
| #562 | `main` | `fix/sequential-neon-production-pitr-probe` | `ec657401` | diverged | 7 | 12 | `60a72d7c...` |
| #550 | `main` | `fix/mobile-sync-auth-expiry` | `f089a182` | diverged | 28 | 24 | `33b745ba...` |
| #528 | `feat/turnkey-buyer-delivery-20261127` | `fix/turnkey-schema-owner-reconcile` | `494f51b7` | diverged | 81 | 38 | `f68ec555...` |
| #522 | `main` | `fix/ui-accessibility-main` | `2dfcb88e` | diverged | 13 | 2 | `ddc9559b...` |
| #513 | `test/dispatcher-map-postgres-browser-e2e-20261127` | `integration/gis-crm-migration-sequence` | `1a0d4b6d` | diverged | 192 | 41 | `3cc84f92...` |
| #510 | `main` | `test/dispatcher-map-postgres-browser-e2e` | `d7b855cd` | diverged | 187 | 41 | `3cc84f92...` |
| #509 | `fix/dispatcher-map-init-order-20261127` | `test/dispatcher-map-postgres-browser-e2e` | `d7b855cd` | diverged | 187 | 41 | `3cc84f92...` |
| #508 | `feat/gis-signed-rls-query-contract-20261127` | `fix/dispatcher-map-init-order` | `075bcf54` | diverged | 106 | 41 | `3cc84f92...` |
| #505 | `feat/postgis-tenant-spatial-schema-20261127` | `feat/gis-signed-rls-query-contract` | `fef5d72c` | diverged | 87 | 41 | `3cc84f92...` |
| #503 | `test/twin-browser-rtl-responsive-20261127` | `feat/postgis-tenant-spatial-schema` | `9c7aa399` | diverged | 77 | 41 | `3cc84f92...` |
| #499 | `feat/digital-twin-gis-command-suite-20261127` | `test/twin-browser-rtl-responsive` | `5bd74937` | diverged | 68 | 41 | `3cc84f92...` |
| #498 | `feat/self-hosted-open-source-stack-20261127` | `feat/digital-twin-gis-command-suite` | `fbc7a4cc` | diverged | 55 | 41 | `3cc84f92...` |
| #497 | `main` | `feat/turnkey-buyer-delivery` | `a894e87e` | diverged | 90 | 34 | `4df283b4...` |
| #496 | `main` | `feat/self-hosted-open-source-stack` | `4da2e148` | diverged | 22 | 41 | `3cc84f92...` |
| #494 | `feat/ops-control-rooms-agent-workspace-v1-2026-11-27` | `feat/contact-center-crm-supervisor-rtl-visual` | `9ea392b3` | diverged | 69 | 41 | `3cc84f92...` |
| #491 | `main` | `verify/live-postgres-acceptance-ci` | `df6fed10` | diverged | 28 | 2 | `ddc9559b...` |

### Branch-family conclusions

- **Backup/recovery:** #581 → #586 → #593 is a stacked chain (67 / 140 / 202 ahead). #585 is a separate S3-compatible upload path sharing adapter surface with #586. Do not merge the branches wholesale; compare the unique diff and recovery semantics.
- **Buyer delivery:** #497 is 90 ahead / 34 behind and broadly changes branding, mobile origin, PostgreSQL backup/TLS and buyer packaging. #528 is stacked on #497 (81 ahead / 38 behind) and its changed scope is a migration assertion test; its recorded result is unit-level, not Docker/PG18 acceptance.
- **GIS/Digital Twin:** #496/#498/#499/#503/#505/#508/#509/#510/#513 descend from old base `3cc84f92` and are 41 commits behind current main. #509 and #510 share the same head `d7b855cd`; #510 is validation-only. This is a long stacked family, not nine independent merge-ready PRs.
- **PITR:** #562 and #563 are competing diverged branches touching the same collector/tests. #562 includes reference-clone materialization in restore timing; #563 measures recovery-branch readiness more accurately. #563 is only a provisional code candidate; neither has authorized Production probe evidence.
- **i18n:** #566 and #567 are competing diverged branches on stale base `54023cd9`. #566 preserves machine-draft translation provenance; #567's `official_machine_translation` label and optional human review blur official language registry status with translation qualification. Prefer #566's provenance model as a rebase starting point, not a merge decision.
- **Accessibility:** #522 is closer to current main (13 ahead / 2 behind); #568 is 5 ahead / 7 behind. #522 has the broader axe/browser workflow; #568 has useful navigation semantics and focused regression coverage. Reconcile the best parts, then run combined browser/axe checks on current main.
- **Stale baseline docs:** #569/#570/#571 share old base `54023cd9` and are each 1 ahead / 7 behind.
- **Other stale families:** #550/#553 previously shared old base `33b745ba`; #491/#522 share `ddc9559b`; #582/#583 derive from `dae046f7`. #553 is now closed unmerged; #579 is also closed unmerged.
- **Dependabot:** #587–#592 are one commit ahead each. Their checks are not uniformly green; see the check-run summary below.

## 5. Check-run and submitted-review inventory

Snapshot across the 38 open PR heads: **496 check-runs** total (snapshot 2026-12-01 08:34Z).

| Conclusion | Count |
|---|---:|
| Success | 313 |
| Failure | 11 |
| Skipped | 156 |
| Neutral | 6 |
| In progress | 1 |
| Other (unclassified/cancelled) | 2 |
| Queued | 7 |

- Submitted review states: 35 PRs have no submitted review; 3 PRs have COMMENTED-only reviews (#581, #510, #491); 0 APPROVED reviews. PR #491 has two COMMENTED reviews.
- PR #528 has no check-runs returned for its selected head; absence of check-runs is not a pass.
- The 152 skipped checks include deployment, Neon Preview/Production probes and self-hosted acceptance gates; skipped is not success.
- The 13 queued checks are concentrated on the current documentation/security candidate branches; those heads are not green yet.

### Observed failing check families

- #592, #591 and #589: `vercel-source-verify` and dependent `vercel-contract-verify` failed.
- #587: `verify`, `vercel-source-verify` and `vercel-contract-verify` failed. The concrete unit-test failure is `release-artifact-attestation.test.js`: it still expects the previous `sigstore/cosign-installer` action SHA after the Dependabot version bump.
- #491: `CodeQL` and `verify` failed; `postgres-commercial-acceptance-http.test.js` timed out in the recorded run.
- #510/#509 each have one cancelled check-run; cancelled is not failure, but it is not a pass either.
- #601 (combined security candidate): OpsCore verify SUCCESS; Vercel source-verify SUCCESS; PostgreSQL 18/RLS/HTTP acceptance SUCCESS on OpsCore and Vercel reusable jobs; Android Preview IN_PROGRESS; Vercel final contract assertion QUEUED; self-hosted Compose SKIPPED.

## 6. Canonical security candidate — PR #601

- PR #601 is Draft/open, based directly on current main, 8 ahead / 0 behind, with seven changed files.
- Combines the mobile `cross-spawn@7.1.0` fix, lockfile, installed-version regression guard, regenerated CycloneDX SBOM/license inventory, and release-proof semantics correction.
- Parent mobile-only PR #598 passed OpsCore `verify`, isolated PostgreSQL 18 HTTP/RLS acceptance, mobile full/production audit gates, and Vercel source-verify/SBOM/license checks. Android Preview and final Vercel contract assertion were still pending at the last completed poll.
- Parent release-only PR #600 passed `release-proof.test.js` 18/18 but failed the mobile audit because it was based on unpatched main. It was closed unmerged and its code is included in #601.
- #598 and #600 are closed unmerged and superseded by #601. #595 is also closed unmerged. #553 and #579 are closed unmerged.
- **PR #601 is not fully green yet:** exact-head OpsCore verify, Vercel source verification and PostgreSQL 18/RLS/HTTP acceptance have passed; Android Preview is still building and the Vercel contract assertion is queued; self-hosted Compose is skipped.

## 7. Working closure ledger

| Status | Count |
|---|---:|
| CLOSED | 3 |
| PARTIAL | 26 |
| OPEN | 146 |
| BLOCKED | 67 |
| **Total** | **242** |

This is a non-destructive working snapshot, not a replacement of the historical ledger on main. Only Section 1 item #3 is closed. The current main still resolves `cross-spawn@7.0.6` because PR #601 has not been merged.

## 8. Remaining work to close Section 1

1. Obtain exact-head CI completion for PR #601: Android Preview and Vercel contract assertion remain; self-hosted Compose is skipped and is not proven by this PR. Treat every SKIPPED job as unproven.
2. Independent code review of the combined PR #601, including the release-proof consumer contract after `signatureVerified` becomes false for detached Sigstore.
3. Finish unique-diff adjudication for every stacked family; no wholesale merge of #497, GIS chain, backup chain, PITR, i18n or accessibility branches.
4. Reconcile all 242 items against the current main tip and current release artifacts; refresh full dependency, SBOM, license, release and artifact manifests only after the candidate is accepted.
5. Complete tag/branch inventory and a final independent Section 1 review before changing the section status.

## 9. Safety boundary

- Current `main` remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`.
- No merge, main write, Production mutation, Neon probe, AWS/provider operation, or buyer acceptance was performed.
- All security candidates remain Draft until exact-head checks and independent review pass.

**Decision:** Section 1 remains IN PROGRESS. Do not start Section 2 until every Section 1 exit criterion is evidenced and independently accepted.

## Latest repository snapshot — 2026-12-01 (supersedes earlier counts)

The live GitHub query now returns **37 open PRs**, not 38. The 38-PR matrix above is an earlier snapshot; PR #602 has since been closed unmerged. The current open PR set is 37, including this PR #603:
- #603 `docs/ws00-section1-closeout-20261201`, current head `5b7cd82da1e8478ce2859f134daab51c890a7b07`, base `main`, 1 ahead / 0 behind, Draft, no reviews.
- #602 is a competing Draft baseline PR; its PR metadata reports 2 changed files and head `d269b803...`, while its working branch ref has advanced to `1425cedb...`. Treat the PR diff as the two files reported by the PR API until this head/ref mismatch is resolved.
- #594 is closed unmerged.
- #601 is the current combined security candidate; the parent #598 and #600 are closed unmerged.

### Combined candidate PR #601 — exact-head CI status

Head `d78d4c010f9dcb23d4067c3a93f9d608204fd6df`, base current main, Draft, 8 ahead / 0 behind:
- OpsCore CI overall: **SUCCESS**.
- OpsCore verify: **SUCCESS**, including `MOBILE_AUDIT_GATE PASS` (full tree 0 unaccepted; production tree 0 unaccepted), npm ci, installed `cross-spawn@7.1.0` guard, and `release-proof.test.js` 18/18.
- CodeQL JavaScript/TypeScript, Python and Actions: **SUCCESS**.
- Isolated PostgreSQL 18/PostGIS/signed-tenant HTTP and Dispatcher Map browser acceptance: **SUCCESS**.
- Vercel source verification and SBOM/license checks: **SUCCESS**.
- Vercel deploy-bound PostgreSQL 18 RLS/HTTP acceptance: **SUCCESS**.
- Android Preview APK build: **IN PROGRESS**.
- Additional Vercel isolated acceptance and `vercel-contract-verify`: **QUEUED**.
- Self-hosted Compose fresh-DB, Production Neon PITR and Neon Preview: **SKIPPED**, not passed.
- No independent review submitted.

The combined security candidate is not yet fully green. Keep it Draft until Android and remaining Vercel checks complete and an independent review accepts.

### Branch/tag/release inventory

A separate file is now included in this PR:
`WS00_BRANCH_TAG_RELEASE_INVENTORY_2026-12-01.md`.

It records 575 unique branch refs across 7 pages, 16 tags, and 10 GitHub releases. The latest commercial tag .20 is 111 commits behind current main and points to the same commit as .19. The .20 tag itself contains `NO_LICENSE_GRANT_NOTICE.txt`; the license inventory remains `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`. The current release name is not evidence of a signed buyer License Schedule.

### Current working ledger

| Status | Count |
|---|---:|
| CLOSED | 3 |
| PARTIAL | 26 |
| OPEN | 146 |
| BLOCKED | 67 |
| **Total** | **242** |

Only Section 1 item #3 is CLOSED. Section 1 remains **IN PROGRESS**. Do not start Section 2 until all Section 1 exit criteria are evidenced and independently accepted.


## Latest execution correction — current exact heads

- Current open PR count is 39. The all-PR ancestry table above is a 38-PR historical snapshot and must not be represented as complete.
- PR #601 has advanced to `e9af2f452f10a6052a19835401b62327661ad531`. Fresh runs `46608611416` (OpsCore CI), `46608611456` (Vercel) and `46608611510` (release-inventory preview) were queued/pending at last observation. No current-head result is accepted yet. Earlier `d78d4c0...` successes are predecessor evidence only.
- PR #601 has no submitted review and remains Draft. Its `mobile/package-lock.json` contains `cross-spawn@7.1.0`; current `main` still contains `cross-spawn@7.0.6`. Therefore the security fix is not on main and item #7 remains PARTIAL.
- The candidate SBOM at predecessor `d78d4c0...` contains 491 components and records `cross-spawn@7.1.0`; its license inventory points to the exact SBOM blob. This does not prove the current main SBOM or release package has been regenerated. Current-main `backend/SALES_PACKAGE_MANIFEST.json` remains dated 2026-11-30 09:29:31Z, and the commercial release statement explicitly says `commercialClosure=NOT_ATTESTED`, `distributionAuthorized=false`, `productionCertification=false`.
- WS-00 remains IN PROGRESS. No independent reviewer approval, full 39-PR current-head ancestry/check/review matrix, branch freshness timestamps, final-tip release inventory regeneration, or 242-item reconciliation has been completed. Do not close Section 1 or start Section 2.


## PR #601 latest head correction — 2026-12-01

The combined security candidate advanced again to `e9af2f452f10a6052a19835401b62327661ad531` (11 ahead / 0 behind, 8 changed files). The latest commit adds backend runtime dependency audit to the read-only release-inventory preview workflow. Its exact-head OpsCore CI and Android Preview runs are queued; Vercel is pending; the release-inventory preview run is pending. The previous `7587cc2...` runs were cancelled when this newer commit arrived. No current-head PASS is claimed.
