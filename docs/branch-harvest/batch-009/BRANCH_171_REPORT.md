# Branch 171 — fix/closure-forward-repair-sbom

- **Live head:** `53759e2f30527e57f92363fda33e3b70a67c43f5` (inventory prefix matches)
- **Main:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/behind:** 2 / 552; **merge base:** `01f531a410f173ac9cb772960a2c0ae7661f99ce`
- **Files (4):** `backend/scripts/generate-production-acceptance-v1.js`; `docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json`; `docs/sbom/opscore-v0.11.62.cyclonedx.json`; `scripts/generate-sbom.js`.

## Finding

The branch contains a generated SBOM/license inventory snapshot and older acceptance/SBOM generator changes. Main's generator imports deterministic helper logic and its acceptance script is the later v2 implementation; do not replace current files with this historical snapshot. Generated SBOM and license files are time-bound artifacts, not source-of-truth product capabilities.

**Classification:** `MAIN_STRONGER` + `NO_ADDITIONAL_VALUE` for stale generated snapshots.

**CI:** OpsCore CI and Vercel SUCCESS for exact head. No local regeneration or artifact reproducibility test was run in this inspection.
