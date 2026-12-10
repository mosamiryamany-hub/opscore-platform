# INFRASTRUCTURE BRANCH AUDIT

Branch inventory evidence measured against main SHA: 8f3da4e9e07437199fa33ab35e1a03e4c579dd75
Repository HEAD at reconciliation: 5781fd7f51d2285fe4aeb60b4b5ae7e4d26be073 (branch-by-branch ahead/behind was not rerun on this head)
Current GitHub branch count: 71 total (main + 70 non-main); per-branch inventory below remains measured at 8f3da4e9e07437199fa33ab35e1a03e4c579dd75.
Measured (UTC): 2026-12-10T08:03:54Z
Environment class: ISOLATED (GitHub-hosted ubuntu-24.04, real Docker + systemd). No Production evidence.

Branches: 71. In scope: 13, all with commits not in main.

| Branch | Ahead | Behind | Unique content | Decision |
|---|---|---|---|---|
| fix/self-hosted-encrypted-atomic-recovery-20261130 | 71 | 342 | encrypted atomic recovery | keep, rebase, not merged |
| fix/neon-migration-target-identity-guard-20261115 | 20 | 874 | migration target guard + test | keep, port as small PR |
| fix/isolated-neon-primary-080-acceptance-20261204 | 8 | 290 | isolated primary 080 acceptance | keep, port |
| docs/team2-neon-preview-evidence-refresh-20261206-v2 | 6 | 135 | evidence doc | keep, doc |
| fix/ci-neon-demo-explicit-approval | 4 | 338 | explicit approval gate | keep, port |
| fix/demo-neon-workflow-explicit-mutation-20261203 | 4 | 337 | same gate | duplicate |
| fix/candidate-evidence-storage-and-env-restore-2026-11-19 | 3 | 587 | candidate evidence storage | keep |
| fix/work-order-isolation-b2-restore-20261203 | 3 | 318 | isolation + b2 restore verify | keep |
| fix/acceptance-neon-branch-binding-20261204 | 2 | 290 | branch binding | keep |
| fix/neon-pitr-sequential-branch-capacity | 2 | 349 | pitr capacity | keep |
| fix/neon-recovery-one-slot-rebased-20261129 | 2 | 349 | same capacity fix | duplicate |
| fix/dr-rclone-bin-path-20261210 | 1 | 1 | rclone bin path | already in main |
| fix/dr-rclone-install-dir-20261210 | 1 | 2 | rclone install dir + PATH | already in main |

No branch merged wholesale. No branch deleted. All are 1-874 commits behind main, so ports need a rebase first.
