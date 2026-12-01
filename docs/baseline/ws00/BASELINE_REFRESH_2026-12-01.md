# WS-00 Source Baseline Refresh — 2026-12-01

**Observed:** 2026-12-01 (UTC)  
**Repository:** `mosamiryamany-hub/opscore-platform`  
**Method:** GitHub REST metadata and recursive Git tree reads. Read-only inspection; no runtime, Neon, Vercel, customer-host, or Production mutations.

## 1. Canonical source reference

| Field | Observed value |
|---|---|
| Default branch | `main` |
| Main SHA | `c9b3a5cc21990997cfa89a1e8625bb0a1170d076` |
| Prior closure-ledger main SHA | `10108717133b834d10f8a3457dc5b0c701e6ad7c` |
| Relationship | Current main is 4 commits ahead of the ledger's recorded SHA; the ledger SHA is its merge base |
| Recursive Git tree | 1,082 entries; `truncated=false` |

## 2. Current source-tree counts

| Inventory | Measured count |
|---|---:|
| PostgreSQL SQL migration files under `backend/sql/postgres/` | 76 |
| GitHub Actions workflow YAML files under `.github/workflows/` | 41 |
| Paths containing a `test` or `tests` directory segment | 218 |

The migration set observed on this main tip spans `000_canonical_schema.sql` through `077_webhook_retry_dlq.sql`. The count is a file count, not a claim that every migration has been executed successfully on a clean PostgreSQL 18 database.

## 3. Stale baseline PRs identified

These existing read-only inventory PRs are not current against today's main and must not be treated as accepted current-tip evidence:

| PR | Branch | Merge base | Ahead | Behind | Compare status |
|---:|---|---|---:|---:|---|
| #569 | `docs/ws00-source-baseline-20261130` | `54023cd9ec46594a36c696e033c9f1a38a83dc6f` | 1 | 7 | diverged |
| #570 | `docs/ws01-infrastructure-audit-20261130` | `54023cd9ec46594a36c696e033c9f1a38a83dc6f` | 1 | 7 | diverged |
| #571 | `docs/ws01-neon-ws02-compat-20261130` | `54023cd9ec46594a36c696e033c9f1a38a83dc6f` | 1 | 7 | diverged |

The PR #569 report records main as `54023cd9...`; PRs #570 and #571 likewise bind their evidence to that old tip. Their contents require re-verification after rebasing or regeneration; this refresh does not rebase or merge them.

## 4. Active backup/recovery stack observed

| PR | State | Base | Head SHA | Classification |
|---:|---|---|---|---|
| #581 | Open, Draft | `main` | `a2f8d45ae51695f425cf4649a713c5653b5771c4` | Paired encrypted DB + attachment recovery |
| #586 | Open, Draft | PR #581 branch | `f10961660acf6f627ef186e68134c5fdaa1b0ee1` | Off-host paired backup/restore |
| #593 | Open, Draft | PR #586 branch | `9586e94a71819cb1d4848be08d8e76155316d7d9` | Schedule, freshness watchdog, alerting |

**Metadata discrepancy:** PR #593's live head metadata reports `9586e94a...`, while its PR description contains a stale line identifying `9ff70b7e...` as the current head. The description must be reconciled before the PR is accepted.

PRs #575 and #558 (production HMAC visibility alternatives) are both closed and not merged. Their closure does not itself prove that the intended behavior exists on current main; the current workflow source still requires direct inspection.

## 5. Android preview status

The Android preview workflow associated with the #593 head was still in progress on attempt 2 at the last read. Job `142479743232` had completed dependency installation and native project generation, while `Build installable preview APK` remained in progress. No APK artifact or successful build is claimed by this baseline note.

## 6. Closure-ledger freshness warning

The current `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` was generated on 2026-11-30 and records main as `10108717133b...` with counts:

- CLOSED: 2
- PARTIAL: 23
- OPEN: 150
- BLOCKED: 67
- Total: 242

Because current main is four commits ahead, these counts are a **historical snapshot**, not a verified 2026-12-01 status. Do not carry the 2/242 closure ratio forward as current without reviewing changed code, open PR states, and new evidence against `c9b3a5cc...`.

## 7. What this refresh does and does not close

This addendum establishes a current main SHA, measured source-tree counts, identifies three stale baseline PRs, and records the active backup stack and metadata inconsistency.

It does **not** close WS-00. Remaining WS-00 work includes:
1. Reconcile the full open/closed PR inventory and branch relationships against current main.
2. Review overlapping implementation families and determine one canonical path per capability.
3. Regenerate dependency and release inventories from the current tip.
4. Reconcile every one of the 242 closure items against the current tree and current CI evidence.
5. Replace stale baseline claims only after their source evidence is rechecked.

**Safety boundary:** no merge, no main write, no Production mutation, no Neon mutation, no AWS/provider operation, and no buyer-acceptance claim was performed.


## 8. Current-main CI blockers observed on the refresh PR

