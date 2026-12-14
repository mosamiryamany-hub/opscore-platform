<!-- measured=2026-12-14 base_main=a12941a2b7d069f9de8f760b95451c0c6367e801 branches=251 -->
# Duplication and Superiority Report

## Patch-id absorption (mechanical, whole-repo)

- Branches with at least one commit already on `main` by patch-id: **57**
- Branches whose every unique-looking commit is already on `main`: **41**
- Branches with zero commits ahead of `main`: **0**

## Why a branch can show commits but hold no unique work

A branch rebased or cherry-picked onto `main` keeps its commit messages while its patch content is already present. `git cherry` detects this by patch-id, which is why raw `rev-list --count` overstates remaining work. Both numbers are recorded per branch in the inventory.
## Superiority judgements issued

None yet. A superiority claim requires a per-hunk behavioural comparison plus a test that fails on the weaker implementation; that has not been performed for any module in this round.
