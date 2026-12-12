# Item 205 — Neon preview acceptance final commit

- **Main SHA tested:** `e90accc6a09f112228ac1aab63cde02c80ff65a9`
- **Result:** `EXTERNAL_INPUT_REQUIRED` (migrations + HTTP/RLS acceptance PASS on final main; resource inventory and owner acceptance still open)
- **Measured at:** 2026-12-12T16:18:25Z
- **Test environment:** GitHub-hosted runner ubuntu-24.04 (image 20261129.29.1) against Neon project `sweet-union-58466913`, isolated non-primary branch `br-muddy-pine-bbrexgxx`, database `opscore_acceptance`, TLS verify-full. Secrets: GitHub Environment `preview-acceptance` (stored 2026-12-04). No credential pasted in chat was used.

## Acceptance criterion
Neon Preview project inventory, migrations, HTTP/RLS on final main commit.

## Commands and results
Workflow `apply-preview-migrations.yml`, `workflow_dispatch`, inputs `branch=br-muddy-pine-bbrexgxx database=opscore_acceptance`.

| Run | Ref / SHA | Result | Key output |
|-----|-----------|--------|------------|
| [48994966998](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48994966998) | main `b8dc7a90e6ebe640e7c0ada605fca90eadd81c3f` | FAIL | `NEON_ACCEPTANCE_BRANCH_NOT_READY` at step 5 |
| [48995191041](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48995191041) | branch `34795bcd4e175c41546d89ad3ca307e04a3c316a` | PASS | `NEON_ACCEPTANCE_BRANCH_STATE=archived` → `..._AFTER_WAKE=ready`; pending migrations applied; HTTP acceptance 3/3 |
| [48996169728](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48996169728) | main `e90accc6a09f112228ac1aab63cde02c80ff65a9` | PASS | `NEON_ACCEPTANCE_BRANCH_STATE=ready`, `DRY_RUN_PASS`, `PREVIEW_MIGRATION_HASHES_057_065_070=PASS`, `PREVIEW_MIGRATION_APPLY=PASS`, `# tests 3 / # pass 3 / # fail 0`, `PREVIEW_ACCEPTANCE=PASS` |

## Defect found and fixed
Root cause of the first failure: Neon auto-archived the idle acceptance branch and the bind step required `current_state == ready` without reporting the state.
Fix: PR [#969](https://github.com/mosamiryamany-hub/opscore-platform/pull/969), merged as `e90accc6a09f112228ac1aab63cde02c80ff65a9` after 16 successful / 7 skipped / 0 failed checks. Identity and safety checks unchanged.

## Raw logs (SHA-256)
- `dbe2964d32551ab2d4cda6ef9e8d09e3c8530e8801fe6cd15486bb9639bbc9f6`  `item-205/run-48994966998-main-b8dc7a90-FAIL.log.txt`
- `a716f14df75ff00469d21cf4330ed2762fda97613b881ef4a82a807ee3f0e5b5`  `item-205/run-48995191041-branch-34795bcd-PASS.log.txt`
- `b10561a2a74aa2331edc965971fefc9d027fed776bd72680b1dfc4d7696ab225`  `item-205/run-48996169728-main-e90accc6-PASS.log.txt`

## Still open (blocking closure)
1. Full Neon resource inventory: read-only run [48996204805](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48996204805) (`ops-neon-hygiene`, mode `list`) is waiting for the owner's approval in the `admin-cleanup` environment. Note: that workflow inventories project `summer-leaf-18448271`, while acceptance runs on `sweet-union-58466913`; the owner must confirm which project is in delivery scope.
2. Owner acceptance of this evidence.

## Independent review
Not performed.

## Zero Illusion
This item is **not** CLOSED. The ledger status stays BLOCKED until the inventory is captured and the owner accepts the evidence.
