# OpsCore — WS-00 Section 1 Source Baseline & PR Audit

**Repository:** `mosamiryamany-hub/opscore-platform`  
**Audited main:** `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`  
**Snapshot date:** 2026-12-01  
**State:** Section 1 IN PROGRESS — not commercially closed.

## 1. Source baseline

- Current `main` remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`; no main write occurred in this work.
- Recursive Git tree: 1,082 entries, `truncated=false`.
- PostgreSQL SQL files: 76.
- GitHub workflow YAML files: 41.
- Paths containing a `test` or `tests` directory segment: 218.
- Historical ledger main SHA: `10108717133b834d10f8a3457dc5b0c701e6ad7c`; current main is four commits ahead.

### Branch and release inventory

- Branch-ref snapshot: `WS00_BRANCH_REF_INVENTORY_2026-12-01.csv`.
- Snapshot records 575 branch refs and 1 protected branch.
- Current live open PRs: 37; unique open head branches: 36.
- All 37 open PR heads are mapped to a branch row in the refreshed CSV; shared branch `test/dispatcher-map-postgres-browser-e2e-20261127` maps to both #510 and #509.
- Closed PR branches remain in the repository inventory, but their `open_pr_numbers` field is blank.
- See `WS00_BRANCH_TAG_RELEASE_INVENTORY_2026-12-01.md` for the tag/release snapshot.

## 2. Canonical 14-section closure plan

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
| 1 | Re-match main/commits/tags/branches | PARTIAL | Main SHA and source counts verified; branch snapshot has 575 refs, one protected main, all current open PR branches mapped. Tag/release inventory recorded; final independent reconciliation remains. |
| 2 | Review all open PRs for overlap | PARTIAL | All 37 current open PR heads compared to main; check/review counts captured. No APPROVED/CHANGES_REQUESTED reviews; COMMENTED only on #581/#510/#491. Failure logs for #587/#589/#591/#592 and #491 triaged. |
| 3 | Deduplicate PR #575 vs #558 HMAC | CLOSED | Both closed unmerged; current main publishes HMAC as Vercel sensitive and key ID encrypted; regression test 6/6. No Production key rotation is claimed. |
| 4 | Review PR #497 vs encrypted backup | OPEN | #497 is 90 ahead / 34 behind and broad/diverged. Its backup script/test are older than current main; current main has later encrypted backup protections. Mobile server-origin code is already on main in a newer implementation. Unique branding configuration remains to be decomposed. #528 was closed obsolete: its only test assertion targets code absent from current main; it had zero checks. |
| 5 | Unify webhook PR family #545–#548 | PARTIAL | Old PRs closed unmerged; current main contains signed-tenant transactional DLQ replay, tenant-scoped health route, worker idempotency and migration 077. Targeted unit tests 25/25; final buyer endpoint delivery not proven. |
| 6 | Review PR families #559/#562/#563/#566/#567/#568/#522 | PARTIAL | #566 is safer i18n candidate: 101 codes, zgh/zh-Hans, 100 machine drafts, zero fallbacks, explicit not-native-reviewed status, 4/4 forensic + deep honesty pass. #567's ber/zh codes conflict with deep registry assertions and its CI omits deep audit. #562/#563 PITR branches have complementary safety features; #522/#568 accessibility branches are complementary. #601 contains release-proof correction but its combined CI is pending. |
| 7 | Dependency audit full tree | PARTIAL | Mobile-only parent #598 passed full/production audit gates, SBOM verification, Vercel, PostgreSQL HTTP/RLS and Android Preview. Its changes were consolidated into combined #601; #601 exact-head CI is queued. Main remains unchanged. |
| 8 | Pin supported Node/PG/PostGIS/Docker versions | PARTIAL | Current main runtime preflight reports Node 22.23.4 and declared range >=22.23.4 <23; complete buyer-tested PostgreSQL/PostGIS/Docker matrix remains. |
| 9 | Remove unused packages/workflows after proof | OPEN | No removal performed; usage and coverage proof still required. |
| 10 | Regenerate inventories on final tip | PARTIAL | SBOM/license inventory refreshed on the #601 candidate; main inventory remains historical until candidate is accepted. Status remains INVENTORY_ONLY_NOT_LEGAL_CLEARANCE; no legal clearance. |
| 11 | Update evidence matrix for current main | PARTIAL | Current source baseline, 14-section plan, branch/tag inventory, PR ancestry/check/review matrix and failure-log dispositions recorded. Final independent reconciliation of all 242 items remains. |
| 12 | Prove integration branches rebased cleanly | OPEN | Several families remain diverged/stacked: GIS, buyer-delivery, i18n, PITR, accessibility and stale baseline docs. No claim all branches are rebased cleanly. |

Only item #3 is CLOSED in the working snapshot. The other 11 items remain PARTIAL or OPEN; Section 1 itself is not closed.

## 4. Important canonical branch-family decisions

- **Combined security:** PR #601 is the current combined candidate for cross-spawn 7.1.0, lockfile/runtime guard, regenerated SBOM/license inventory, and HMAC-vs-detached-Sigstore correctness. Parent #598's mobile-only checks passed, but #601 needs its own exact-head checks.
- **i18n:** #566 is the safer locale candidate; do not merge #567's locale catalogue as-is. #567 remains relevant only for unique release-hardening decomposition.
- **PITR:** consolidate #562's per-clone identity/catalog/RLS/full-manifest preconditions with #563's explicit one-branch peak/lifecycle and recovery-only timing. Add delete-returning-FAIL tests.
- **Accessibility:** consolidate #522's Playwright+axe workflow with #568's keyboard skip-link, accessible-name and contrast assertions, ensuring the tested script is the one actually executed.
- **Buyer delivery:** #497 must be decomposed; branding is the clearest remaining unique feature. Its old backup/mobile-origin implementations are superseded by current-main paths.
- **Backup adapter:** #586 is the broader paired-bundle candidate; #585 is a separate upload-only path sharing the adapter surface. No wholesale parallel merge.

## 5. Current working ledger

- CLOSED: 3
- PARTIAL: 26
- OPEN: 146
- BLOCKED: 67
- Total: 242

The original historical ledger on main remains unchanged. This working snapshot is not commercial closure and does not authorize merging any PR.

## 6. Safety boundary

No PR was merged. No write was made to main. No Production, Neon, Vercel, AWS or external buyer environment was mutated. No production PITR probe or buyer acceptance was claimed.


### Branch inventory timestamp clarification

The CSV is a point-in-time branch-ref snapshot generated immediately before the documentation PRs #594 and #603 were closed and replaced by #604. Its `open_pr_numbers` column therefore records the open-PR IDs at capture time (including #594/#603), not a live pointer after supersession. The snapshot still records the same branch refs and head SHAs at that capture time. PR #604 is the successor documentation PR on the same branch; do not interpret the CSV's historical PR-number column as current after the replacement.


## Refresh — 2026-12-01 08:44Z

The evidence branch is PR #604 (`docs/ws00-refresh-current-main-20261201`), now at `05f7ef41bede9fad7faf5e9eadda8f82b4d48d7f`. The open-PR inventory was re-read from GitHub and contains 37 PRs; branch-ref CSV contains 575 refs. PR #601 has advanced to `6ad435c0d6d659fb7a521a7d716de2dfa5ab7831`; its current OpsCore/Android/Vercel/release-preview runs are queued or pending, and no exact-head PASS or review exists. Current main remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`. Section 1 remains IN PROGRESS.


