# Item 206 — Production Neon PITR

- **Current main at this status update:** `5161ee05140038365dbfc0d8a3a39bd798cfaf5d`
- **PITR workflow tested:** `9b07728c392a0e12c5a757d6750384750ef291d2`
- **Result:** `PARTIAL — ACCEPTANCE EVIDENCE PASS, FINAL SCOPE/OWNER ACCEPTANCE OPEN`; not CLOSED.
- **Run:** [48997720030](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48997720030)
- **PITR job:** `150708425082`
- **Artifact:** [production-native-pitr-evidence](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48997720030/artifacts/16627815008)
- **Artifact SHA-256:** `e0af2ac08050d73ac990813b8511cd2dbd5bc2abffc71c0ff018b3d27c4aafd6`
- **Evidence JSON SHA-256:** `9720ee8c28e3d8de3354e8cf2a77c97028ae8b68615901b2b5a403c7a4d67da5`

## What passed

The dedicated job **Production Neon PITR historical branch probe (read-only)** completed successfully:
- Created a disposable historical branch from the Production root timeline at `2026-12-12T16:39:02Z`.
- Used the non-superuser `opscore_runtime` role with no `BYPASSRLS`.
- Compared database name, public base-table count, forced-RLS table count, policy count, and extension catalog between the historical branch and source root.
- `PITR_ROOT_HISTORY_BRANCH=PASS`
- `PITR_SCHEMA_CATALOG_MATCH=PASS`
- `PRODUCTION_NATIVE_PITR_EVIDENCE=PASS`
- `PITR_TEST_BRANCH_CLEANUP=PASS`; source branch remained unchanged.

The temporary historical branch was `br-icy-cell-bcno96x4`; source root branch was `br-proud-salad-bcshhdap`. The Neon project used was `summer-leaf-18448271`.

## Important limitation

The evidence explicitly limits verification to a read-only schema/RLS/catalog comparison. It does **not** prove full row-content equality, a complete business transaction restore, or an approved RPO/RTO target. The workflow run overall is marked `failure` because a separate Neon Preview migration job in the same run failed owner-password authentication; the dedicated PITR job itself succeeded. Do not confuse the run-level conclusion with the PITR job conclusion.

The PITR evidence is bound to `9b07728...`, while current main is `5161ee0...` (six commits ahead; compare reports only workflow/Compose changes). A fresh PITR run on the exact current main SHA and owner acceptance are still required before final closure.

**Zero Illusion:** PITR probe passed; item 206 is not CLOSED.

## Direct Neon state revalidation — 2026-12-13

- Production project: `summer-leaf-18448271` (`opscore-production`), plan `Free`, PostgreSQL 18, `history_retention_seconds=21600` (**6 hours**).
- Production root branch: `br-proud-salad-bcshhdap`, primary/default, `ready`.
- Automatic snapshot schedule on the Production root: empty (`schedule=[]`). The project currently reports one manual snapshot, dated `2026-12-10T07:05:10Z`; this is not a scheduled backup cycle.
- The branch `team3-pitr-20261212` (`br-fancy-wave-bc2kxqxm`) is a non-primary child of Production with recorded parent timestamp `2026-12-12T10:04:39Z`; its current branch existence is not a substitute for a fresh PITR drill at the current `main` head.
- Current-main OpsCore CI run [49104265673](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49104265673) marked the dedicated `Production Neon PITR historical branch probe (read-only)` job as **skipped** (`151050311821`). No current-main PITR evidence was produced by that run.

**Consequence:** the earlier dedicated PITR probe remains valid only for its recorded 2026-12-12 source commit and its documented schema/RLS/catalog-only scope. It does not certify current-head restore, row-content recovery, RPO/RTO, or a recurring backup schedule. The six-hour Free-plan history window and empty automatic snapshot schedule remain explicit operational limitations. Do not mark item 206 CLOSED.
