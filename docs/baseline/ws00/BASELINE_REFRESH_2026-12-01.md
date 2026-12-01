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

GitHub returned **39 open PRs** on the first page (100 per page; all 39 returned). This is a live inventory snapshot, not a merge recommendation.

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
1. Full branch ancestry and merge-base analysis for all 39 open PRs, with an explicit canonical-vs-duplicate decision for each overlapping family.
2. Exact status/check/review inventory for all open PRs; distinguish Draft, blocked, failed, skipped, pending and passed.
3. All merged PRs since the ledger SHA `10108717133b...` and their changed paths, to determine which of the 242 ledger items may have changed.
4. Regenerated dependency, SBOM, release, and artifact manifests from current `main`.
5. A reconciled 242-item ledger at current main SHA, with each closure claim tied to exact source/test/runtime evidence.
