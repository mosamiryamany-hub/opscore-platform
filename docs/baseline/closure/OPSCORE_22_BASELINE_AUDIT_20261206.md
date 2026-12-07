# OpsCore 2.2 baseline reconciliation — 2026-12-06

## Baseline
- Repository: `mosamiryamany-hub/opscore-platform`
- Current main SHA verified from GitHub: `2151b44d42755bddf26a53c390089e660aa76652`
- Branch inventory: 195 branches, 192 unique heads, 3 duplicate-head groups.
- Open PRs returned by repository-scoped search: #734 and #756.
- No changes were made to `main`; no PR was merged; no production action, DDL, or branch deletion was performed.

## Current-head checks
GitHub check-runs for the exact main SHA returned 12 entries: 11 successful and one skipped. `verify` and `self-hosted-compose-fresh-db-acceptance` succeeded. `digital-twin-postgres-18-postgis-acceptance` was skipped. The commit-status endpoint alone returned no legacy statuses; check-runs are the evidence source here.

## Ledger reconciliation
The main ledger still identifies its reviewed SHA as `593e6a175d7eaa8b3a5097099e1d771c85049231`, not the current main SHA. It contains 242 unique item IDs, historically CLOSED 77 / PARTIAL 26 / OPEN 64 / BLOCKED 75.
- Section 5 summary says CLOSED while all 19 individual items 82–100 are historically BLOCKED.
- Section 6 item 111 alias says CLOSED while item 111 itself is PARTIAL.
A draft current-head ledger was created on this audit branch. All 242 current statuses are UNVERIFIED pending item-by-item evidence revalidation; historical statuses/evidence are preserved separately. This is not a claim that implementations are absent.

## Feature reconciliation decisions verified so far

### Mobile GPS Live Trail — ALREADY_IN_MAIN
Main contains foreground GPS tracking in `mobile/App.js`, the `technician_trail` sync handling in `backend/src/store.js`, operation support in the DB schema, migrations `069_technician_location_trail_tenant_persistence.sql` and `080_sync_events_technician_trail.sql`, plus `backend/test/mobile-gps-trail-sync.test.js` and `backend/test/permissions-policy-gps.test.js`. The candidate branch's `070_sync_events_technician_trail.sql` is redundant and conflicts with the existing 070 evidence-storage migration. No GPS migration should be imported.

### Android Commercial Release Pipeline — ALREADY_IN_MAIN (repository boundary)
Main contains the commercial release workflow, signing init script, network policy plugin, versioning, manifest verification, build metadata, and release documentation. Core helper files compared byte-identical to the candidate branch. Main is on mobile version 0.1.17 / Android versionCode 10017; the candidate branch is 0.1.16 / 10016. Main's workflow and release documentation are more developed than the candidate branch. This confirms source implementation only; it does not prove a commercially signed artifact or physical-device acceptance.

### PR #734 / #756 — NOT ACCEPTED
Both remain open. Main already uses migration 083 for `083_migration_ledger_portable_owner_and_create.sql`; PR #734's proposed 083 therefore collides. PR #756 moves the candidate to 084, but its head check-runs include failures in isolated PostgreSQL RLS/HTTP acceptance, Vercel contract verification, and CodeQL, plus skipped environment-dependent jobs. It is not ready for merge.

## Candidate comparison scope
66 named candidate branches were compared to main across mobile, GIS/digital twin, Contact Center/CRM, backup/DR, webhooks, buyer branding, security/database, accessibility/observability, release/SBOM, and PWA. Compare ahead/behind counts and diff size were treated only as navigation metadata, never as quality rankings. Full source/test/runtime review remains outstanding for the other candidate families.

## Audit branch artifacts
- `docs/baseline/closure/OPSCORE_22_BRANCH_INVENTORY_20261206.json`
- `docs/baseline/closure/FEATURE_RECONCILIATION_MATRIX.json`
- `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` (draft rebound ledger)

Audit branch: `audit/opscore-22-baseline-reconciliation-20261206`

## Not claimed
No final product closure, no full 242-item acceptance, no production readiness, no commercial buyer acceptance, no signed Android store artifact, no iOS device acceptance, no real production alert delivery, and no complete live backup/restore proof are claimed by this baseline pass.
