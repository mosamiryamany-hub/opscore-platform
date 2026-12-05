# Section 1 — Current-main revalidation (2026-12-05)

**Audited main:** `bc57deb62a743989ab8f1ed50d9af3019338ef53`  
**Generated (UTC):** 2026-12-05T18:43:02.051Z  
**Scope:** Section 1 items 1–12 only. This report supersedes the stale 2026-12-04 Section 1 snapshot.

## Current disposition

| Item | Status | Current finding |
|---:|---|---|
| 1 | PARTIAL | 219 branch refs were enumerated and compared against current main. A fresh Git tag inventory was not completed. |
| 2 | CLOSED | The five other open/Draft PRs present at audit time were reviewed for overlap and merge state. |
| 3 | CLOSED | PR #577 is in current main; duplicate HMAC publication paths #575/#558 are superseded. Live key rotation/custody is not claimed. |
| 4 | CLOSED | PR #497 is closed unmerged. Current backup/restore implementation is carried by merged #693/#696; off-host provider qualification remains separate. |
| 5 | CLOSED | PR #556 is in current main with DLQ replay, signed-session administration, transactional audit and idempotency coverage. |
| 6 | CLOSED | The requested PR family was reviewed; closed-unmerged/obsolete proposals are not counted as main implementation. |
| 7 | PARTIAL | The current-main mobile dependency audit reports 26 HIGH vulnerabilities across 497 dependencies (0 CRITICAL). |
| 8 | CLOSED | Current Node, PostgreSQL, PostGIS, Docker Engine and Compose pins were rechecked. |
| 9 | PARTIAL | 11 workflow files changed or were added since the prior main snapshot; a fresh complete workflow/dependency-use inventory is outstanding. |
| 10 | CLOSED | The current-main SBOM sub-gate emitted PASS; this is not legal clearance and does not make the overall Vercel run green. |
| 11 | PARTIAL | The corrected 242-item ledger is still in PR #706 and is not yet merged into main. |
| 12 | PARTIAL | Both integration branches remain substantially divergent; no clean rebase or safe full-branch merge has been proven. |

**Section 1 total: 7 CLOSED / 5 PARTIAL / 0 OPEN / 0 BLOCKED.**

## Branch and PR inventory

- 219 branch refs were enumerated across paginated results and compared to main SHA `bc57deb62a743989ab8f1ed50d9af3019338ef53`.
- Branch-only commits are not counted as main implementation.
- The independent Git tag inventory is outstanding; therefore item 1 remains PARTIAL.
- Five other open/Draft PRs were reviewed at audit time: #704, #694, #698, #695 and #688.
- Stale ledger candidates #704 and #695, and the superseded GIS report PR #698, were subsequently closed. Their historical branches remain; their content is not treated as merged.
- Section 2/3 candidate lineage #688/#694 remains unmerged. It is not credited to main.
- PR #706 is the new canonical ledger candidate; PR #707 is the separate Section 8 item 138 RLS repair candidate. Neither is merged.

## PR-family reconciliation

- **HMAC publication:** PR #577 merge commit `ddc9559b3271ed4ba3cbf0a4c3c40b9355d44d98` is credited in current main. This does not prove live key rotation or buyer secret custody.
- **Encrypted backup:** PR #497 is closed without merge. Current backup/restore implementation and paired DB/attachment acceptance are credited through merged #693/#696. Live external object-store qualification remains separate.
- **Webhooks:** PR #556 is credited for merged DLQ replay, signed-session administration, transactional audit and stable idempotency.
- **Dependency/migration PR family:** #559/#562/#563/#567/#568/#522/#528 was reviewed for merge disposition and overlap. Closed-unmerged and obsolete proposals are not treated as implementation; the separate locale-adoption gap remains outside this Section 1 closure.
- **Runtime pins:** current main has Node 22.23.4 in `.nvmrc`, backend engine range and Docker base image; PostgreSQL 18; PostGIS 18-3.7 pinned by digest; and `install.sh` enforces Docker Engine >=24 and Compose v2. PR #685's local runtime acceptance recorded Docker Engine 29.4.2 and Compose 5.1.3.

## Current dependency audit — item 7 remains PARTIAL

The mobile dependency audit artifact was produced by current-main Vercel run `47547486193`, job `145759293815`, artifact `15943504418`.

- Audit JSON SHA-256: `734a48044b834c691ce6a6adb8121614ef527f22cb69b1cbd1956c21ea023bad`
- Total dependencies: 497 (475 production, 23 optional)
- Vulnerabilities: **26 HIGH**, 0 CRITICAL
- Direct vulnerable dependencies include `expo` and `react-native`.
- The audit reports available fixes through major upgrades to Expo 54.0.33 and React Native 0.83.10.
- Root npm audit in the same main Vercel job reported 0 vulnerabilities. That does not clear the mobile dependency tree.

The previous statement that the full mobile dependency tree had zero unaccepted findings is stale and is removed from the active Section 1 report. Major-version remediation and native compatibility/device acceptance remain open.

## Current workflow and inventory audit — item 9 remains PARTIAL

The compare from the previous main snapshot `594dd2a9db86372a9eb19324eedfe575e0224746` to current main `bc57deb62a743989ab8f1ed50d9af3019338ef53` contains 136 changed paths across 65 commits, including 11 workflow files changed or added. The old 46-workflow inventory is no longer a current inventory. A complete caller/trigger map and dependency import-use audit has not yet been regenerated. No unused workflow or package deletion is claimed.

## SBOM — item 10 CLOSED at the narrow gate boundary

Current-main Vercel run `47547486193`, job `145759293815`, emitted `SBOM_RELEASE_GATE_RESULT=PASS`. The same run later failed its overall Vercel acceptance due to the RLS coverage failure described below. The SBOM sub-gate pass is credited only for reproducible inventory generation; it does not constitute legal clearance. The repository still states inventory-only / no license grant by default.

## Integration branches — item 12 remains PARTIAL

Current compare against main:

| Branch | Ahead | Behind | Changed paths |
|---|---:|---:|---:|
| `integration/contact-center-crm-migration-076-20261128` | 73 | 176 | 29 |
| `integration/gis-crm-migration-sequence-20261128` | 192 | 176 | 48 |

Some GIS migrations 073/074 are byte-identical to main; migration 075 and the contact-center 076 migration, acceptance script, UI and test files differ. The branches are 176 commits behind main and their complete file-level semantic reconciliation has not been repeated against this main SHA. No full-branch merge or rebase is authorized by this evidence. Keep the branches as historical candidates and reconcile/import only individual changes after dedicated review.

## Main acceptance blockers

- Main OpsCore CI run `47547486143`: FAILURE.
- Main Vercel run `47547486193`: FAILURE.
- The blocking source assertion is that organization-scoped table `attachment_legal_holds` is missing from hierarchy RLS coverage. Migration 081 creates the table but does not attach the required RLS policy.
- Item 138 remains PARTIAL until a signed-context-backed permissive and restrictive policy is applied and a live PostgreSQL tenant A/B test passes under a non-superuser, NOBYPASSRLS runtime role.
- PR #707 contains the proposed forward migration and tests; it is not merged and no closure is claimed.

## Governance

This is the current Section 1 revalidation for the 242-item ledger candidate. The main branch has not been changed by this report. The canonical ledger itself remains in PR #706 until that PR is accepted and merged. No production, buyer-host, external provider, physical device, or legal-clearance certification is implied.
