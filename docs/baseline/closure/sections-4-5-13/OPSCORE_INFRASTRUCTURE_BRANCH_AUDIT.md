# INFRASTRUCTURE BRANCH AUDIT (Backup / DR / Self-hosted / Neon)

main SHA: a4ecd9a4551dd9fd61662ec81c1bfdd96834ebf5
Measured at (UTC): 2026-12-10T07:58:47Z
Branches scanned: 70. In scope: 13. With commits not in main: 13.

| Branch | Ahead | Behind | Files | Classification |
|---|---|---|---|---|
| fix/self-hosted-encrypted-atomic-recovery-20261130 | 71 | 342 | 25 | unique, required, needs rebase (large) |
| fix/neon-migration-target-identity-guard-20261115 | 20 | 874 | 3 | unique, required (migration target guard) |
| fix/isolated-neon-primary-080-acceptance-20261204 | 8 | 290 | 7 | unique, required (isolated acceptance) |
| docs/team2-neon-preview-evidence-refresh-20261206-v2 | 6 | 135 | 1 | evidence doc only |
| fix/ci-neon-demo-explicit-approval | 4 | 338 | 3 | unique, required (write gate) |
| fix/demo-neon-workflow-explicit-mutation-20261203 | 4 | 337 | 2 | duplicate of the above (same gate) |
| fix/candidate-evidence-storage-and-env-restore-2026-11-19 | 3 | 587 | 3 | unique, required |
| fix/work-order-isolation-b2-restore-20261203 | 3 | 318 | 6 | unique, required (isolation + b2 restore) |
| fix/acceptance-neon-branch-binding-20261204 | 2 | 290 | 2 | unique, required |
| fix/neon-pitr-sequential-branch-capacity | 2 | 349 | 2 | unique, required |
| fix/neon-recovery-one-slot-rebased-20261129 | 2 | 349 | 2 | duplicate of the above |
| fix/dr-rclone-bin-path-20261210 | 1 | 1 | 1 | already present in main |
| fix/dr-rclone-install-dir-20261210 | 1 | 2 | 1 | already present in main |

## Notes
- The two rclone branches are already contained in main: the workflow on main sets RCLONE_INSTALL_DIR and OPSC_RCLONE_BIN to /home/runner/.local/bin and appends it to GITHUB_PATH. Their earlier absence is what caused the exit-127 failure on the previous PR #796 head; the current head passes.
- No branch was deleted. No branch was merged wholesale. Every branch above is 1 to 874 commits behind main, so porting requires rebase first.
