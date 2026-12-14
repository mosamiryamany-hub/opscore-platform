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


## Live revalidation supplement — 2026-12-14

This supplement does not rewrite the historical harvest snapshot above. The original 251-branch inventory and its patch-id accounting were measured against historical `main` `a12941a2b7d069f9de8f760b95451c0c6367e801`; they are not a fresh 251-branch functional review against current `main`.

- Verified live `main`: `7a9300d9a62694da31d107444065bf4f776881b0`.
- PR #1037 is merged at that exact main SHA. Its 17-file restoration document and SHA-256 regression test are present on main.
- PR #1032 remains open at current head `53ff8d58ccb1d67e6289aad94432501a98f18f1a`. The iOS archive run is pending; Android candidate validation and main CI/security/Vercel gates are not all complete. No iOS archive or commercial Android release is certified by this supplement.
- PR #1035 remains open. Workflow 068 is present on main as a read-only verifier. The Team5 YAML parser change is not present on a remote branch/PR; do not treat the six existing Ruby-backed tests as proof of the requested Node-only folded-scalar/indentation regression fix.
- PR #1036 remains an inventory/documentation PR, not harvest completion. Its current-head CI and Vercel-bound acceptance must finish before merge.
- PRs #1038–#1041 remain Draft review vehicles. No feature from these four P0 branches is accepted or merged by this inventory batch.
- Historical inventory dispositions remain 41 patch-id-absorbed, 16 partially absorbed, and 194 functionally unexamined. Patch-id is not a functional-equivalence verdict.
- Archive reconciliation remains incomplete: 13 deleted branch names have no recovered original ref/SHA or zero-ahead proof; 248 archive rows still have `NOT_MEASURED_YET`; only the mobile archive-tag mismatch has a current-main comparison recorded (merge-base `7a9300d9...`, ahead 4, behind 0). The two other historical tag/head mismatches remain unmeasured. The three no-tag rows include `main` and two current harvest/evidence branches.

Current acceptance rule: no branch or feature may be labelled `MERGED_ON_MAIN` without checking the live main ref after merge and recording the resulting full SHA. P1/P2/P3 and all 16 partially absorbed branches remain in scope.