The refresh PR (#594) is documentation-only (one changed file), but current-main CI still executes the full repository gates. The latest observed run has:

- `verify`: failed at the mobile dependency audit gate; preceding backend, release, provenance, security, and mobile source-contract steps passed.
- `digital-twin-postgres-18-postgis-acceptance / isolated-postgres-rls-and-http-acceptance`: passed on disposable PostgreSQL 18.
- `self-hosted-compose-fresh-db-acceptance`: skipped; this is not a pass.
- `vercel-source-verify`: failed at the same mobile dependency audit gate.
- `vercel-contract-verify`: failed because its source/deploy-bound acceptance dependency failed; the underlying disposable PostgreSQL acceptance itself passed.

The mobile audit log identifies the unaccepted root advisory as `cross-spawn <- GHSA-ghv9-86vm-4v8m` in both full and production dependency trees. The checked-in `mobile/audit-allowlist.json` has no entries. This is a real release-gate blocker and must be investigated in the dependency remediation/security workstream; it must not be bypassed by adding an undocumented or indefinite allowlist entry.

## 9. Android preview retry result

The second attempt of workflow run `46599110750` completed successfully on PR #593 head `9586e94a71819cb1d4848be08d8e76155316d7d9`:

- `android-preview`: `success`.
- Build and upload steps both completed successfully.
- Artifact: `opscore-mobile-android-preview`, 60,936,855 bytes.
- Artifact digest: `sha256:9ca8b8bf833de1789ac1e0e5c58b25285e04f9cee17f4c68e31e45f7317f8104`.
- Artifact ID: `15462909220`, not expired at the time checked.

This proves that a preview APK artifact was produced by that exact PR #593 workflow attempt. It does not prove Play Store signing, production release configuration, device-matrix acceptance, or mobile production readiness.

## 10. PR #593 metadata correction required

The PR body still states the obsolete head SHA `9ff70b7e3498604ee12e634ecd6d43517e934393`, while GitHub PR metadata and workflow evidence identify the actual head as `9586e94a71819cb1d4848be08d8e76155316d7d9`. Correct the PR description before independent review. This is metadata reconciliation only; it does not alter the branch code.


## 11. Full open pull-request inventory (2026-12-01)

GitHub returned **40 open PRs** on the first page (100 per page; all 39 returned). This is a live inventory snapshot, not a merge recommendation.

| PR | Draft | Base branch | Head branch | Title |
|---:|:---:|---|---|---|
| #594 | Yes | `main` | `docs/ws00-refresh-current-main-20261201` | docs(ws00): refresh source baseline against 2026-12-01 main |
| #593 | Yes | `feat/self-hosted-paired-offhost-backup-20261130` | `feat/self-hosted-backup-schedule-alerting-20261201` | feat(backup): schedule paired off-host backups and alert on missed recovery points |
| #592 | No | `main` | `dependabot/npm_and_yarn/mobile/expo-location-58.0.23` | chore(deps): bump expo-location from 58.0.22 to 58.0.23 in /mobile |
| #591 | No | `main` | `dependabot/npm_and_yarn/mobile/expo-58.1.0` | chore(deps): bump expo from 58.0.26 to 58.1.0 in /mobile |
| #590 | No | `main` | `dependabot/github_actions/actions/checkout-7` | chore(deps): bump actions/checkout from 4 to 7 |
| #589 | No | `main` | `dependabot/npm_and_yarn/mobile/expo-network-58.0.6` | chore(deps): bump expo-network from 58.0.5 to 58.0.6 in /mobile |
| #588 | No | `main` | `dependabot/github_actions/actions/setup-java-6.3.0` | chore(deps): bump actions/setup-java from 5.0.0 to 6.3.0 |
| #587 | No | `main` | `dependabot/github_actions/sigstore/cosign-installer-4.1.4` | chore(deps): bump sigstore/cosign-installer from 4.1.3 to 4.1.4 |
| #586 | Yes | `fix/self-hosted-encrypted-atomic-recovery-20261130` | `feat/self-hosted-paired-offhost-backup-20261130` | feat(self-hosted): upload and restore paired encrypted bundles off-host |
| #585 | Yes | `main` | `feat/offhost-s3-object-lock-recovery-20261130` | feat(backup): add S3-compatible off-host encrypted backup path |
| #584 | Yes | `main` | `docs/ledger-close-item-52-backup-empty-boundary-20261130` | [Draft] docs(closeout): reconcile verified backup artifact boundary |
| #583 | Yes | `main` | `docs/current-commercial-evidence-refresh-20261130` | [Draft] docs: refresh live commercial evidence and recovery review |
| #582 | Yes | `main` | `docs/p0-offhost-backup-recovery-gap-20261130` | [Draft] docs: P0 off-host backup and restore evidence gap |
| #581 | Yes | `main` | `fix/self-hosted-encrypted-atomic-recovery-20261130` | [Draft] Self-hosted encrypted paired backup and atomic restore recovery |
| #579 | Yes | `main` | `fix/release-attestation-explicit-fail-closed-20261130` | fix(release): distinguish HMAC attestation from detached signature verification |
| #571 | No | `main` | `docs/ws01-neon-ws02-compat-20261130` | docs(baseline): Neon inventory + WS-02 technology compatibility |
| #570 | No | `main` | `docs/ws01-infrastructure-audit-20261130` | docs(baseline): WS-01 infrastructure audit (read-only) |
| #569 | No | `main` | `docs/ws00-source-baseline-20261130` | docs(baseline): WS-00 source baseline inventory (read-only) |
| #568 | Yes | `main` | `fix/a11y-browser-audit-violations-2026-11-30` | fix(a11y): close serious browser accessibility findings |
| #567 | Yes | `main` | `fix/i18n-100-no-legacy-pricing-2026-11-29` | feat(i18n): officially adopt 101 Contact Center locales and remove legacy prices |
| #566 | Yes | `main` | `fix/i18n-100-remove-obsolete-pricing-2026-11-29` | fix(i18n): keep 100 machine-draft locales and remove legacy pricing |
| #563 | Yes | `main` | `fix/neon-pitr-sequential-branch-capacity` | fix(recovery): serialize Neon PITR branch probes |
| #562 | Yes | `main` | `fix/sequential-neon-production-pitr-probe-20261129` | fix(recovery): run Neon production PITR probes sequentially |
| #553 | Yes | `main` | `fix/sbom-license-inventory-current-20261129` | fix(licenses): regenerate third-party inventory from current SBOM |
| #550 | Yes | `main` | `fix/mobile-sync-auth-expiry-20261129` | fix(mobile): gate offline replay on verified auth and permissions |
| #528 | Yes | `feat/turnkey-buyer-delivery-20261127` | `fix/turnkey-schema-owner-reconcile-2026-11-28` | test(self-hosted): fix Migration 063 role-restoration assertion |
| #522 | No | `main` | `fix/ui-accessibility-main-2026-11-28` | fix: close current-main UI accessibility violations |
| #513 | Yes | `test/dispatcher-map-postgres-browser-e2e-20261127` | `integration/gis-crm-migration-sequence-20261128` | fix(db): sequence CRM migration after GIS 073–075 |
| #510 | Yes | `main` | `test/dispatcher-map-postgres-browser-e2e-20261127` | [Validation only] GIS stack: signed PostGIS, Dispatcher Map and million-row acceptance |
| #509 | Yes | `fix/dispatcher-map-init-order-20261127` | `test/dispatcher-map-postgres-browser-e2e-20261127` | GIS: prove authenticated PostGIS rendering in Chromium |
| #508 | Yes | `feat/gis-signed-rls-query-contract-20261127` | `fix/dispatcher-map-init-order-20261127` | GIS: render signed PostGIS features in Dispatcher Map |
| #505 | Yes | `feat/postgis-tenant-spatial-schema-20261127` | `feat/gis-signed-rls-query-contract-20261127` | feat(gis): add signed RLS spatial viewport query contract |
| #503 | Yes | `test/twin-browser-rtl-responsive-20261127` | `feat/postgis-tenant-spatial-schema-20261127` | feat(gis): add tenant-scoped PostGIS spatial feature foundation |
| #499 | Yes | `feat/digital-twin-gis-command-suite-20261127` | `test/twin-browser-rtl-responsive-20261127` | Digital Twin: Chromium RTL/responsive acceptance and expanded PostGIS scale gates |
| #498 | Yes | `feat/self-hosted-open-source-stack-20261127` | `feat/digital-twin-gis-command-suite-20261127` | feat(digital-twin): add authenticated operational twin command room and expansion blueprint |
| #497 | No | `main` | `feat/turnkey-buyer-delivery-20261127` | feat(buyer-delivery): secure branding, dynamic mobile origin and encrypted PostgreSQL backups |
| #496 | No | `main` | `feat/self-hosted-open-source-stack-20261127` | feat(self-hosted): add secure PWA shell, dispatcher map and Android preview pipeline |
| #494 | No | `feat/ops-control-rooms-agent-workspace-v1-2026-11-27` | `feat/contact-center-crm-supervisor-rtl-visual-2026-11-27` | feat(contact-center): add verified CRM linking and supervisor escalation controls |
| #491 | No | `main` | `verify/live-postgres-acceptance-ci-2026-11-27` | ci(postgres): run skipped live acceptance tests on disposable Neon branch |

### Branch-family conflicts and consolidation candidates

- **Backup/recovery:** #581 → #586 → #593 is the current paired encrypted DB+attachment chain. #585 is a separate, main-based standalone PostgreSQL dump/S3 adapter path and overlaps the S3 transport file/API; it is not a safe second merge alongside the paired bundle path without deliberate adapter consolidation. #582/#583/#584 are documentation-only claims around the same recovery gap and need evidence reconciliation.
- **Stale baseline docs:** #569/#570/#571 were authored from the older `54023cd9...` baseline and are behind current main; do not accept as current evidence.
- **GIS / Digital Twin:** #498 → #499 and #503 → #505 → #508 → #509, with #510 as validation-only and #513 as a migration integration branch, form overlapping/stacked work. They require a single dependency map and current-main revalidation before any merge.
- **Buyer delivery / self-hosted:** #496 and #497 are broad main-based feature branches; #528 is stacked on #497 and specifically addresses Migration 063 role restoration. #497 is significantly diverged (90 commits ahead, 34 behind in the observed compare) and must not be merged as a whole without decomposition/rebase and file-level review.
- **Neon PITR:** #562 and #563 are parallel main-based approaches to sequential branch probes; choose one canonical implementation after comparing code and Neon side effects. No production probe was executed by this inventory.
- **Accessibility:** #522 and #568 both address accessibility findings from different bases/scopes; deduplicate against current-main findings and each other's file changes.
- **Mobile / i18n:** #550 handles offline replay auth/permissions; #566 and #567 are competing locale/pricing branches. Preserve the official registry requirement and machine-translation disclosure in the acceptance criteria.
- **Dependency automation:** #587–#592 are Dependabot PRs. They should be handled as a dependency batch only after security audit gates pass; don't bulk-merge based on version bump alone.
- **Other cross-cutting:** #553 is SBOM/license inventory, #579 is release attestation, and #491 is live PostgreSQL acceptance. Their evidence and code paths need to be mapped to the 14-domain ledger rather than counted as closed solely because PRs are open.

## 12. WS-00 exit criteria still outstanding

WS-00 remains **IN PROGRESS**. To close it, the current-main inventory must additionally include:
1. Full branch ancestry and merge-base analysis for all 40 open PRs, with an explicit canonical-vs-duplicate decision for each overlapping family.
2. Exact status/check/review inventory for all open PRs; distinguish Draft, blocked, failed, skipped, pending and passed.
3. All merged PRs since the ledger SHA `10108717133b...` and their changed paths, to determine which of the 242 ledger items may have changed.
4. Regenerated dependency, SBOM, release, and artifact manifests from current `main`.
5. A reconciled 242-item ledger at current main SHA, with each closure claim tied to exact source/test/runtime evidence.


## 13. Canonical 14-section closure structure (taken from the 242-item ledger)

The authoritative ledger on current main has exactly 14 numbered sections. The following are descriptive titles derived from the actual item sets; the section numbers and item IDs remain authoritative:

| Section | Canonical workstream | Items |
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

**Correction to the conversational priority sketch:** this numbered ledger is the source of truth. The earlier provisional 14-topic ordering was not an exact transcription of the ledger. Execution must follow the numbered sections above, beginning with Section 1, and must not reorder them without a documented dependency/safety reason.

## 14. Current Section 1 item-by-item status (ledger baseline, not yet re-certified)

The main ledger currently records Section 1 as 5 PARTIAL and 7 OPEN, with no CLOSED items:

| ID | Item | Ledger status | Evidence needed now |
|---:|---|---|---|
| 1 | Re-match main/commits/tags/branches | PARTIAL | Current main SHA is measured; full tags/branches and commit inventory still incomplete |
| 2 | Review all open PRs for overlap | PARTIAL | 40 open PRs enumerated; complete per-PR ancestry/check/review analysis still outstanding |
| 3 | Deduplicate PR #575 vs #558 HMAC | OPEN | Both are closed, not merged; verify current-main code path and close-out rationale |
| 4 | Review PR #497 vs encrypted backup | OPEN | #497 is 90 ahead / 34 behind current main and diverged; decompose before accepting |
| 5 | Unify webhook PR family #545-#548 | OPEN | Fresh-base implementation and tests not established by this audit |
| 6 | Review PRs #559/#562/#563/#567/#568/#522/#528 | OPEN | Compare branches, checks, reviews, conflicts and canonical path individually |
| 7 | Dependency audit full tree | OPEN | Current mobile custom audit gate fails; obtain complete full-tree reports and remediation |
| 8 | Pin supported Node/PG/PostGIS/Docker versions | PARTIAL | Current tree measures Node 22.23.4; all buyer-tested runtime pins not established |
| 9 | Remove unused packages/workflows after proof | OPEN | No removal performed; first prove references and coverage |
| 10 | Regenerate inventories on final tip | PARTIAL | This refresh measures source tree; dependency/SBOM/release inventories remain stale or unverified |
| 11 | Update evidence matrix for current main | PARTIAL | This addendum exists; full matrix reconciliation remains |
| 12 | Prove integration branches rebased cleanly | OPEN | Branch-family ancestry and merge-base inventory incomplete |

No item above is marked closed by this addendum. The 242-item ledger itself was not modified; its SHA on current main is `808aa40db8df75e58c098d0e310c8e5836e0201d`, and it still records its historical main SHA `10108717133b...`.

## 15. Selected high-risk PR checks and review evidence

This is a targeted high-risk sample, not yet the complete check/review inventory for all 40 open PRs.

| PR | Check evidence | Review evidence | Interpretation |
|---:|---|---|---|
| #569 | `verify`, isolated Postgres, CodeQL passed; multiple deployment/compose/Neon probes skipped | No submitted reviews | Historical docs branch; 1 ahead / 7 behind and diverged |
| #570 | `verify`, isolated Postgres, CodeQL passed; multiple deployment/compose/Neon probes skipped | No submitted reviews | Historical docs branch; 1 ahead / 7 behind and diverged |
| #571 | `verify`, isolated Postgres, CodeQL passed; multiple deployment/compose/Neon probes skipped | No submitted reviews | Historical docs branch; 1 ahead / 7 behind and diverged |
| #497 | Main CI, isolated Postgres, self-hosted compose and Android preview passed in its recorded 2026-11-28 run; production/Neon probes skipped | No submitted reviews | 90 ahead / 34 behind, diverged; not merge-ready |
| #528 | No check-runs returned for the selected head | No submitted reviews | Stacked on #497, 3 ahead / 16 behind current main; not independently accepted |
| #581 | Isolated Postgres, self-hosted compose, installer, local runtime and Vercel contract checks passed in its recorded run; Neon/deploy probes skipped | One COMMENTED review on earlier head `472cedc...` with four resource-boundary/plaintext-temp findings | Current head later adds aggregate size limits and orphan workspace cleanup tests; abrupt-termination plaintext-at-rest risk remains |
| #585 | Protocol acceptance and isolated Postgres passed; self-hosted compose and Neon/deploy probes skipped | No submitted reviews | Standalone encrypted PostgreSQL S3 path; overlaps adapter with paired chain |
| #586 | Verify, isolated Postgres, compose, installer, paired off-host and local runtime passed in its recorded run; Neon probes skipped | No submitted reviews | Paired bundle path includes remote download/restore and both backup schema identifiers |
| #593 | Verify, paired off-host, compose, installer, local runtime, isolated Postgres and Android preview passed on exact head `9586e94a...`; two Neon probes skipped | No submitted reviews | Draft; Android preview artifact exists, but no AWS/customer-host durability proof |
| #594 | CodeQL and all three CodeQL language analyses passed; `verify` failed; compose acceptance skipped; isolated Postgres was still running at last poll | No submitted reviews | Draft documentation-only refresh; CI is not green |

### PR #581 review finding re-check

The older COMMENT review raised four concrete points. On current PR #581 head `a2f8d45a...`:
- Aggregate DB + attachment size bounds are now implemented with configurable `OPSC_BACKUP_MAX_TOTAL_BYTES`, a documented default and hard cap; tests cover oversized DB, oversized pair, and oversized restore.
- Restore encrypted input is size-checked before decryption; stream paths have byte meters.
- Orphan workspace cleanup now records PID/start ticks, preserves live workspaces, and reaps stale workspaces on a later workspace creation; tests prove stale removal and live-workspace retention.
- **Residual remains:** database dump and decrypted plaintext are still written to local workspace files. Cleanup is not guaranteed immediately after SIGKILL/power loss; stale workspaces are only reaped on a later backup/restore invocation (and ambiguous ownerless directories have a grace period). This does not prove crash-resilient encrypted scratch storage. Keep the review concern open for commercial acceptance.

### #585 vs #586 adapter consolidation

The exact changed-file lists share:
- `backend/scripts/install-rclone.sh`
- `backend/scripts/offhost-backup-s3.js`
- `backend/test/offhost_backup_s3.test.js`

The #586 adapter is the broader candidate: it adds `downloadEncryptedBackup` and `verifyObjectLockNotExpired`, retains both `opscore.encrypted-postgres-backup.v1` and `opscore.self-hosted-backup-bundle.v1` schema support, and tests paired bundle download. #585 has upload-only implementation. This is evidence that #586 currently subsumes more of the shared adapter surface, not approval to merge either PR; verify every #585-only safeguard/test/runbook item before retiring or consolidating it.

## 16. Current PR #594 CI blocker details

At the last completed `verify` job read for run `46601925280` (head `97cd382...`):
- Backend install, syntax, production smoke contracts, pricing/voice policy, contact-center contracts, production preflight/runtime gates, encrypted backup tests, webhook retry/DLQ tests, OIDC/logical restore safety, hardened metadata, backend release regression, performance gate, provenance verification, backend security dependency audit, mobile install and mobile source contracts all passed.
- The mobile custom dependency gate failed with:
  `MOBILE_AUDIT_GATE {"verdict":"FAIL","fullTree":{"accepted":0,"unaccepted":1},"productionTree":{"accepted":0,"unaccepted":1}}`
  `UNACCEPTED_FINDING FULL_TREE cross-spawn <- GHSA-ghv9-86vm-4v8m`
  `UNACCEPTED_FINDING PRODUCTION_TREE cross-spawn <- GHSA-ghv9-86vm-4v8m`
- The lockfile currently resolves `cross-spawn@7.0.6`. The audit allowlist is empty. No dependency change or allowlist bypass was made.
- The separate `npm audit --omit=dev` command earlier in the same job reported zero vulnerabilities; the custom gate then audited both full and production scopes and failed both. Preserve this distinction rather than conflating the two checks.

The isolated PostgreSQL 18 job had completed migrations, signed tenant-context/RLS tests, composite-FK tests, and Digital Twin/PostGIS gates successfully, but its real HTTP/Dispatcher Map browser acceptance and subsequent evidence/export steps were still running/pending at the last poll. Do not claim the job passed until its final conclusion is observed.


## 17. Additional Section 1 branch-ancestry corrections (live compare against current main)

The following comparisons were measured against `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`:

| PR | Current branch relationship | Ahead | Behind | Merge base | Finding |
|---:|---|---:|---:|---|---|
| #497 | diverged | 90 | 34 | `4df283b4182a...` | Broad buyer-delivery branch; requires decomposition |
| #528 | diverged | 81 | 38 | `f68ec555e5b2...` relative to its own head/base comparison | Stacked on #497; do not describe as a small isolated test-only delta against main |
| #522 | diverged | 13 | 2 | `ddc9559b3271...` | Accessibility branch needs current-main reconciliation |
| #568 | diverged | 5 | 7 | `54023cd9ec46...` | Accessibility branch shares old baseline with #569-#571 |
| #567 | diverged | 109 | 7 | `54023cd9ec46...` | Very broad i18n/pricing/release/documentation diff; do not merge as a narrow locale change |
| #562 | diverged | 7 | 12 | `60a72d7cec41...` | Older PITR sequential-probe implementation |
| #563 | diverged | 2 | 7 | `54023cd9ec46...` | Newer PITR sequential-probe branch; same core collector and test files as #562 |

#562 and #563 both change `backend/scripts/collect-production-recovery-point.js` and `backend/test/production-recovery-point-collector.test.js`; their comparison is itself diverged (7 ahead / 7 behind, merge base `60a72d7...`) and also carries unrelated SBOM/install/restore-gate paths on the #563 side. They are competing implementations, not a clean fast-forward sequence. A canonical choice requires code-level review of concurrency semantics, branch-capacity handling, production read-only boundaries, and test evidence.

#528's exact base branch is `feat/turnkey-buyer-delivery-20261127`, not `main`. Its compare against current main includes inherited #497 files and substantial branch history. The earlier short description of #528 as a small test-only delta is therefore withdrawn.

#581 and #586 both report current `main` as their ancestry base; compare against current main returned #581 ahead 67 / behind 0 and #586 ahead 140 / behind 0. These are stacked feature branches with a large accumulated commit history; do not infer the number of new commits unique to the later PR from the cumulative main comparison.

## 18. Section 1 acceptance boundary after this pass

This pass has materially advanced source/branch inventory and uncovered real branch conflicts, but Section 1 remains **OPEN / IN PROGRESS**:
- The 39-PR inventory is enumerated.
- High-risk review/check evidence has been collected for 10 PRs, not all 39.
- Branch comparisons have been measured for the baseline trio and selected overlapping families, not all 39.
- No dependency remediation was made; the mobile audit gate remains failed.
- No tags/release manifest/dependency SBOM was fully regenerated from current main.
- The canonical closure ledger remains historical and has not been rewritten.
- No merge, main write, production write, or external AWS operation occurred.

Next Section 1 tasks, in order:
1. Finish ancestry/check/review evidence for all remaining open PRs.
2. Resolve #575/#558 HMAC path and #545-#548 webhook family against current-main code and tests.
3. Complete dependency tree/SBOM/license/release inventory from the exact main SHA.
4. Verify Node/PostgreSQL/PostGIS/Docker pins against actual buyer acceptance matrices.
5. Update the 242-item ledger and evidence matrix only after each item has exact current-tip evidence.


## 19. Section 1 resolution evidence: HMAC and webhook PR families

### Item 3 — PR #575 vs #558 HMAC duplication

Both PRs are now **closed, unmerged**. Their patch content is functionally the same one-line workflow correction: initial production migration must publish `OPSC_TENANT_CONTEXT_HMAC_KEY` as Vercel `sensitive`, while the non-secret `OPSC_TENANT_CONTEXT_KEY_ID` remains `encrypted`.

Current `main` contains that exact distinction in `.github/workflows/production-migration.yml`. The regression test `backend/test/production-tenant-hmac-rotation-workflow.test.js` asserts the HMAC entry is sensitive and key ID encrypted. On current-main PR #594 head run `46601925280`, the file-level test report is `production-tenant-hmac-rotation-workflow.test.js tests=6 pass=6 fail=0`.

**Disposition:** Section 1 item #3 is evidence-supported as **CLOSED (duplicate PRs resolved in current main)**. This is a code/test disposition only; it does not prove that the Production Vercel environment was mutated or that any HMAC key was rotated.

### Item 5 — webhook PR family #545–#548

PRs #545, #546, #547 and #548 are all **closed, unmerged**. The intended behavior is now present on current `main`:
- `backend/src/webhook-dlq-replay.js` requires a caller-supplied signed-tenant client, locks the row, enforces tenant scope and dead-letter state, and appends the audit-chain event within the same transaction.
- `backend/src/server.js` exposes the owner/admin replay route and tenant-scoped health route through `withSignedTenantClient`.
- `backend/scripts/postgres-webhook-worker.js` sends the stable tenant-scoped `idempotency-key` alongside `x-opscore-delivery`.
- `backend/src/webhook-idempotency.js`, `backend/scripts/webhook-dlq-alerts.js`, migration `077_webhook_retry_dlq.sql`, and the associated tests/runbook are present.

On current-main PR #594 head run `46601925280`, exact test reports observed:
- `postgres-webhook-worker.test.js`: 9/9 passed
- `webhook-dlq-alerts.test.js`: 5/5 passed
- `webhook-dlq-replay.test.js`: 9/9 passed
- `webhook-idempotent-delivery.test.js`: 2/2 passed

**Disposition:** Section 1 item #5 is **PARTIAL**, not closed. The source-level family is consolidated on current main and its unit tests pass, but the complete current-main PostgreSQL 18 HTTP/RLS acceptance job had not reached a final conclusion at the last poll, and no real external buyer endpoint delivery was performed. The old PRs themselves remain closed/unmerged; do not reopen or merge them as a bundle.

## 20. Dependency audit root cause — mobile cross-spawn

Current `mobile/package-lock.json` resolves a single `cross-spawn@7.0.6` entry. Its two direct transitive requesters in the lockfile are:
- `@expo/spawn-async@1.8.0` → `cross-spawn ^7.0.6`
- `@react-native/debugger-shell@0.88.1` → `cross-spawn ^7.0.6`

The open Dependabot Expo upgrade PR #591 was inspected. Its lockfile still resolves `cross-spawn@7.0.6`, and the same two parent packages still request `^7.0.6`; therefore #591 does **not** remediate this advisory.

The GitHub-reviewed advisory `GHSA-ghv9-86vm-4v8m` identifies `>=7.0.0, <7.1.0` as affected and `7.1.0` as the fixed 7.x release. It describes Windows command injection when untrusted arguments reach batch files through `cmd.exe`; other platforms are not affected. This project still has a critical audit finding and the fix must be applied to the lockfile with a reproducible npm install, then verified by `npm ci`, both full/production audit scopes, mobile tests and Android preview. No allowlist bypass or unverified lockfile edit has been made.

**Disposition:** Section 1 item #7 remains **OPEN / BLOCKING** until the fixed dependency tree is committed and the custom gate passes. The fix should be isolated from #593 and from the documentation-only #594 branch.


## 21. Refreshed 242-item working ledger

A new, non-destructive working snapshot was generated on this branch:
`docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242_2026-12-01.json`

It preserves all 242 item IDs and updates only the Section 1 items with evidence actually inspected in this pass. The original historical ledger on `main` is unchanged.

| Status | Historical main ledger | Refreshed working snapshot |
|---|---:|---:|
| CLOSED | 2 | 3 |
| PARTIAL | 23 | 24 |
| OPEN | 150 | 148 |
| BLOCKED | 67 | 67 |
| **Total** | **242** | **242** |

The only item promoted to CLOSED is item #3 (duplicate HMAC PR disposition), supported by the current-main workflow source and its 6/6 passing regression test. Item #5 was advanced from OPEN to PARTIAL because its source-level consolidation and 25 targeted unit tests are present, but final PostgreSQL HTTP/RLS acceptance and a real external endpoint delivery are not established. No other item was promoted to CLOSED.

This is a **working evidence snapshot**, not a claim that Section 1 is complete or that any of the 14 sections is commercially closed. The canonical ledger replacement, if desired, must wait for the final independent review and the agreed main-branch merge process.


## 22. Additional Section 1 evidence — PR #559 and release attestation

PR #559 is closed and unmerged. Its intended key-custody change is now present on current `main`:
- `.github/workflows/vercel-deploy.yml` reads `OPSC_RELEASE_PACKAGE_ATTESTATION_KEY` from the GitHub `production` Environment secret, rejects missing/short/whitespace-padded/newline values, masks the value, and writes it to `GITHUB_ENV` for the signing step.
- `backend/test/release-attestation-workflow.test.js` asserts the GitHub secret source, fail-closed validation, retained PITR evidence gate, and independent HMAC verification.
- The current-main verify run `46601925280` reported `release-attestation-workflow.test.js tests=4 pass=4 fail=0`.

This is source/test evidence only. It does not prove the GitHub Production Environment secret has been configured with the currently active key, nor that a production release was executed with it.

Section 1 item #6 is therefore advanced to **PARTIAL** in the working ledger. The competing PITR branches #562/#563, broad i18n branch #567, accessibility branches #522/#568, and stacked buyer-delivery branch #528 still require full code-level review and canonical decisions.

## 23. PR #497 encrypted backup overlap — current disposition

PR #497's diff is broad, not a small backup-only change. It includes:
- an encrypted PostgreSQL dump/restore implementation and tests,
- PostgreSQL TLS CA normalization changes,
- branding configuration and public branding API,
- self-hosted release-proof integration,
- mobile server-origin configuration stored in SecureStore and API wiring.

The PR is 90 commits ahead / 34 behind current main and diverged from merge base `4df283b...`. PR #528 is stacked on its branch and is also substantially diverged from current main. This is not safe to merge as one unit. The current main already contains a newer encrypted PostgreSQL backup path and paired bundle work on #581/#586; compare behavior and tests before deciding whether any #497-only feature remains needed.

**Disposition:** Section 1 item #4 remains OPEN. No part of #497 or #528 was merged or cherry-picked in this pass.


## 24. Section 1 dependency remediation progress — PR #595

A separate, isolated code PR was created from the exact current-main SHA:
- PR #595 — Draft, open, not merged.
- Branch: `fix/mobile-cross-spawn-7-1-0-20261201`
- Head: `38ccaff860333247c731f2c5770c1f5af1059509`
- Changed files only: `mobile/package.json`, `mobile/package-lock.json`.

The change adds an exact npm override for `cross-spawn@7.1.0` and updates the single lock entry to the official registry tarball with the published SHA-512 integrity. Its two parents remain unchanged: `@expo/spawn-async@1.8.0` and `@react-native/debugger-shell@0.88.1`. No audit allowlist exception was introduced.

**Actual CI evidence on exact PR #595 head:**
- Verify job `142491726394`: SUCCESS.
- Backend install and mobile `npm ci --ignore-scripts`: SUCCESS.
- Mobile install: 479 packages added, 480 audited, 0 vulnerabilities.
- `npm run verify`: SUCCESS.
- Custom audit gate: `MOBILE_AUDIT_GATE {"verdict":"PASS","fullTree":{"accepted":0,"unaccepted":0},"productionTree":{"accepted":0,"unaccepted":0}}`.
- The isolated PostgreSQL 18 HTTP/RLS job and Android Preview workflow were still in progress at the last poll; do not count them as passed yet.
- Self-hosted compose acceptance was SKIPPED, not passed.

**Disposition:** Section 1 item #7 is advanced from OPEN to PARTIAL in the working ledger. This proves the dependency fix and both mobile audit scopes on the isolated PR branch. It does not make current `main` safe yet; the fix remains Draft/unmerged. Do not mark the item CLOSED until the remaining PR checks complete, independent review accepts the lockfile, and the fix is merged through the approved process.

## 25. Selected branch-family review — PITR, i18n and accessibility

### PITR #562 vs #563

Both PRs are Draft/open with no submitted reviews and both have successful source/isolated-Postgres CI, while their Production PITR probes and deployment-bound Neon probes are skipped.

- #562: head `ec657401...`, base `60a72d7...`; 7 ahead / 12 behind current main, diverged.
- #563: head `3076045a...`, base `54023cd9...`; 2 ahead / 7 behind current main, diverged.
- The branches are themselves diverged (7 ahead / 7 behind) and modify the same collector and test files.

**Code review finding:** #562 starts `restoreStartedAt` before the reference clone and sets duration to the sum of both clone-materialization durations. That overstates the actual PITR restore duration because the reference clone is a comparison baseline, not the restore under measurement. #563 starts the timer immediately before creating the recovery clone and ends it after that clone reaches ready, which is the better RTO measurement boundary. Both implementations use one temporary branch at a time and `deleteTemporaryBranch` verifies absence by listing branches after DELETE.

**Provisional preference:** #563's timing boundary is preferable, but it is not accepted as merge-ready. It must be rebased onto current main, the cleanup evidence path reviewed after rebase, and its exact tests rerun. No Production PITR probe was run or authorized.

### i18n #566 vs #567

Both are Draft/open, have no submitted reviews, share stale base `54023cd9...`, and are substantially diverged:
- #566: 100 ahead / 7 behind current main, 44 changed files.
- #567: 109 ahead / 7 behind current main, 48 changed files.
- Comparing their heads directly is diverged (109 ahead / 100 behind); they are not a linear sequence.

Current main still has 105 catalogued locale codes and a 105-locale manifest, including four English-fallback locales. #566 changes the target to 101 locales: one English source and 100 explicitly machine-draft translations, with zero English fallbacks; it also updates `zh` to `zh-Hans` and `ber` to `zgh`. That is more transparent about translation provenance than #567's `official_machine_translation` status, which risks conflating an official language code/catalogue with an officially reviewed translation. #566's tests and CI passed on its stale base, but it is still not current-main evidence.

**Provisional preference:** use #566's explicit machine-draft provenance as the safer basis, but rebase and revalidate all locale codes against the authoritative language registry, loader, manifest, RTL metadata and notice coverage before acceptance. Neither PR is merge-ready.

### Accessibility #522 vs #568

Both modify the same four UI files and both have successful recorded browser-a11y/verify/CodeQL checks, but no submitted reviews:
- #522: 13 ahead / 2 behind current main; based on a more recent accessibility branch `ddc9559...`.
- #568: 5 ahead / 7 behind current main; based on stale `54023cd9...`.
- Direct comparison is diverged (5 ahead / 18 behind).

The diffs are competing changes to command-palette naming, room-card semantics and the results container. #522 adds a localized visually-hidden label but reuses the existing `nav.operationsConsole` wording for the palette action; #568 uses `aria-label="⌘K"`, which names a shortcut rather than the command-palette action. Neither is accepted without verifying the rendered accessible name, keyboard interaction and screen-reader behavior on the current-main page. Prefer #522's dedicated accessibility workflow as a starting point, not a merge decision.

**Disposition:** Section 1 item #6 remains PARTIAL. The canonical choices are provisional only; all selected PRs still need current-main rebase/reconciliation and independent review.


## 26. SBOM verification correction and regeneration status

The first PR #595 code-only head `38ccaff860333247c731f2c5770c1f5af1059509` passed the OpsCore `verify` job and the mobile full/production audit gate. However, its separate Vercel source-verify job **failed** at `Verify CycloneDX SBOM against current package manifests and lockfiles` because:
- The deterministic SBOM serial no longer matched the changed mobile lockfile.
- The SBOM and its license inventory still identified `cross-spawn@7.0.6`.

This was a legitimate release gate, not a false positive. The fix PR was extended with regenerated:
- `docs/sbom/opscore-v0.11.62.cyclonedx.json`
- `docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json`

The regenerated files were reconciled against both committed lockfiles:
- CycloneDX 1.6; 491 components; 245 dependency records / 880 dependency edges.
- Deterministic serial: `urn:uuid:7f667b80-3c30-45b8-ac33-6afdbb743ad4`.
- Exactly one `cross-spawn@7.1.0` SBOM component with the published SHA-512 hash.
- 491 license inventory records exactly matching the SBOM; 15 expressions; 2 unclassified.
- Inventory source commit `0c3e1d53...` contains the same SBOM blob referenced by the inventory.
- Legal status remains `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`; no clearance or license grant is implied.

The current PR #595 head is now `0a6763b5eb96abfb9b980d62173a9c51b8a2ac06`. CodeQL checks had started, but the latest-head OpsCore and Vercel verification runs had not yet appeared/completed at the last poll. Therefore the SBOM fix is **reconciled at source level but not yet CI-accepted**. Item #7 and item #10 remain PARTIAL; no closure promotion is made.



## 24. Section 1 dependency remediation update — PR #595

A separate Draft PR #595 now carries the mobile advisory fix:
- Branch: `fix/mobile-cross-spawn-7-1-0-20261201`
- Latest head: `0a6763b5eb96abfb9b980d62173a9c51b8a2ac06`
- Base: `main` at `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`
- Actual changed files: `mobile/package.json`, `mobile/package-lock.json`, `docs/sbom/opscore-v0.11.62.cyclonedx.json`, `docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json`. `docs/sbom/SBOM_GENERATION_RESULT.json` is unchanged from main; the PR description must not count it as a changed file.

### Verified evidence and remaining gap

On intermediate code head `38ccaff860333247c731f2c5770c1f5af1059509`:
- OpsCore CI `46603912487` completed SUCCESS. Its verify job included successful mobile dependency installation, mobile source/contracts, and the custom full + production dependency audit gate.
- Android Preview `46603912376` completed the APK build and upload; artifact `15464379106`, SHA-256 `2cd30a81396f92588e22926bb02d15c496ef2a3128c0f9e301601e05017b1dd4`.
- Vercel source-verify `46603912236` FAILED specifically at `Verify CycloneDX SBOM against current package manifests and lockfiles`, because the SBOM on that intermediate head still contained the old `cross-spawn@7.0.6`.

The PR then regenerated the SBOM and third-party inventory in later commits, culminating at `0a6763b5...`. The current SBOM contains 491 components / 245 dependency records / 880 dependency edges, one `cross-spawn@7.1.0` component with the SHA-512 digest corresponding to the lockfile integrity, and the inventory remains `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`. The generation summary file is unchanged because it already reports 491 components and 245 edges.

**Latest-head verification is still outstanding:** the only checks currently observed on `0a6763b5...` are CodeQL dynamic checks; the full OpsCore CI and Vercel source-verify have not yet rerun on this latest head. Therefore Section 1 item #7 is promoted only from OPEN to **PARTIAL**, not CLOSED. PR #595 remains Draft and unmerged.



## 24. Cross-spawn security remediation work started

A separate, isolated remediation PR has been created:
- PR #596 — `fix(mobile): remediate cross-spawn GHSA-ghv9-86vm-4v8m`
- Branch: `security/fix-cross-spawn-ghsa-20261201`
- Base: current `main` `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`
- Head: `836d8ab5ccb54d1081ae9587e866950d51d87829`
- Only two files changed: `mobile/package.json` and `mobile/package-lock.json`.

The package override pins `cross-spawn@7.1.0`; the one lockfile entry now points to the official npm tarball and carries the SRI hash independently found in other published npm lockfiles. Both existing parent semver ranges (`^7.0.6`) accept 7.1.0. No audit allowlist was changed.

**Important verification boundary:** PR #596 CI run `46604795732` has started. At the last poll, `verify` and isolated PostgreSQL acceptance were still in progress, while the self-hosted compose job was skipped. There is no completed evidence yet that `npm ci` accepts the new lockfile or that the custom full/production audit gate passes. PR #596 remains Draft and must not be merged before exact-head results and independent review.

The working ledger now records item #7 as PARTIAL (remediation branch and exact-head CI started), not CLOSED. Counts: CLOSED 3, PARTIAL 26, OPEN 146, BLOCKED 67. The historical main ledger remains unchanged.


## 24. Correction — canonical mobile cross-spawn remediation branch

A later live comparison identified two duplicate remediation branches in addition to the original inventory:
- **PR #595** `fix/mobile-cross-spawn-7-1-0-20261201`, head `de546669842a84cdccd4ba27789895b64acc6c39`, is retained as the canonical candidate. It includes the exact npm override and lockfile SRI, updated CycloneDX SBOM and third-party license inventory, and additional `verify-mobile.js` assertions that check the installed and locked package version plus unchanged parent semver ranges.
- PR #596 used byte-identical `mobile/package.json` and `mobile/package-lock.json` to #595, so it was closed as a duplicate.
- PR #597's branch-scoped npm regeneration workflow completed successfully. Its generated lockfile is byte-for-byte identical to #595's, including the same registry tarball and SHA-512 integrity. It was closed as a duplicate after this independent generation check. Its temporary workflow remains only on the closed branch and was not merged.

**Current boundary:** PR #595 remains Draft. Latest-head run `46604871176` was queued at the last poll; its `verify`, isolated PostgreSQL acceptance and Android Preview have not yet completed. The earlier code-only head passed verify, but that is not evidence for the current SBOM/inventory head. Do not promote Section 1 item #7 beyond PARTIAL until the latest exact SHA passes npm ci, both audit scopes, the custom audit gate, mobile verification and Android Preview.

The working ledger now has CLOSED 3 / PARTIAL 26 / OPEN 146 / BLOCKED 67 (242 total). This is still a working snapshot, not Section 1 closure.


## 25. Canonical PR renumbering — mobile dependency remediation

The remediation owner consolidated the identical code into **PR #598** and closed PR #595 as superseded. The canonical current PR is:
- PR #598 — `fix/mobile-cross-spawn-7-1-0-verify-20261201`
- Head: `de546669842a84cdccd4ba27789895b64acc6c39`
- Draft, open, base remains current main `c9b3a5cc...`
- Five changed files: `mobile/package.json`, `mobile/package-lock.json`, `mobile/scripts/verify-mobile.js`, CycloneDX SBOM, and third-party license inventory.

Correction to the previous SBOM note: `docs/sbom/SBOM_GENERATION_RESULT.json` is unchanged from main and is not in PR #598's diff. Do not claim that result manifest itself was regenerated.

PR #597's separate npm regeneration workflow completed successfully with Node 22.23.4/npm 10.9.9, verified every resolved `cross-spawn` entry is 7.1.0, and committed a lockfile byte-identical to PR #598. PR #597 was closed as duplicate. PR #596 was also closed after its package and lockfile were proven byte-identical. PR #595 was closed as superseded by #598.

At the latest poll, #598's verify and PostgreSQL acceptance jobs were not complete; Android Preview was queued. Keep the dependency item PARTIAL, and keep #598 Draft until exact-head checks and independent review complete.


## 27. Complete ancestry inventory — all 41 open PRs

All 41 open PRs returned by GitHub at this snapshot were compared against current `main` `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`. The ahead/behind values below describe each PR head against current main; for stacked PRs, they include inherited history and are **not** the PR's unique change count.

| PR | PR base branch | Relation to current main | Ahead | Behind | Merge base |
|---:|---|---|---:|---:|---|
| #600 | `main` | ahead | 2 | 0 | `c9b3a5cc...` |
| #598 | `main` | ahead | 6 | 0 | `c9b3a5cc...` |
| #594 | `main` | ahead | 22 | 0 | `c9b3a5cc...` |
| #593 | `feat/self-hosted-paired-offhost-backup-20261130` | ahead | 202 | 0 | `c9b3a5cc...` |
| #592 | `main` | ahead | 1 | 0 | `c9b3a5cc...` |
| #591 | `main` | ahead | 1 | 0 | `c9b3a5cc...` |
| #590 | `main` | ahead | 1 | 0 | `c9b3a5cc...` |
| #589 | `main` | ahead | 1 | 0 | `c9b3a5cc...` |
| #588 | `main` | ahead | 1 | 0 | `c9b3a5cc...` |
| #587 | `main` | ahead | 1 | 0 | `c9b3a5cc...` |
| #586 | `fix/self-hosted-encrypted-atomic-recovery-20261130` | ahead | 140 | 0 | `c9b3a5cc...` |
| #585 | `main` | ahead | 32 | 0 | `c9b3a5cc...` |
| #584 | `main` | ahead | 2 | 0 | `c9b3a5cc...` |
| #583 | `main` | diverged | 3 | 1 | `dae046f7...` |
| #582 | `main` | diverged | 1 | 1 | `dae046f7...` |
| #581 | `main` | ahead | 67 | 0 | `c9b3a5cc...` |
| #579 | `main` | diverged | 4 | 1 | `dae046f7...` |
| #571 | `main` | diverged | 1 | 7 | `54023cd9...` |
| #570 | `main` | diverged | 1 | 7 | `54023cd9...` |
| #569 | `main` | diverged | 1 | 7 | `54023cd9...` |
| #568 | `main` | diverged | 5 | 7 | `54023cd9...` |
| #567 | `main` | diverged | 109 | 7 | `54023cd9...` |
| #566 | `main` | diverged | 100 | 7 | `54023cd9...` |
| #563 | `main` | diverged | 2 | 7 | `54023cd9...` |
| #562 | `main` | diverged | 7 | 12 | `60a72d7c...` |
| #553 | `main` | diverged | 11 | 24 | `33b745ba...` |
| #550 | `main` | diverged | 28 | 24 | `33b745ba...` |
| #528 | `feat/turnkey-buyer-delivery-20261127` | diverged | 81 | 38 | `f68ec555...` |
| #522 | `main` | diverged | 13 | 2 | `ddc9559b...` |
| #513 | `test/dispatcher-map-postgres-browser-e2e-20261127` | diverged | 192 | 41 | `3cc84f92...` |
| #510 | `main` | diverged | 187 | 41 | `3cc84f92...` |
| #509 | `fix/dispatcher-map-init-order-20261127` | diverged | 187 | 41 | `3cc84f92...` |
| #508 | `feat/gis-signed-rls-query-contract-20261127` | diverged | 106 | 41 | `3cc84f92...` |
| #505 | `feat/postgis-tenant-spatial-schema-20261127` | diverged | 87 | 41 | `3cc84f92...` |
| #503 | `test/twin-browser-rtl-responsive-20261127` | diverged | 77 | 41 | `3cc84f92...` |
| #499 | `feat/digital-twin-gis-command-suite-20261127` | diverged | 68 | 41 | `3cc84f92...` |
| #498 | `feat/self-hosted-open-source-stack-20261127` | diverged | 55 | 41 | `3cc84f92...` |
| #497 | `main` | diverged | 90 | 34 | `4df283b4...` |
| #496 | `main` | diverged | 22 | 41 | `3cc84f92...` |
| #494 | `feat/ops-control-rooms-agent-workspace-v1-2026-11-27` | diverged | 69 | 41 | `3cc84f92...` |
| #491 | `main` | diverged | 28 | 2 | `ddc9559b...` |

### Ancestry conclusions

- 14 PR heads are clean descendants of current main in this comparison: #598, #594, #593, #592, #591, #590, #589, #588, #587, #586, #585, #584 and #581. Clean ancestry does not imply green checks or approval.
- The backup chain is stacked: #581 → #586 → #593. Their 67 / 140 / 202 ahead counts are cumulative, not independent deltas. #585 is a separate S3 adapter branch (32 ahead) and shares adapter surface with #586.
- The GIS/Digital Twin family is based on old main `3cc84f92...` and is 41 commits behind current main. #509 and #510 have the same head SHA `d7b855cd...`; #510 is validation-only, while #509 is stacked on #508. #498 → #499 → #503 → #505 → #508 → #509/#510 → #513 is not ready for wholesale merge.
- #496 and #497 are broad, diverged buyer/self-hosted branches; #528 is stacked on #497. None should be merged as a single undivided change.
- #569/#570/#571 share stale base `54023cd9...` and are each 1 ahead / 7 behind; #568, #566, #567 and #563 share that same stale ancestry family. #562 has a different older base `60a72d7...` and is 7 ahead / 12 behind.
- #550/#553 share old base `33b745ba...`; #491/#522 share base `ddc9559b...`; #579/#582/#583 derive from `dae046f...`. These require current-main reconciliation.
- The Dependabot PRs #587–#592 are each one commit ahead of current main, but each remains independently subject to its own test, audit and compatibility gates.
- PR #598 is the new mobile security + SBOM remediation candidate. Its CI has been queued on the current head; the earlier code-only head passed the mobile gate but failed Vercel SBOM verification before the SBOM was regenerated.

This completes the **ancestry measurement** part of Section 1 item #2. It does not complete item #2: full check/review evidence for every PR, unique-diff analysis for stacked PRs, and independent canonical/duplicate decisions remain outstanding.


## 26. Complete open-PR ancestry comparison against current main

All **38 currently open PRs** were compared against the same current-main SHA `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`. "Ahead/behind" is measured against current main, not necessarily each PR's declared base. For stacked PRs, the cumulative ahead count includes inherited branch history and is not the unique work introduced by that PR.

| PR | Declared base | Relationship to main | Ahead | Behind | Merge base |
|---:|---|---|---:|---:|---|
| #601 | main | ahead | 8 | 0 | `c9b3a5cc` |
| #594 | main | ahead | 80 | 0 | `c9b3a5cc` |
| #593 | #586 branch | ahead | 202 | 0 | `c9b3a5cc` |
| #592 | main | ahead | 1 | 0 | `c9b3a5cc` |
| #591 | main | ahead | 1 | 0 | `c9b3a5cc` |
| #590 | main | ahead | 1 | 0 | `c9b3a5cc` |
| #589 | main | ahead | 1 | 0 | `c9b3a5cc` |
| #588 | main | ahead | 1 | 0 | `c9b3a5cc` |
| #587 | main | ahead | 1 | 0 | `c9b3a5cc` |
| #586 | #581 branch | ahead | 140 | 0 | `c9b3a5cc` |
| #585 | main | ahead | 32 | 0 | `c9b3a5cc` |
| #584 | main | ahead | 2 | 0 | `c9b3a5cc` |
| #583 | main | diverged | 3 | 1 | `dae046f7` |
| #582 | main | diverged | 1 | 1 | `dae046f7` |
| #581 | main | ahead | 67 | 0 | `c9b3a5cc` |
| #571 | main | diverged | 1 | 7 | `54023cd9` |
| #570 | main | diverged | 1 | 7 | `54023cd9` |
| #569 | main | diverged | 1 | 7 | `54023cd9` |
| #568 | main | diverged | 5 | 7 | `54023cd9` |
| #567 | main | diverged | 109 | 7 | `54023cd9` |
| #566 | main | diverged | 100 | 7 | `54023cd9` |
| #563 | main | diverged | 2 | 7 | `54023cd9` |
| #562 | main | diverged | 7 | 12 | `60a72d7c` |
| #550 | main | diverged | 28 | 24 | `33b745ba` |
| #528 | #497 branch | diverged | 81 | 38 | `f68ec555` |
| #522 | main | diverged | 13 | 2 | `ddc9559b` |
| #513 | #509 branch | diverged | 192 | 41 | `3cc84f92` |
| #510 | main | diverged | 187 | 41 | `3cc84f92` |
| #509 | #508 branch | diverged | 187 | 41 | `3cc84f92` |
| #508 | #505 branch | diverged | 106 | 41 | `3cc84f92` |
| #505 | #503 branch | diverged | 87 | 41 | `3cc84f92` |
| #503 | #499 branch | diverged | 77 | 41 | `3cc84f92` |
| #499 | #498 branch | diverged | 68 | 41 | `3cc84f92` |
| #498 | #496 branch | diverged | 55 | 41 | `3cc84f92` |
| #497 | main | diverged | 90 | 34 | `4df283b4` |
| #496 | main | diverged | 22 | 41 | `3cc84f92` |
| #494 | #493 branch | diverged | 69 | 41 | `3cc84f92` |
| #491 | main | diverged | 28 | 2 | `ddc9559b` |

### Ancestry findings

- 13 PRs are ahead-only relative to main; 25 are diverged. None is approved for merge by ancestry alone.
- The GIS/Digital Twin chain (#498/#499/#503/#505/#508/#509/#510/#513) shares old merge base `3cc84f92` and is 41 commits behind current main; cumulative ahead counts are large. It needs a deliberate rebase/rebuild plan, not blind sequential merges.
- #566/#567 are competing broad i18n branches from the same old base; #567 is 109 ahead/7 behind with 48 changed files, #566 is 100 ahead/7 behind with 44 changed files.
- #562/#563 are competing PITR implementations on the same collector/test path.
- #583/#582 and the stale baseline branches #569–#571 require reconciliation against current main.
- #593/#586 are stacked; their ahead counts include inherited ancestry.
- #601 is the current-main combined security candidate, only 8 commits ahead with 7 changed files; it combines the cross-spawn/SBOM correction and release-attestation/Sigstore truthfulness correction.

This completes ancestry measurement for the 38 PRs that are open at this snapshot. It does not close Section 1 item #2 or #12: check-run conclusions, independent review, patch-level dependency decisions and actual rebase/merge proof remain required.

## 27. Merged-main delta since the historical ledger SHA

A direct Git compare from historical ledger SHA `10108717133b834d10f8a3457dc5b0c701e6ad7c` to current main `c9b3a5cc21990997cfa89a1e8625bb0a1170d076` returns exactly four commits and 14 changed paths:

| Merged PR | Merge SHA | Main-branch effect |
|---:|---|---|
| #576 | `cc3623849e9a66963f57c1c8d2974ecd135add1a` | Signed tenant-context required for `withTenant` and fail-closed transaction boundary; A7 SECURITY DEFINER audit accuracy; introduced the 242-item closure ledger |
| #577 | `ddc9559b3271ed4ba3cbf0a4c3c40b9355d44d98` | Production migration workflow marks tenant HMAC key as Vercel sensitive, with regression test |
| #490 | `dae046f7369e6c19888f56987289e2c2649b73a2` | Keycloak multi-provider login with server-side PKCE/state flow, CSP restrictions, tests and deployment docs |
| #580 | `c9b3a5cc21990997cfa89a1e8625bb0a1170d076` | Encrypted PostgreSQL backup rejects empty/unreadable plaintext and zero-payload ciphertext; preserves existing artifacts on exclusive-create collision; regression tests |

All four PRs were confirmed merged by the GitHub PR API. The 14 changed paths are enumerated in the Git compare result and include:
- tenant context and security-definer audit scripts/tests,
- encrypted PostgreSQL backup and its tests,
- production HMAC workflow and regression test,
- Keycloak server/control-plane/docs/tests,
- original 242-item ledger JSON and Markdown.

This closes the **merged-commit delta discovery** subtask for the historical ledger SHA. It does not close every affected ledger item: the new behavior still needs to be mapped to exact acceptance evidence, and the four commits do not establish buyer-host or production acceptance.

### Ledger snapshot adjustment

The working ledger now reflects the complete 40-PR ancestry comparison and the four-commit main delta. Item #4 remains OPEN despite PR #580's backup hardening because #497/#528 are still broad/diverged and unreviewed for decomposition. Item #10 remains PARTIAL because PR #598 updates SBOM and license inventory but not the SBOM generation-result manifest or the full release/provenance/artifact set.

Latest working counts: CLOSED 3 / PARTIAL 26 / OPEN 146 / BLOCKED 67 (242 total).


## 26. Canonical remediation selection — PR #598

A concurrent duplicate remediation candidate (#599) was reviewed against PR #598. Both carried the same cross-spawn 7.1.0 override, lockfile entry, CycloneDX SBOM and third-party license inventory. PR #598 additionally changes `mobile/scripts/verify-mobile.js` to assert:
- exactly one locked cross-spawn entry and the root override is 7.1.0;
- the Expo and React Native parent dependency ranges remain unchanged;
- the installed `cross-spawn` package actually resolves to 7.1.0 after install.

**Canonical candidate selected: PR #598**, head `de546669842a84cdccd4ba27789895b64acc6c39`, Draft, base `main` at `c9b3a5cc...`. PR #599 was closed unmerged as duplicate; no code lost from the selected candidate.

### Exact-head verification now observed on #598

OpsCore CI verify job `142495253027` completed SUCCESS on the exact PR #598 head. Its logs explicitly show:
- backend and mobile `npm ci --ignore-scripts` completed;
- mobile source verification passed the new lockfile and installed-version assertions;
- `npm audit --omit=dev --audit-level=high` completed;
- custom gate verdict: `MOBILE_AUDIT_GATE {"verdict":"PASS","fullTree":{"accepted":0,"unaccepted":0},"productionTree":{"accepted":0,"unaccepted":0}}`.

This is the first exact-head evidence that the mobile audit blocker is cleared in CI on the candidate branch. It is not yet a complete PR acceptance: Vercel source SBOM verification, Android Preview, isolated PostgreSQL HTTP/RLS acceptance and independent review remain pending at the last poll. Item #7 remains PARTIAL, not CLOSED.


## 28. Independent SBOM / lockfile reconciliation for PR #598

A read-only comparison was run against the exact PR #598 head `de546669842a84cdccd4ba27789895b64acc6c39`:
- Backend + mobile lockfiles contain 489 unique package name/version pairs.
- CycloneDX contains 491 unique components: those 489 lockfile packages plus the two project roots `opscore-mobile@0.1.16` and `opscore-starter@0.11.62`.
- **Missing lockfile packages in SBOM: 0. Unexpected SBOM packages: 0.**
- CycloneDX has 245 dependency records and 880 dependency edges (not 245 edges).
- License inventory has 491 records, 15 distinct license expressions, and 2 unclassified/none records.
- The SBOM blob SHA equals the inventory's recorded `gitBlobSha`.
- The cross-spawn lockfile SRI, when decoded from base64, exactly matches the SHA-512 hex recorded in the CycloneDX component.

This is a successful static artifact reconciliation. It is not a substitute for exact-head CI, `npm ci`, both audit scopes, or Android build acceptance. PR #598 remains Draft.


## 28. Addendum — PR #600 and release-proof verification semantics

A new current-main security correction is now tracked as PR #600:
- Branch: `fix/release-attestation-hmac-vs-sigstore-20261201`
- Head: `901f744a92aca0641235ea46595b49fe2e7db3e2`
- Base: current `main` `c9b3a5cc...`
- Ancestry: 2 ahead / 0 behind.
- Files: `backend/src/release-proof.js` and `backend/test/release-proof.test.js` only.
- PR #600 is Draft; OpsCore and Vercel workflows were queued at the last poll.

The defect was verified directly on current main: `readReleaseArchiveAttestation` returns `signatureVerified: true` after validating an HMAC-SHA256 over commit/pipeline/archive metadata. That proves the HMAC attestation, but does not independently verify the detached Sigstore bundle. PR #600 changes the result to `attestationVerified: true`, `signatureVerified: false`, with explicit `NOT_VERIFIED` and `DETACHED_SIGSTORE_VERIFICATION_NOT_IMPLEMENTED` reason; invalid/missing evidence returns explicit false booleans. The tests are updated accordingly. This is a security-honesty correction, not implementation of Sigstore verification.

## 29. PR #553 SBOM/license branch disposition

PR #553 is Draft, has no submitted reviews, is 11 ahead / 24 behind current main, and its recorded `vercel-source-verify` / `vercel-contract-verify` checks failed (its isolated PostgreSQL and verify jobs passed; deployment/Neon probes were skipped).

Its changed files overlap PR #598 only on the third-party license inventory. Its added license-inventory generator and SBOM verifier logic are already present on current main in a more developed form; its Vercel workflow patch adds a second SBOM verification step after a current SBOM verification step already exists. The branch's inventory snapshot is based on an older SBOM and older lockfiles. PR #598 instead regenerates both SBOM and license inventory against the current mobile lockfile change.

**Disposition:** #553 is stale/redundant for the current SBOM refresh. Do not merge it as a whole or add its duplicate workflow step. Its useful intent is covered by the regenerated SBOM/inventory on #598; retain #553 open until the owner decides to close it or its unique changes are explicitly reconciled.

## 30. PR #598 latest CI status

On exact head `de546669842a84cdccd4ba27789895b64acc6c39`:
- OpsCore `verify`: **SUCCESS**.
- Mobile `npm ci --ignore-scripts`: 479 packages added, 480 audited, 0 vulnerabilities.
- Mobile regression guard: override is `7.1.0`, only one lock entry exists, original parent ranges remain unchanged, and installed package resolves to `7.1.0`.
- Mobile custom audit gate: **PASS**, fullTree accepted=0/unaccepted=0; productionTree accepted=0/unaccepted=0.
- Isolated PostgreSQL 18 HTTP/RLS acceptance: still **IN_PROGRESS**.
- Android Preview build: still **IN_PROGRESS**.
- Vercel source-verify: **QUEUED** after SBOM/inventory regeneration.
- Self-hosted compose acceptance: **SKIPPED**, not passed.

This is a meaningful branch-level security remediation, but PR #598 remains Draft/unmerged and the overall acceptance workflow is not yet green. Current main still contains `cross-spawn@7.0.6`.

## 26. Code-level overlap review — PITR, i18n, accessibility and buyer delivery

### #562 vs #563 — competing Production PITR collectors

Both PRs change only:
- `backend/scripts/collect-production-recovery-point.js`
- `backend/test/production-recovery-point-collector.test.js`

Both implement sequential reference/recovery branches and one free-slot capacity. Both have 9 successful check-runs and 5 skipped check-runs on their selected heads. Neither PR ran an authorized Production PITR probe; their descriptions explicitly say no runtime Production probe was executed.

**Material differences found by reading the implementation:**
- #563 times the second/recovery clone's materialization from before its creation until it reaches ready. That is a meaningful restore-materialization duration. #562 sets `restoreDurationMs` to the sum of both reference and recovery materialization durations, which includes the comparison clone and is not a clean measurement of the recovery clone's restore duration.
- #562 validates each clone's table count, physical table count, exact RLS exception list, minimum forced-RLS policy count and full data-manifest completeness before proceeding. It also compares per-table `rowSecurityEnabled` and `forceRowSecurity` values in addition to row counts and hashes.
- #563 does not perform all those per-clone baseline checks before moving to the next clone; it performs aggregate validation after both snapshots. It compares table content and catalog policies and counts, but its per-table row comparison omits the two explicit RLS booleans.
- #563's `inspectAndCleanup` awaits `deleteTemporaryBranch`; that helper verifies the exact temporary branch is absent and throws if deletion cannot be verified. Because the created flag is only cleared after that awaited call returns, a failed deletion enters the outer cleanup path and the second branch is not created. This is fail-closed; the sequencing is not assumed merely from a test string.

**Disposition:** neither branch is safe to merge unchanged. The consolidation target should retain #563's single-slot timing and explicit peak-branch evidence, while restoring #562's per-clone pre-validation and per-table RLS flag comparison. Add behavior-driven tests for deletion failure preventing second-branch creation, exact cleanup target identity, both cleanup outcomes, and timing boundaries. Do not run a Production probe during this source-level consolidation without the dedicated explicit authorization workflow.

### #566 vs #567 — Contact Center i18n / locale qualification

The two branches share 30 changed paths and are both based on the stale `54023cd9...` baseline; #566 is 100 ahead / 7 behind main, #567 is 109 ahead / 7 behind.

**#566 is the safer language-catalogue candidate:**
- Exactly 101 locale files: English source plus 100 machine-assisted drafts; zero English-fallback locales.
- Corrects the broad `ber` collection code to `zgh` (Standard Moroccan Tamazight) and unqualified `zh` to `zh-Hans` (Simplified Chinese).
- Its tests explicitly reject `ber.json` and `zh.json`, require `zgh.json` and `zh-Hans.json`, and assert 100 draft translations, zero fallback locales and 0/101 production-qualified locales.
- Runtime loader has a localized per-locale machine-translation disclosure. Native-speaker review remains required before production qualification.
- Recorded checks: 12 success, 7 skipped.

**#567 is not a safe substitute for the language portion:**
- It uses `ber` and `zh` rather than the more specific codes above.
- It labels translations `official_machine_translation` and sets human review to optional/customer-requested. That is a commercial qualification claim, not merely a machine-translation disclosure.
- It contains additional release-hardening and buyer-document changes not present in #566, so it is not a pure duplicate.
- Recorded checks: 13 success, 3 skipped.

**Disposition:** retain #566 as the language-catalogue reference for a current-main rebase and revalidation. Decompose #567's unrelated release-hardening and commercial-document changes into separately reviewed changes; do not merge either old branch wholesale.

### #522 vs #568 — accessibility implementation overlap

The branches share four UI files. #522 is based closer to current main (13 ahead / 2 behind); #568 is 5 ahead / 7 behind.

- #522 adds a named `role=listbox` and a broad static-browser audit workflow across 15 pages and 3 viewport sizes, blocking serious and critical axe findings. It also removes misleading fixed ARIA labels from room cards and uses localized visually hidden text for the visible `⌘K` shortcut.
- #568 changes the palette container to a named `nav` and leaves the generated anchor rows as links, which is semantically more appropriate than treating interactive links as listbox options. It adds focused browser-audit tests and matches the visible shortcut label.
- Both remove the fixed room-card labels so accessible names can derive from visible room content. Their acceptance scopes differ; neither alone should be treated as the complete union.

**Disposition:** use #522 as the fresher integration base, but carry forward #568's navigation semantics and focused regression coverage. Re-run the combined browser/axe workflow on the rebased result. Do not merge both PRs unchanged.

### #528 and #497 — buyer-delivery dependency

#528 changes only `backend/test/apply-postgres-migrations-target.test.js` and its 29/29 test result is explicitly unit-level. It is based on #497, not main. The PR description says Docker/PostgreSQL 18 acceptance was not rerun because Docker was unavailable in that execution. #497 itself remains 90 ahead / 34 behind and contains broad branding, mobile origin, PostgreSQL backup, TLS and buyer-delivery changes.

**Disposition:** #528 is not an independent main-ready fix. Validate the assertion against the current main migration-runner source if the behavior is still needed; otherwise keep it attached to a decomposed #497 review. No cherry-pick or merge was performed.

### #553 vs #598 — SBOM and license inventory

Current main already contains `scripts/generate-third-party-license-inventory.js`, `scripts/verify-sbom.js`, and the Vercel workflow invocation. PR #553's versions of both scripts are older than current main, and its branch is 11 ahead / 24 behind with two failed check-runs. It is not the right branch to merge for the cross-spawn inventory update.

PR #598 changes the current-main SBOM and inventory to reference the locked `cross-spawn@7.1.0` component and leaves legal status as `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`. Latest-head CI on #598 is still queued/in progress; it is not yet accepted.

## 27. Canonical disposition register for the reviewed overlaps

| Family | Preferred path | Required before acceptance | Current decision |
|---|---|---|---|
| Mobile cross-spawn | #598 (same code head as closed #595) | Latest-head OpsCore CI, Vercel SBOM verify, Android Preview and independent review | Draft / pending |
| PITR #562/#563 | Consolidate #563 timing with #562 validation/RLS checks | Behavior tests + current-main rebase + authorized probe only when explicitly approved | No merge-ready canonical PR |
| i18n #566/#567 | #566 locale semantics; separately decompose #567-only release changes | Current-main rebase, official registry audit, all 101 notice/identifier checks, browser and native-language qualification boundaries | #566 reference candidate only |
| Accessibility #522/#568 | #522 integration base + #568 navigation semantics | Combined axe/browser workflow and focused regressions on current main | No merge-ready combined PR |
| Buyer delivery #497/#528 | Decompose #497; #528 is test-only child | Current-main source comparison, migration 063 proof, fresh PG18/Docker acceptance | Not merge-ready |
| SBOM #553/#598 | #598 for cross-spawn; retain current-main generator/verifier | Latest-head SBOM verification and exact license inventory reconciliation | #553 stale; #598 pending |

No source code was changed in these families during this WS-00 review. This is an evidence-based merge/deduplication disposition, not an implementation or production certification.


## 29. Exact-head dependency-gate verification — PR #598

PR #598's exact head `de546669842a84cdccd4ba27789895b64acc6c39` has now completed the OpsCore `verify` job successfully:
- Run: `46604949057`
- Job: `142495253027` (`verify`)
- Backend security dependency audit: passed.
- Mobile `npm ci --ignore-scripts`: 479 packages installed, 480 audited, zero vulnerabilities.
- Mobile source verification: passed, including assertions that package override, lockfile and installed copy all resolve to `cross-spawn@7.1.0`, and both original parent ranges remain `^7.0.6`.
- Mobile custom audit gate: `PASS`; full tree 0 accepted / 0 unaccepted; production tree 0 accepted / 0 unaccepted.
- The verify job's other backend, provenance, security and regression steps all passed.

**Important boundary:** this proves the candidate branch's dependency gate, not the current `main` branch. Main still resolves `cross-spawn@7.0.6` because no merge was performed. PR #598 remains Draft and needs independent review and the remaining acceptance jobs.

At the last poll:
- Android Preview run `46604949151`: in progress.
- Isolated PostgreSQL 18/RLS/HTTP acceptance in run `46604949057`: in progress.
- Vercel deploy/source checks: queued.
- Self-hosted Compose fresh-DB acceptance: skipped.

Therefore Section 1 item #7 remains PARTIAL until the change is authorized for main integration and verified on the resulting main tip. No bypass/allowlist exception was introduced.


## 27. Full open-PR ancestry matrix against current main

The live open-PR list was refreshed on 2026-12-01 after duplicate closures and contained **38 PRs**. All 40 head SHAs were compared to current `main` (`c9b3a5cc21990997cfa89a1e8625bb0a1170d076`). The figures below are cumulative branch ancestry relative to main, not counts of unique commits in the PR. For stacked PRs, inherited commits are expected and must not be treated as newly implemented work.

| PR | Base branch | Relationship to main | Ahead | Behind | Interpretation |
|---:|---|---|---:|---:|---|
| #491 | main | Diverged | 28 | 2 | Live PostgreSQL acceptance branch requires refresh/revalidation |
| #494 | stacked contact-center | Diverged | 69 | 41 | Large inherited branch; isolate CRM/supervisor changes |
| #496 | main | Diverged | 22 | 41 | Self-hosted/PWA/GIS branch is stale relative to main |
| #497 | main | Diverged | 90 | 34 | Broad buyer-delivery branch; do not merge wholesale |
| #498 | stacked on #496 | Diverged | 55 | 41 | Digital Twin branch inherits stale stack |
| #499 | stacked on #498 | Diverged | 68 | 41 | Browser/RTL acceptance stack |
| #503 | stacked on #499 | Diverged | 77 | 41 | PostGIS tenant schema stack |
| #505 | stacked on #503 | Diverged | 87 | 41 | Signed spatial query contract stack |
| #508 | stacked on #505 | Diverged | 106 | 41 | Dispatcher Map implementation stack |
| #509 | stacked on #508 | Diverged | 187 | 41 | Browser E2E branch |
| #510 | main | Diverged | 187 | 41 | Validation-only branch shares #509 head |
| #513 | stacked on #510 | Diverged | 192 | 41 | GIS/CRM migration sequence |
| #522 | main | Diverged | 13 | 2 | Accessibility branch requires current-main reconciliation |
| #528 | stacked on #497 | Diverged | 81 | 38 | Inherits broad buyer-delivery history; not a small isolated migration test |
| #550 | main | Diverged | 28 | 24 | Offline replay/auth branch is stale |
| #601 | main | Ahead | 8 | 0 | Combined cross-spawn remediation + HMAC/Sigstore semantics correction; latest-head CI pending |
| #566 | main | Diverged | 100 | 7 | Broad i18n/pricing branch; compare with #567 |
| #567 | main | Diverged | 109 | 7 | Official locale registry candidate; large diff, needs careful review |
| #568 | main | Diverged | 5 | 7 | Accessibility branch shares old baseline with #569–#571 |
| #569 | main | Diverged | 1 | 7 | Stale baseline documentation |
| #570 | main | Diverged | 1 | 7 | Stale infrastructure audit |
| #571 | main | Diverged | 1 | 7 | Stale Neon/compatibility documentation |

| #581 | main | Ahead | 67 | 0 | Encrypted paired recovery candidate |
| #582 | main | Diverged | 1 | 1 | Backup gap documentation based on older main |
| #583 | main | Diverged | 3 | 1 | Commercial evidence documentation based on older main |
| #584 | main | Ahead | 2 | 0 | Backup empty-artifact boundary documentation |
| #585 | main | Ahead | 32 | 0 | Standalone S3 upload path; overlaps #586 adapter |
| #586 | stacked on #581 | Ahead | 140 | 0 | Paired off-host backup/restore stack |
| #587 | main | Ahead | 1 | 0 | Dependabot cosign installer update |
| #588 | main | Ahead | 1 | 0 | Dependabot setup-java update |
| #589 | main | Ahead | 1 | 0 | Dependabot expo-network update |
| #590 | main | Ahead | 1 | 0 | Dependabot actions/checkout update |
| #591 | main | Ahead | 1 | 0 | Dependabot Expo update; does not fix cross-spawn 7.0.6 |
| #592 | main | Ahead | 1 | 0 | Dependabot expo-location update |
| #593 | stacked on #586 | Ahead | 202 | 0 | Scheduled backup/alerting stack; cumulative ancestry includes #581/#586 |
| #594 | main | Ahead | 38 | 0 | Documentation-only WS-00 refresh and working ledger |


**Important branch-family decisions from the matrix:**
- GIS stack #496/#498/#499/#503/#505/#508/#509/#513 is a single accumulated branch family rooted at merge base `3cc84f92...`, 41 commits behind current main. #510 points to the same head as #509 and is validation-only. Do not merge the chain wholesale; decompose and revalidate against current main.
- Dependabot PRs #587–#592 are one-commit-ahead candidates; their own checks and compatibility tests still need review before merging.
- Backup chain #581 → #586 → #593 is intentionally stacked. #585 is an alternative S3 adapter path and needs consolidation against #586 rather than parallel merge.
- #598 is the selected dependency fix candidate; #596 and #599 were closed unmerged after the stronger/current #598 candidate was independently compared.

The ancestry matrix is now complete for the 38 currently open PRs. The **check-run and review-state matrix is not complete**: only selected high-risk PRs have full check/review evidence recorded. Ancestry completeness does not make any PR merge-ready.

## 28. PR #598 latest-head verification progress

Latest checked PR #598 head: `de546669842a84cdccd4ba27789895b64acc6c39` (base remains current `main` `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`). The following are live run observations on that exact head:

| Run / job | Latest state | Evidence |
|---|---|---|
| OpsCore CI `46604949057` / verify job `142495253027` | <b>SUCCESS</b> | `npm ci`, mobile source/contracts, and custom mobile audit gate completed; full tree 0 unaccepted, production tree 0 unaccepted |
| Vercel source verify `46604949136` / job `142495254473` | IN PROGRESS | `Verify CycloneDX SBOM against current package manifests and lockfiles` completed SUCCESS; backend release regression and later provenance/security/route/mobile checks still pending |
| Android Preview `46604949151` / job `142495253127` | IN PROGRESS | Preview build/upload job has not yet reached a final conclusion |
| PostgreSQL 18 isolated acceptance `46604949057` / job `142495253446` | IN PROGRESS | No final conclusion yet |
| Deploy-bound PostgreSQL 18 acceptance `46604949136` / job `142495254879` | IN PROGRESS | No final conclusion yet |
| Self-hosted Compose fresh DB acceptance | SKIPPED | Not a pass |

The new mobile runtime checks passed on this head:
- `cross-spawn override and lockfile pin the patched 7.1.0 release`
- `cross-spawn original Expo and React Native parent ranges remain intact`
- `installed cross-spawn package is the patched 7.1.0 release`

This is materially stronger than the earlier intermediate-head result: the SBOM source-verification step now passes on the exact current PR head. Nevertheless, item #7 remains **PARTIAL**, because the entire Vercel job, Android Preview, PostgreSQL acceptance jobs and independent PR review are not yet complete.


## 30. PostgreSQL 18 acceptance completed on PR #598 exact head

A separate OpsCore CI run on the **same exact commit** `de546669842a84cdccd4ba27789895b64acc6c39` completed:
- Run: `46604871176`
- Job: `142494991127`
- Job conclusion: **SUCCESS**
- Caller-bound tenant route matrix: `PASS routes=346`
- Caller-bound logical restore evidence: `PASS tables=139`
- Disposable PostgreSQL 18/PostGIS migrations, signed tenant context, rejection of raw-GUC forgery, tenant composite-FK integrity, Digital Twin/PostGIS gates and real HTTP/Dispatcher Map browser acceptance all completed.

The same job explicitly emitted `PRODUCTION_TENANT_AND_NEON_PITR_CERTIFICATION=false`. Production Neon historical PITR and isolated Neon Preview probes were skipped, not passed. This is a disposable PostgreSQL 18/HTTP acceptance result, not production tenant or Neon PITR certification.

The latest duplicate CI run `46604949057` is still in progress on the same SHA. Android Preview `46604949151` and Vercel deploy/source verification `46604949136` are also still in progress. The self-hosted Compose fresh-DB job was skipped.

Section 1 item #7 remains PARTIAL because main still has `cross-spawn@7.0.6` and no merge was performed; PR #598 remains Draft pending Android/Vercel completion and independent review.


## 28. PR #598 security gate — additional exact-head evidence

On exact candidate head `de546669842a84cdccd4ba27789895b64acc6c39`:
- OpsCore CI verify job `142495253027` completed SUCCESS.
- Logs show `npm ci --ignore-scripts` for the backend and mobile dependency trees completed.
- `mobile/scripts/verify-mobile.js` passed the override/lockfile single-entry guard, unchanged parent-range guard, and installed package version guard.
- `npm audit --omit=dev --audit-level=high` completed.
- Custom dependency gate reported exactly: `MOBILE_AUDIT_GATE {"verdict":"PASS","fullTree":{"accepted":0,"unaccepted":0},"productionTree":{"accepted":0,"unaccepted":0}}`.
- Vercel source-verify job `142495254473` subsequently completed SUCCESS. Its logs also show the custom mobile gate PASS and uploaded audit evidence artifact `15465866297` (SHA-256 `5443c2eed365a55b0c87f55a1d2bf1a036055e793bf5d94375116d6e8eac73c4`).

Still outstanding at the last poll:
- Android Preview job `142495253127` was still building the APK; no artifact completion had yet been confirmed.
- PostgreSQL 18 HTTP/RLS/browser acceptance job `142495253446` was still running its evidence upload stage.
- A second deploy-bound PostgreSQL acceptance check was queued.
- CodeQL aggregate check remained `neutral`, not PASS; individual CodeQL language analyses were successful.
- `self-hosted-compose-fresh-db-acceptance` remained `SKIPPED`, not PASS.

Therefore the cross-spawn audit gate is now proven green in CI for both full and production dependency scopes, and SBOM source verification is green. Do not close item #7 until the remaining required acceptance checks and independent review complete.


## 31. Vercel source verification completed on PR #598 exact head

The Vercel `vercel-source-verify` job `142495254473` in run `46604949136` completed **SUCCESS** on exact head `de546669842a84cdccd4ba27789895b64acc6c39`. This includes the CycloneDX SBOM verification against current package manifests and lockfiles.

The Vercel deploy-bound PostgreSQL acceptance job remains in progress; this source-verification success is not a Vercel deployment or Production acceptance. Android Preview remains in progress. Keep PR #598 Draft.

## 29. GIS / Digital Twin branch stack — current-main reconciliation

The open stack is:
`#496 → #498 → #499 → #503 → #505 → #508 → #509`, with #510 exposing the #509 aggregate head directly against main for validation, and #513 stacked on #510 for migration 076 sequencing.

- #496: 17 files (PWA shell, Dispatcher Map, Android Preview workflow).
- #498: 19 files (Digital Twin UI/API, concurrency/PostGIS gate, migration 073).
- #499: 6 files (Digital Twin browser acceptance).
- #503: 3 files (PostGIS live RLS gate and migration 074).
- #505: 6 files (signed spatial viewport query, migration 075, server wiring and gate).
- #508: 6 files (Dispatcher Map GeoJSON/rendering and browser audit).
- #509: 9 files (Preview migration workflow, GIS browser/HTTP acceptance and cleanup safety).
- #510: 45-file aggregate validation-only PR; exact same head SHA as #509 (`d7b855cd...`), 22 success, 1 skipped, 1 cancelled check-runs; one COMMENTED review.
- #513: 3 files (migration 076, its PostgreSQL 18 acceptance script and workflow).

### Direct current-main file comparison

| File | Current main vs stacked PR | Finding |
|---|---|---|
| `073_digital_twin_snapshot_rls.sql` | PR #498 file is byte-identical to main | Already present on main |
| `074_tenant_scoped_postgis_spatial_features.sql` | PR #503 file is byte-identical to main | Already present on main |
| `075_signed_rls_spatial_viewport_query.sql` | PR #505 file differs from main | Stale SQL variant; do not transplant blindly |
| `076_contact_center_crm_customer_link.sql` | PR #513 file is byte-identical to main | Already present on main |
| `backend/scripts/postgres-contact-center-crm-acceptance.js` | PR #513 file is byte-identical to main | Already present on main |
| `.github/workflows/contact-center-crm-postgres-acceptance.yml` | PR #513 file is byte-identical to main | Already present on main |

**Important migration 075 discrepancy:** the PR #505 variant performs `RESET ROLE` and then `ALTER FUNCTION ... OWNER TO opscore_auth_definer`. Current main instead revokes/grants privileges while still running as the function owner, then resets role. The current-main comment explicitly explains that a post-reset owner change fails for non-superuser migrators with PostgreSQL permission error `42501`. The stale PR variant must not replace the current-main migration.

PR #513's entire three-file changed set is byte-identical to current main. It is redundant in source content even though the PR remains open and stacked on the GIS validation branch; no merge is needed to obtain its migration 076 changes.

### Acceptance / safety interpretation

- #509 and #510 have the exact same head, so their 22 successful check-runs are not independent proof of two separate implementations.
- #510's aggregate head is 187 ahead / 41 behind current main. The whole branch includes old stack content and the stale migration 075 variant; it is not a safe bulk merge candidate.
- #513 is 192 ahead / 41 behind and inherits #510. Its branch check-run count is 4 success / 2 skipped, but all three changed files already match main.
- The #510 COMMENTED review includes a CodeQL URL-host validation finding in the HTTP acceptance test. Its current source uses explicit `URL.hostname` checks for map providers; nevertheless the alert's current state and exact-head CodeQL result must be verified before accepting that test file.
- No Production GIS/PITR probe or deployment was executed as part of this source review.

**Disposition:** do not merge the GIS stack wholesale. Retain current-main migrations 073–076 as canonical. Any remaining GIS UI/API/browser acceptance work must be decomposed into small current-main-based PRs, with migration 075's current-main owner ordering preserved and full exact-head PostgreSQL 18/browser acceptance rerun.


## 32. Newly opened PR #600 — release attestation vs detached Sigstore

The open-PR inventory has grown to **41** after PR #600 was opened. It was separately compared to current main:
- PR #600 `fix/release-attestation-hmac-vs-sigstore-20261201`, head `901f744a...`, ahead 2 / behind 0, merge base current main `c9b3a5cc...`.
- It changes only `backend/src/release-proof.js` and `backend/test/release-proof.test.js`.
- Its patch is functionally identical to the older PR #579 patch, but #600 is based on current main while #579 is diverged (4 ahead / 1 behind, merge base `dae046f7...`). #600 is the cleaner canonical candidate; do not merge both.
- The change correctly distinguishes HMAC archive-attestation verification from detached Sigstore verification: HMAC success sets `attestationVerified=true`, but `signatureVerified=false` and explicitly reports `DETACHED_SIGSTORE_VERIFICATION_NOT_IMPLEMENTED`. Negative paths explicitly return false flags.
- PR #600's Vercel source-verify failed because the mobile full/production audit gate still finds `cross-spawn <- GHSA-ghv9-86vm-4v8m` on its unstacked main base. Its dedicated verify job was still in progress at the last poll. This is not evidence that the release-proof code itself failed its tests.
- No production detached Sigstore verification is implemented by this PR; it makes the result more conservative, not more complete.

This PR adds a further release-provenance branch family to Section 1 item #6. Keep item #6 PARTIAL pending its exact-head verify results and canonical/duplicate decision for #579/#600.


## 29. Duplicate branch closures and release-proof overlap

Two additional stale/duplicate PRs were closed unmerged after source comparison:
- **#553** closed: its SBOM verification workflow step, `verify-sbom.js`, and license inventory generator are already present on current `main` in a more robust form. Its generated inventory was stale; the current data refresh is part of #598.
- **#579** closed: it is the same two-file HMAC-vs-detached-Sigstore semantics correction as #600, but #579 is based on old `dae046f...` and is 4 ahead / 1 behind current main. #600 is the canonical current-main-based candidate (2 ahead / 0 behind).

### PR #600 release-proof review

PR #600 changes only `backend/src/release-proof.js` and `backend/test/release-proof.test.js`. It correctly separates the HMAC archive-attestation proof from detached Sigstore signature verification:
- Valid HMAC yields `attestationVerified=true`.
- It explicitly keeps `signatureVerified=false` and returns `DETACHED_SIGSTORE_VERIFICATION_NOT_IMPLEMENTED`.
- Missing evidence, invalid metadata/key, and wrong HMAC explicitly return both verification flags false.
- The targeted `release-proof.test.js` suite passed 18/18 on the PR #600 candidate.

However, PR #600's `vercel-source-verify` failed because its current-main mobile lock still resolves vulnerable `cross-spawn@7.0.6`; the custom audit gate reported one unaccepted finding in both full and production scopes. This is the same separate dependency blocker addressed by PR #598, not evidence that the HMAC/Sigstore logic itself failed. Keep #600 Draft and re-run exact-head checks after the dependency fix is integrated or deliberately stacked. No Production release was run.

The current open-PR count is 39 after closing #553 and #579; the ancestry matrix was adjusted to include #600 and exclude the two closed duplicates.


## 33. Consolidated exact-head CI run completed

OpsCore CI run `46604949057` on PR #598 head `de546669842a84cdccd4ba27789895b64acc6c39` is now **completed SUCCESS**. It includes the already verified `verify` job and the isolated PostgreSQL 18/PostGIS signed-tenant + HTTP acceptance job. The self-hosted Compose fresh-DB job was SKIPPED.

The Vercel run `46604949136` has completed successfully for:
- `vercel-source-verify` — SUCCESS
- deploy-bound PostgreSQL 18/RLS/HTTP acceptance — SUCCESS

Additional downstream Vercel contract/isolated acceptance jobs were queued at the last poll. Android Preview remains in progress. Neon Preview and Production Neon PITR probes are explicitly SKIPPED; no Production certification is established. PR #598 remains Draft.


## 34. Submitted-review inventory for all 41 open PRs

The GitHub submitted-review collection was checked for all 41 currently open PRs. Results:
- **38/41 have zero submitted reviews.**
- **0/41 have an APPROVED review.**
- PR #581 has one `COMMENTED` review from the repository owner, containing four resource-boundary/plaintext-temporary-file findings; it is not an approval.
- PR #510 has one `COMMENTED` GitHub Advanced Security bot review.
- PR #491 has two `COMMENTED` GitHub Advanced Security bot reviews.
- All other 38 PRs have no submitted review records.

This is a critical governance gap: passing CI and a clean merge-base do not replace independent human review. No PR in the current 41-open set should be treated as independently approved or merge-ready based on review state.

The check-run inventory is still not fully reconciled for every PR; this section closes the submitted-review enumeration only.


## 30. Combined security candidate — PR #601

A new combined Draft PR #601 is now open on current main:
- Head: `d78d4c010f9dcb23d4067c3a93f9d608204fd6df`
- Base: `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`
- Ahead/behind: 8 / 0.
- Changed files: seven — mobile package manifest/lock/runtime verification, CycloneDX SBOM, third-party license inventory, release-proof implementation and release-proof regression tests.

It carries the same mobile remediation proven in #598 and the HMAC-vs-detached-Sigstore correction from #600. This is a stronger integration candidate because both fixes are now tested together on one exact tree. #598 remains open as the verified mobile-only parent candidate until #601 completes its own gates; #600 has been closed unmerged after the correction was carried into #601.

At the last poll, every #601 check was queued, including verify, Vercel source-verify, isolated PostgreSQL acceptance, Android Preview and CodeQL analyses. No combined-head PASS has yet been observed. Keep #601 Draft.

The current live open-PR count is **38** after closing duplicate/superseded #553, #579 and #600. The ancestry matrix now includes #601 and excludes those closed PRs.


## 31. PR #598 mobile-only acceptance now complete

The mobile-only candidate PR #598 exact head `de546669842a84cdccd4ba27789895b64acc6c39` has now completed its principal CI and Android preview runs successfully:
- OpsCore CI run `46604949057`: SUCCESS.
- Vercel deploy/source verification run `46604949136`: SUCCESS.
- Android Preview run `46604949151`: SUCCESS.
- Exact-head checks include `verify`, `vercel-source-verify`, `vercel-contract-verify`, `isolated-postgres-rls-and-http-acceptance`, `deploy-bound-postgres-18-acceptance / isolated-postgres-rls-and-http-acceptance`, and the isolated Digital Twin PostgreSQL HTTP/RLS acceptance — all SUCCESS.
- Mobile Android artifact: `opscore-mobile-android-preview`, artifact ID `15465209614`, size 60,936,855 bytes, SHA-256 `23d0f5c4b93bb51340f2f62015b654a73f23a55bd9a89fb6075cc9d637ce687b`, not expired.

Non-passing / non-applicable checks remain distinct:
- `self-hosted-compose-fresh-db-acceptance` was SKIPPED.
- Production Neon PITR probes and isolated Neon Preview probes were SKIPPED; no production PITR claim.
- Aggregate CodeQL was NEUTRAL, although individual JS/TS, Actions and Python analyses succeeded.

This establishes that the mobile dependency override/lockfile, both audit scopes, custom gate, SBOM/license verification, Vercel source contracts, isolated PostgreSQL HTTP/RLS acceptance and Android Preview pass on the mobile-only PR #598 head. It does not put the fix on main.

PR #601 is the combined candidate adding the release-proof HMAC-vs-Sigstore correction on top of the #598 tree. Its exact-head CI is still pending; the successful #598 results are parent evidence only and do not replace #601's combined-head tests.


## 35. Consolidated security candidate — PR #601 supersedes prior branches

The open remediation candidate is now **PR #601** (`fix/security-mobile-and-release-attestation-20261201`, head `d78d4c010f9dcb23d4067c3a93f9d608204fd6df`, base current main). It combines:
- the exact five mobile/SBOM/license files from PR #598, byte-for-byte identical by blob SHA;
- the exact two release-proof implementation/test files from PR #600, byte-for-byte identical by blob SHA.

Therefore #601 is the exact union of the two previously reviewed change sets, not a fresh reimplementation. PRs #598 and #600 were closed as superseded; older diverged PR #579 (same release-proof patch as #600) was also closed as superseded. No merge occurred.

PR #601's first exact-head CI runs were queued at the last poll: 8 pending check-runs and one self-hosted Compose check skipped. It has no submitted review yet. Prior #598 exact-head evidence is useful for the unchanged mobile files (verify/audit, disposable PostgreSQL 18 HTTP/RLS, Vercel source verify passed), but must not be substituted for CI on #601's combined SHA. Keep #601 Draft until its own CI and independent review pass.

The live open-PR count is now **38**. Review inventory: 35 have zero submitted reviews; #581 has one COMMENTED owner review; #510 has one COMMENTED security-bot review; #491 has two COMMENTED security-bot reviews. Zero of 38 have an APPROVED review.


## 32. Full check-run and review inventory — current 38 open PRs

The following counts were read from the exact current head SHA of each PR at the time of this poll. Statuses are grouped by GitHub check conclusion/state; **SKIPPED is not PASS**, and queued/in-progress checks are not complete.

| PR | Checks | Success | Failure | Skipped | Neutral | Cancelled | Queued / running | Reviews |
|---:|---:|---:|---:|---:|---:|---:|---:|---|
| #601 | 9 | 0 | 0 | 1 | 0 | 0 | 8 queued | None |
| #594 | 6 | 0 | 0 | 1 | 0 | 0 | 5 queued | None |
| #593 | 12 | 10 | 0 | 2 | 0 | 0 | 0 | None |
| #592 | 14 | 5 | 2 | 6 | 1 | 0 | 0 | None |
| #591 | 14 | 5 | 2 | 6 | 1 | 0 | 0 | None |
| #590 | 15 | 8 | 0 | 6 | 1 | 0 | 0 | None |
| #589 | 14 | 5 | 2 | 6 | 1 | 0 | 0 | None |
| #588 | 14 | 7 | 0 | 6 | 1 | 0 | 0 | None |
| #587 | 13 | 3 | 3 | 6 | 1 | 0 | 0 | None |
| #586 | 11 | 9 | 0 | 2 | 0 | 0 | 0 | None |
| #585 | 17 | 11 | 0 | 6 | 0 | 0 | 0 | None |
| #584 | 16 | 10 | 0 | 6 | 0 | 0 | 0 | None |
| #583 | 16 | 10 | 0 | 6 | 0 | 0 | 0 | None |
| #582 | 16 | 10 | 0 | 6 | 0 | 0 | 0 | None |
| #581 | 18 | 13 | 0 | 5 | 0 | 0 | 0 | 1 COMMENTED |
| #571 | 14 | 9 | 0 | 5 | 0 | 0 | 0 | None |
| #570 | 14 | 9 | 0 | 5 | 0 | 0 | 0 | None |
| #569 | 14 | 9 | 0 | 5 | 0 | 0 | 0 | None |
| #568 | 16 | 11 | 0 | 5 | 0 | 0 | 0 | None |
| #567 | 16 | 13 | 0 | 3 | 0 | 0 | 0 | None |
| #566 | 19 | 12 | 0 | 7 | 0 | 0 | 0 | None |
| #563 | 14 | 9 | 0 | 5 | 0 | 0 | 0 | None |
| #562 | 14 | 9 | 0 | 5 | 0 | 0 | 0 | None |
| #550 | 15 | 10 | 0 | 5 | 0 | 0 | 0 | None |
| #528 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | None |
| #522 | 19 | 13 | 0 | 6 | 0 | 0 | 0 | None |
| #513 | 6 | 4 | 0 | 2 | 0 | 0 | 0 | None |
| #510 | 24 | 22 | 0 | 1 | 0 | 1 | 0 | 1 COMMENTED |
| #509 | 24 | 22 | 0 | 1 | 0 | 1 | 0 | None |
| #508 | 4 | 3 | 0 | 1 | 0 | 0 | 0 | None |
| #505 | 4 | 2 | 0 | 2 | 0 | 0 | 0 | None |
| #503 | 4 | 2 | 0 | 2 | 0 | 0 | 0 | None |
| #499 | 5 | 4 | 0 | 1 | 0 | 0 | 0 | None |
| #498 | 4 | 2 | 0 | 2 | 0 | 0 | 0 | None |
| #497 | 18 | 12 | 0 | 6 | 0 | 0 | 0 | None |
| #496 | 14 | 11 | 0 | 3 | 0 | 0 | 0 | None |
| #494 | 2 | 2 | 0 | 0 | 0 | 0 | 0 | None |
| #491 | 20 | 9 | 2 | 9 | 0 | 0 | 0 | 2 COMMENTED |

**Review summary:** no APPROVED or CHANGES_REQUESTED reviews were returned for these 38 open PRs. Only COMMENTED reviews exist on #581, #510 and #491. This is not independent approval. PR #528 has zero check-runs, and PR #601/#594 are still queued. Dependabot failures on #587/#589/#591/#592 require individual failure-log review before any merge decision.

## 33. PR #598 disposition after combined PR #601 creation

PR #598 (mobile-only) was closed unmerged after its verified implementation and evidence were carried into combined PR #601. Its exact-head success evidence remains valid as parent evidence:
- OpsCore CI, Vercel source/deploy, Vercel contract and isolated PostgreSQL HTTP/RLS acceptance succeeded.
- Android Preview succeeded with artifact `15465209614` (60,936,855 bytes; SHA-256 `23d0f5c4b93bb51340f2f62015b654a73f23a55bd9a89fb6075cc9d637ce687b`).
- Mobile full/production audit gate reported zero unaccepted findings and SBOM/license verification passed.

PR #601 is now the only open combined candidate. It has seven changed files and is based directly on current main. Its own exact-head checks remain queued at this poll; do not carry forward the parent's PASS labels as if they were #601 results.


## 36. Updated Android and Vercel parent-scope evidence for PR #601

The mobile/SBOM parent head `de546669842a84cdccd4ba27789895b64acc6c39` has now completed all previously pending relevant checks:
- OpsCore CI run `46604949057`: SUCCESS.
- Vercel run `46604949136`: SUCCESS, including source verification, deploy-bound PostgreSQL acceptance and `vercel-contract-verify`.
- Android Preview run `46604949151`: SUCCESS; artifact ID `15465209614`, name `opscore-mobile-android-preview`, size 60,936,855 bytes, SHA-256 `23d0f5c4b93bb51340f2f62015b654a73f23a55bd9a89fb6075cc9d637ce687b`, expiry 2026-12-15.

The five mobile/SBOM/license file blobs are byte-identical in PR #601, so this evidence validates that unchanged sub-scope on the parent commit. It does **not** certify PR #601's combined head `d78d4c0...`; its own OpsCore/Vercel/Android workflows were still queued at the last poll. Production Neon/PITR probes and self-hosted Compose acceptance were skipped on the parent runs.


## 34. Failure-log triage for remaining PR blockers

The following failures were inspected at the recorded exact heads:

- **#587 (cosign-installer 4.1.4):** `verify` fails `release-artifact-attestation.test.js` because the contract test still expects the old pinned action SHA `756fe2d...`; the PR updates to `881c63b...`. Its Vercel source verification hits the same test failure. The PR needs the test expectation updated to the verified new immutable SHA, then the mobile audit gate must be re-run because main still has the cross-spawn advisory.
- **#589 (expo-network 58.0.6):** Vercel source verification fails because SBOM direct dependency remains `expo-network@58.0.5` and the deterministic serial no longer matches the changed lockfile.
- **#591 (Expo 58.1.0):** Vercel source verification fails because SBOM direct dependency remains `expo@58.0.26` and the deterministic serial no longer matches the changed lockfile.
- **#592 (expo-location 58.0.23):** Vercel source verification fails because SBOM direct dependency remains `expo-location@58.0.22` and the deterministic serial no longer matches the changed lockfile.
- **#491 (live PostgreSQL acceptance):** `verify` timed out in `postgres-commercial-acceptance-http.test.js` (0 tests, timeout); CodeQL also failed. Its old check set is not current-main acceptance evidence.
- **#528:** no check-runs are associated with its current head; do not treat the absence of failures as success.
- **#510:** one check was cancelled, 22 succeeded and one skipped; it has a COMMENTED review with no body, not an approval.
- **#581:** one COMMENTED review exists on an earlier head `472cedc...`; it explicitly raised backup resource-boundary and plaintext temporary-file lifecycle concerns. Later code addressed size limits and stale workspace cleanup, but SIGKILL/power-loss plaintext scratch risk remains documented in Section 15.

**Operational conclusion:** do not bulk-merge Dependabot PRs. Any PR changing a lockfile must regenerate and verify the SBOM/license inventory from that exact lockfile; action SHA changes must update pinned-action contract tests; all skipped/cancelled/timeouts remain non-PASS.


## 37. PR #497 backup overlap — file-level reconciliation

A direct comparison of PR #497 head `a894e87e...` with current main confirms its encrypted PostgreSQL backup files are **older than the implementation now on main**:
- `backend/scripts/backup-postgres-encrypted.js`: main 10,277 chars / blob `646ff993...`; #497 8,182 chars / blob `c044d933...`.
- `backend/test/backup_postgres_encrypted.test.js`: main 6,875 chars / blob `7c5ea705...`; #497 3,387 chars / blob `fc200ad2...`.
- Current-main script/tests contain additional empty/unreadable input and ciphertext rejection, restore behavior and exclusive artifact-collision safeguards absent from the older #497 versions. The #497 test file is less than half the current-main length.
- **Do not merge or cherry-pick #497's backup script/test files over current main.** Its older backup implementation is superseded by main's later hardening and the #581/#586 paired-bundle line.

PR #497 does contain potentially unique functionality not present on main:
- `backend/src/branding-config.js` and `backend/branding.config.json` with strict tenant-branding input validation;
- public branding endpoint wiring in its server diff;
- manual HTTPS mobile server-origin enrollment / deep-link prefill in `mobile/src/server-config.js`.

These unique branding/mobile features need isolated extraction and current-main reimplementation/rebase; they do not justify merging the 100+ file buyer-delivery branch. The broad PR also changes server.js, mobile API, Docker/self-hosted files, migrations 073–076, GIS and Digital Twin assets, and numerous workflows. #528 remains stacked on #497 and must be reconciled independently after the parent decomposition.

**Disposition:** Section 1 item #4 remains OPEN. Backup code overlap is resolved as "do not merge stale backup files"; branding/mobile unique features remain candidates for a separate narrow PR.


## 35. i18n branch-family decision — #566 vs #567

A source-level comparison was completed for the competing i18n branches.

### Canonical locale candidate: PR #566

PR #566 is the safer candidate for the Contact Center locale catalogue because:
- It contains 101 unique locale codes and 101 matching manifest entries: one English source + 100 machine-assisted drafts + zero English-fallback locales.
- It uses the specific locale identifiers `zgh` (Standard Moroccan Tamazight) and `zh-Hans` (Simplified Chinese), not the broader `ber` collection code or unqualified `zh`.
- Its manifest and completion register explicitly state `machine_assisted_draft`, `not_native_reviewed`, and 0/101 production-qualified; its UI notice states the translations have not been reviewed by a native speaker.
- It adds a qualification matrix that marks text quality, ASR, TTS and native-speaker review as false/not-run rather than claiming provider or linguistic certification.
- Exact-head CI run `46296838650` ran `npm run contact-center:i18n`, `npm run contact-center:i18n:forensic`, and `npm run contact-center:i18n:deep`. The four forensic rounds passed 4/4; the deep audit emitted `PASS honesty: 0 production-qualified, 100 machine drafts, 0 declared fallbacks`.
- Forensic artifact `opscore-contact-center-i18n-forensic`, artifact ID `15324213743`, SHA-256 `f0263b39f90fe960cc39ea92dc539c5fc7543d833b0fbe494f7c85dc9938be0c`, not expired.

### PR #567 — do not accept as the locale canonical branch

PR #567 also has 101 locale rows and passes its recorded checks, but the inspected source contains a registry-identifier contradiction:
- Its catalogue and manifest contain `ber` and `zh`, while the #566 forensic/deep audit explicitly enforces `zgh` and `zh-Hans` for those targets.
- Its `audit-languages-forensic.js` does not include those specific ISO/BCP-47 assertions, and its changed CI workflow does not invoke the deep audit script.
- It changes provenance to `machine_translated` / `official_machine_translation` and makes human review `optional_customer_requested`, whereas #566 truthfully records no native review and zero production-qualified locales.

**Disposition:** Use #566 as the canonical locale implementation candidate after current-main rebase/decomposition and independent review. Do not merge #566 wholesale yet: it is 100 ahead / 7 behind main and must be reconciled with current main. Keep #567 open only to isolate its unique release-hardening/workflow changes; do not merge its locale catalogue as-is. The #567 release-proof changes overlap with the separate combined security candidate #601 and must be deduplicated there.

This decision is based on source and exact-head CI evidence, not on a claim that any of the 100 machine drafts are linguistically approved or production-qualified.


## 36. PITR competing implementation review — #562 vs #563

Both branches change only:
- `backend/scripts/collect-production-recovery-point.js`
- `backend/test/production-recovery-point-collector.test.js`

Both implement the single-slot sequential model: create a reference clone, hash it, delete it, then create/hash/delete a recovery clone. Both check branch capacity using `existing branches + 1`, preserve pre-existing branches, compare full public physical-table content and RLS catalogs, and have no submitted reviews. Both have 9 successful checks and 5 skipped checks; neither has executed an authorized Production PITR probe.

### Distinct strengths

- **#562** has a dedicated `inspectBranch` helper. It validates each clone before deleting it: database/role identity, catalog count >=136, physical table count >=130, exact RLS exception list (`spatial_ref_sys`), policy-table count >=135, complete full-data manifest and positive row count. It then compares the two snapshots. Its timing sums the two branch materialization intervals but excludes inventory hashing and cleanup.
- **#563** has a dedicated `inspectAndCleanup` helper and more explicit cleanup result records for each branch, including branch IDs/names. It records `temporaryBranchesPeak: 1` and a lifecycle marker proving the first clone was deleted before the second was created. Its `restoreDurationMs` starts with the recovery clone and excludes the reference clone's inventory/cleanup phase, which is closer to measuring the actual recovery clone's elapsed time. It also has a direct test for this timing boundary.

### Required consolidation before acceptance

Neither branch should be merged wholesale yet. The canonical implementation should combine:
1. #562's per-clone identity/catalog/RLS/full-manifest preconditions before releasing each slot;
2. #563's explicit `temporaryBranchesPeak=1`, branch lifecycle, per-branch cleanup evidence and recovery-only timing boundary;
3. tests for delete returning FAIL (not only throwing), ensuring the evidence records a surviving temporary branch and never claims cleanup PASS;
4. a final timing contract that distinguishes clone materialization RTO from full verification/probe duration.

**Disposition:** no canonical winner yet; #563 is the better base for lifecycle/timing instrumentation, while #562 contributes stronger pre-delete validation. Keep both Draft and consolidate only after current-main rebase and exact-head tests. No Production PITR run, branch creation, or Production mutation was performed in this review.


## 37. Accessibility branch-family review — #522 vs #568

The branches share four modified runtime files:
- `backend/web/contact-center.html`
- `backend/web/control-rooms.html`
- `backend/web/fabric-core.js`
- `backend/web/verify/database.html`

Distinct contributions:
- **#522** adds `.github/workflows/ui-accessibility-acceptance.yml`, a Playwright + axe browser workflow, responsive viewport overflow checks, RTL desktop validation and screenshot/report artifact upload. Its axe scan covers WCAG 2.0 A/AA, WCAG 2.1 A/AA and WCAG 2.2 AA, blocking critical/serious findings.
- **#568** adds `ui-browser-audit.js` and policy tests. It adds an explicit keyboard-first-focus/skip-link check, blocking axe impact policy, accessible-name assertions for control-room buttons and command palette, and a WCAG AA contrast-ratio test for the database security link.

Both have successful recorded checks (13/19 on #522 and 11/16 on #568; remaining checks are skipped) and no submitted reviews. #522 is 13 ahead / 2 behind current main; #568 is 5 ahead / 7 behind. Their shared HTML/CSS/JS diffs are not identical.

**Disposition:** consolidate rather than choose one wholesale. Use #522 as the nearer-current-main workflow base, preserve #568's explicit keyboard/accessible-name/contrast policy tests and browser assertions, and wire one canonical browser audit script into the workflow so the tested script is the script actually executed. Reconcile shared UI-file edits manually, then rerun exact-head browser/axe acceptance. Do not treat current passing check counts as proof that both browser audit scripts ran.


## 38. Additional code-level branch review — #497, #528 and #567

### PR #497 — buyer-delivery branch is not safe to merge or execute

The branch's backup implementation is older than the current-main encrypted backup path and has these concrete limitations:
- `pg_dump` writes an unencrypted `database.dump` into a temporary work directory before encryption.
- The script also decrypts the ciphertext into `verified.dump` in that same temporary directory to run `pg_restore --list`.
- Cleanup is in a JavaScript `finally` block only. There are no SIGTERM/SIGINT handlers or crash-recovery sweeps for that workspace, so abrupt process termination or host loss can leave plaintext dump files behind.
- No streaming/file-size cap is enforced on the pg_dump output or the decrypted verification dump.
- Validation is `pg_restore --list`, explicitly not a full restore; the dump is invoked with `--no-owner --no-acl`, so this path does not establish owner/ACL restoration.
- Its `.github/workflows/apply-preview-migrations.yml` silently defaults a workflow_dispatch with no branch input to Neon branch ID `br-muddy-pine-bbrexgxx`. The workflow also hardcodes the Neon project and host. Although it rejects the known primary branch ID, the hidden default is not an acceptable substitute for an explicit, verified target.

These findings reinforce the existing file-level decision: do not merge or cherry-pick #497's backup script/test over current main. Any retained branding or mobile enrollment feature must be extracted into a narrow current-main PR. Do not execute the preview migration workflow with its implicit branch default.

### PR #528 — test-only patch, not a migration fix

The complete PR patch changes one assertion in `backend/test/apply-postgres-migrations-target.test.js`; it does not change the migration implementation. It is stacked on #497, has zero check-runs on its current head and has no submitted review. It cannot certify Migration 063 or resolve the broad parent branch. Keep it unmerged until the test is applied to a narrow, current-main migration fix and the real PostgreSQL 18 migration/HTTP acceptance runs.

### PR #567 vs #566 — translation provenance and commercial terms

The direct source review confirms #567 sets every non-English catalogue row to `official_machine_translation`, while the same module reports `qualifiedForProduction: 0`, `humanReviewCompleted: false`, and `nativeReviewStatus: optional_customer_requested`. Its summary says the 101 locales are “officially adopted” and native review is optional. That is not an acceptable representation of linguistic qualification.

#567 also uses the broad `ber` and `zh` identifiers where #566 uses the more specific `zgh` and `zh-Hans` identifiers and tests those exact codes. #566 explicitly retains one English source plus 100 machine-assisted drafts, zero production-qualified locales and mandatory native-speaker review before production claims. **#566 is the safer starting candidate**, but it still needs current-main rebase, language-registry validation, runtime loader/manifest reconciliation and native review; it is not merge-ready.

Both #566 and #567 also modify commercial pricing/legacy-price language. Those are rights-holder/commercial policy changes, not incidental localization refactors; keep them isolated and do not accept either pricing change without explicit owner approval.

## 39. Exact-head release-inventory preview added to PR #601

To regenerate the release inventory without changing main or invoking the secure main/tag release workflow, PR #601 now includes `.github/workflows/opscore-release-inventory-preview.yml` (8 changed files total, 11 commits at the recorded head `e9af2f452f10a6052a19835401b62327661ad531`).

The workflow is deliberately non-production:
- Trigger: `pull_request` to `main`, path-filtered; it is not `pull_request_target`.
- Permissions: `contents: read` only; checkout uses the exact PR head and `persist-credentials: false`.
- No secrets, AWS, Neon, Vercel, deployment, signing key, OIDC token or release publishing.
- Runs lockfile installs, backend runtime audit, full/production mobile audit, root audit, backend release regression suite, SBOM generation, third-party license inventory generation/verification, API inventory and OpenAPI synchronization.
- Calls the existing `scripts/package-release.js` to create an unsigned preview ZIP and validates the archive's integrated manifest/checksum counts and exact source commit.
- It fails closed unless the generated statement says `commercialClosure=NOT_ATTESTED`, `distributionAuthorized=false`, and `productionCertification=false`.
- Uploads the preview ZIP and exact-head inventory evidence for 7 days only; it does not commit generated artifacts back to the branch.

### Exact-head status at this poll

On `e9af2f452f10a6052a19835401b62327661ad531`:
- PR #601 remains Draft; no merge.
- Check-runs: 8 total; 7 queued, 1 skipped; 0 success, 0 failure at this poll.
- Release inventory preview run: `46608611510`, queued.
- OpsCore CI run: `46608611416`, queued.
- Android Preview run: `46608611430`, queued.
- Vercel run: `46608611456`, pending.
- Self-hosted Compose fresh-DB acceptance is skipped, not passed.

The preceding parent head `d78d4c0...` had passed its own mobile, Android, release-proof and PostgreSQL checks, but those results do not replace the current head's checks after adding the preview workflow and backend runtime audit step.

### Current release inventory state — do not confuse templates with a current package

The current-main source artifacts inspected during this pass show:
- `backend/SALES_PACKAGE_MANIFEST.json`: generated 2026-11-30, 717 files.
- Root `INTEGRATED_PACKAGE_MANIFEST.json`: generated 2026-11-09, 667 files; stale relative to current main.
- `docs/release/COMMERCIAL_RELEASE_STATEMENT.json`: source template only; `commercialClosure=NOT_ATTESTED`, `distributionAuthorized=false`, `productionCertification=false`.
- Committed `mobile/mobile-dependency-audit.json` on main reports 26 high findings and is stale against the newer exact-lockfile audit performed on the #598 parent. The mobile audit gate regenerates full and production reports during CI; the new preview workflow repeats this on the exact combined head.
- Root dependency audit on main reports zero findings.
- The current SBOM/license baseline is 491 components, 15 distinct license expressions and 2 unclassified components, with `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`. The #598 parent regenerated the CycloneDX SBOM and third-party license inventory for `cross-spawn@7.1.0`; the new preview job regenerates and verifies them again on the combined head.
- Latest commercial tag/release .20 remains 111 commits behind current main. No current-main buyer package, signed release or buyer acceptance is established.

The new preview workflow is the safe path to generate the exact-head dependency, SBOM, license, API/OpenAPI, backend sales-package and integrated package manifests without writing main. Until its artifact is produced and inspected, release inventory regeneration remains **IN PROGRESS**, not closed.

## 40. Independent review gate and current disposition

The repository `.github/CODEOWNERS` assigns all paths to `@mosamiryamany-hub`; deployment-critical paths are also assigned to the same owner. PR #601 is authored by that owner. The current 38-open-PR review inventory contains **zero APPROVED reviews**. I performed a separate file-by-file technical review of the candidate and its competing branches, but that is not an independent GitHub approval and must not be represented as one.

A second authorized collaborator/reviewer is required to satisfy the independent-review gate. Do not self-approve, mark #601 Ready, merge it, or close Section 1 on the strength of this assistant review alone.

**Safety state:** main remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`; no Production, Neon, AWS or Vercel mutation was performed. Section 1 remains open until exact-head CI and the unsigned inventory preview pass, the preview artifact is inspected, and an independent reviewer accepts the combined candidate.


## 39. Combined security candidate #601 — latest head and SBOM provenance correction

PR #601 has advanced to head `6ad435c0d6d659fb7a521a7d716de2dfa5ab7831`, ten changed files, still Draft. It now combines:
- `cross-spawn@7.1.0` mobile override/lock/runtime guard;
- regenerated CycloneDX SBOM and third-party license inventory;
- HMAC archive-attestation vs detached Sigstore verification separation;
- PR release-inventory preview workflow for dependency audit, SBOM/license verification, API/OpenAPI inventory, mobile preflight and unsigned release preview.

### Independent review finding and correction

Reviewing the new preview workflow found a provenance issue in the existing inventory generator/verifier: when a PR workflow regenerated SBOM in the working tree, the inventory's `gitBlobSha` could still point to the older committed SBOM blob, and verification compared against `HEAD:path` rather than the generated working-tree blob. That could incorrectly label a regenerated inventory as bound to the stale committed blob.

The PR #601 branch now changes:
- `generate-third-party-license-inventory.js`: `source.commit` records the exact current checkout SHA; `source.gitBlobSha` hashes the actual generated working-tree SBOM using `git hash-object`.
- `verify-sbom.js`: verifies the working-tree SBOM blob and validates the source commit SHA format. It deliberately does not require the source commit to be present in a shallow checkout.

This is a source-level correction only. The new preview workflow and modified verifier must pass on exact head `6ad435c...` before the provenance fix is accepted. At the last poll, the new-head workflows were queued/pending; no current-head PASS is claimed. Earlier head `d78d4c0...` passed OpsCore CI, Android Preview and Vercel deploy, but those results do not certify the later 10-file head.

The parent mobile-only #598 (closed unmerged after consolidation) had passed both mobile audit scopes, SBOM/license verification, Vercel source/deploy/contract, isolated PostgreSQL HTTP/RLS and Android Preview artifact `15465209614`. Parent evidence is not a substitute for #601 exact-head checks.


## 41. Current PR inventory correction and exact-head poll

The live GitHub inventory has moved since the earlier 38-PR snapshot:
- **37 PRs are currently open**.
- #594 is closed and superseded by documentation PR #604.
- #528 is now closed unmerged; its only patch was the single test assertion change described above. It did not implement a migration fix.
- #598, #599, #600, #553 and #579 are also closed unmerged; their evidence is retained only as parent/branch history.
- #604 is the current documentation/evidence PR. It has 9 added documentation files, no submitted reviews, 6 checks (5 queued, 1 skipped) at the latest poll, and its branch is 128 commits ahead / 0 behind main despite only the 9-file tree diff. Keep it Draft; if it is ever accepted, use a clean main-based branch or squash-only merge rather than importing the 128-commit history.
- The current open-PR matrix must use #604, not #594, and must omit #528.

### PR #601 current exact head

Current candidate head: `5fb44bb1f91278c25d634a0985751a509fa865ed`.
- 18 commits ahead / 0 behind `main`; 10 changed files; Draft.
- 8 check-runs: 7 queued, 1 skipped, 0 success, 0 failure at this poll.
- Release inventory preview run `46609941790` is queued; OpsCore CI, isolated PostgreSQL, Android Preview and CodeQL are queued.
- The latest SBOM verification changes validate source SHA format, exact PR-head identity when `CI_COMMIT_SHA` is supplied, SBOM path/format/spec/component count, and the content-addressed generated working-tree SBOM blob. The generator uses the checked-out HEAD and hashes the actual generated SBOM file.
- The prior #598 parent PASS results remain parent-only and are not promoted to current-head PASS.

### Current safety boundary

Main remains `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`. No merge, main write, Production/Neon/Vercel mutation, AWS operation or buyer release was performed. The exact-head preview and all required checks remain pending; Section 1 remains open.


## 42. PR #601 final exact-head poll — external digest sidecar

Current PR #601 head: `4c7469d503fc47c85c2c2ea8ed7cfc78b00a8acc` (20 commits ahead / 0 behind main; 10 changed files; Draft).

The release-inventory preview workflow has been strengthened again:
- It regenerates backend runtime, root and mobile full/production dependency audits from exact lockfiles.
- It regenerates and verifies CycloneDX and third-party license inventory against exact source metadata and the actual working-tree SBOM blob.
- It regenerates API/OpenAPI inventories and runs the backend release regression suite.
- It builds the package with the existing release packager, then independently recomputes every file's SHA-256 and byte count against both the integrated manifest and checksum list.
- It writes an external archive digest sidecar through the existing release-attestation writer with `CI_JOB_NAME=pull-request-inventory-preview` and no pipeline ID. The workflow verifies the actual ZIP SHA-256 and byte count and requires `NOT_ATTESTED`, `NONE_PENDING_RIGHTS_HOLDER_DECISION`, `distributionAuthorized=false`, `productionCertification=false`, and `productionAcceptance=NOT_VERIFIED_AT_BUILD`.
- It uploads the unsigned ZIP, integrated manifest/checksums, backend sales manifest/checksums, dependency audit reports, SBOM/license inventory and both archive statements for 7 days. It does not sign or publish the ZIP.

Latest exact-head checks:
- 8 check-runs: 7 queued, 1 skipped, 0 success, 0 failure.
- OpsCore CI `46610852966`: QUEUED.
- Android Preview `46610852949`: QUEUED.
- Release inventory preview `46610853066`: QUEUED.
- Vercel `46610852955`: PENDING.
- Self-hosted Compose fresh-DB acceptance: SKIPPED.

No preview artifact has been produced or inspected yet. No prior-head PASS is carried forward. Main remains unchanged at `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`; no Production, Neon, Vercel or AWS mutation occurred.
