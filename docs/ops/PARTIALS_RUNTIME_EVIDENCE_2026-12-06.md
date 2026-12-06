# Runtime evidence for residual partials — 2026-12-06 (updated)

## Proven PASS on main lineage

| Item scope | Run | Result | SHA |
|------------|-----|--------|-----|
| **205** Neon Preview migrations + HTTP acceptance | [47630921777](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47630921777) | **success** | `06e4646a0c3a` |
| WAL / PITR CI (73/78 CI scope) | [47630942422](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47630942422) | **success** | `06e4646a0c3a` |
| Paired offhost protocol (DB+attachments harness) | [47630943997](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47630943997) | **success** | `06e4646a0c3a` |

## Live B2 paired write (68–69 object store)

Authorized dispatches with `I_AUTHORIZE_ONE_PAIRED_B2_PROBE_WRITE` after CI hardening PRs #735–#740:

| Run | Outcome |
|-----|---------|
| 47630940845 | fail — apt in nested container |
| 47631691561 / 47632156643 | fail — host apt/pgdg |
| 47632450651 | fail — rclone missing unzip |
| 47632907429 | fail — rclone path |
| **47633138670** | Wait/rclone/**secrets PRESENT** OK; **Execute** step failed |

**Honest status:** infrastructure path to B2 is largely fixed; final Execute failure is **not** closed as PASS. Items 68–69 remain **PARTIAL** until Execute PASS log is on main.

## EXTERNAL (unchanged)

50, 75, 70–71, 206, 232, 235, full buyer DR matrix (77/80/81/89/100 commercial).

