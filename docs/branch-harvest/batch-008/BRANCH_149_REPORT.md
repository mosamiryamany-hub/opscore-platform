# BRANCH_149_REPORT — `release/secure-builder-provenance-8011bc55`

- **Live SHA:** `67b47f162ea4d1a03937171edf4afa73df90a594`
- **Inventory prefix:** `67b47f162ea4` (match=True)
- **Main SHA:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/Behind:** 3 / 698
- **Unique commits:** 3

## Commits (unique vs main)
- `67b47f16` fix(release): generate native SLSA and separate pinned-source attestation
- `cf002f99` fix(release): use supported SLSA build type and collect attestation bundles
- `bc7981f1` ci(release): run pinned source archive on isolated builder and attest provenance

## Files (merge-base diff vs main)
- **DIFF** `M` `.github/workflows/opscore-secure-release.yml`

## Features

| ID | Title | Classification | Notes |
|---|---|---|---|
| F-008-09 | Secure builder provenance release workflow | **NEEDS_RUNTIME_VALIDATION** | opscore-secure-release.yml larger on branch (17396 vs 10947). Not proven better—needs functional diff before harvest. |

## Tests

Test *execution* not run (docs-only mandate). File presence/identity verified via git blobs only.