## Independent PR-family review — 2026-12-01 08:58Z

The detailed code/ancestry/check/review assessment is recorded in `WS00_PR_FAMILY_REVIEW_2026-12-01.md`. It covers #497/#528, #581/#586/#593/#585, #562/#563, #566/#567, #522/#568, the GIS chain, Dependabot failures and the #491 timeout.

Key evidence boundary: #585 and #593 both pass a loopback `rclone serve s3` protocol test, but their logs explicitly say `LOCAL_S3_PROTOCOL_ONLY`; #593 additionally says Object Lock and bucket versioning are NOT_TESTED. Do not treat these as external provider qualification. #587 fails on a stale cosign-installer SHA assertion; #589/#591/#592 fail SBOM-to-lockfile matching after mobile dependency bumps; #491's commercial PostgreSQL HTTP test timed out while isolated PostgreSQL acceptance passed and Production PITR/Neon Preview were skipped.

The live inventory has 37 open PRs and 575 branch refs. There are no approvals or changes-requested reviews; only #581, #510 and #491 have COMMENTED reviews. The current #601 head is `4c7469d503fc47c85c2c2ea8ed7cfc78b00a8acc`, with its exact-head checks still pending/queued. PR #604 remains Draft and docs-only but has a long inherited commit ancestry; it must not be merged as-is. Section 1 remains IN PROGRESS.


## Latest #601 release-preview triage — 2026-12-01 09:04Z

The first exact-head preview on `4c7469d...` generated the package and unsigned digest statement but failed at checksum-line verification because the workflow used a double-escaped newline regex. The package generator emits real newline-separated SHA-256 lines. PR #601 corrected the parser and added a regression test on head `7fd75a8edbdaa12d315b055252b7409a33f8e109`. The rerun is pending/queued; do not mark the candidate green until the new head's preview, CI, Android and Vercel checks finish and the uploaded artifact is inspected.


## Independent artifact integrity and provenance follow-up — 2026-12-01 09:14Z

The predecessor #601 preview artifact (run `46613075035`, artifact ID `15469427869`) was independently unpacked and verified: GitHub outer digest matched local SHA-256; the nested package SHA-256 and byte count matched the external statement; all 1,017 integrated-manifest files and checksum records matched. The artifact correctly remained unsigned/non-distributable with no license grant or production certification. SBOM had 491 components; license inventory had 15 expressions and 2 unclassified, still inventory-only; backend/root/mobile audits reported zero vulnerabilities.

A separate evidence defect was found: the mobile audit gate wrote GitHub's synthetic PR merge SHA into its commit field. PR #601 now corrects this by binding to `CI_COMMIT_SHA`/checked-out HEAD and rejecting mismatches; the preview workflow passes the exact PR head and a regression test was added. Current head `6d84dadbc82b649e3e49b3738dfcbc7cdcd882fa`; its four exact-head workflows are pending/queued. A fresh artifact from this new head is required before accepting the provenance fix.
