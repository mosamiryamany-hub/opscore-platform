<!-- measured=2026-12-14 base_main=a12941a2b7d069f9de8f760b95451c0c6367e801 branches=251 -->
# Main Harvest Integration Report

- Recorded harvest base `main`: `a12941a2b7d069f9de8f760b95451c0c6367e801`
- Branch heads inventoried: 251
- Archive tags recorded: 251
- This report separates merged work from open PRs and source-only candidates.

## Merge table

| PR | Branch | Gate result | Merge SHA |
|---|---|---|---|
| #999 | `feat/enterprise-997-owner-approval-login` | 3/3 success; module scope only | `92c1a5a045cc0d61d8a46775231b7698d2260a4a` |
| #1034 | `chore/main-hygiene-deep-clean-20261214` | merged; recorded main head verified | `a12941a2b7d069f9de8f760b95451c0c6367e801` |

## Current open PRs

| PR | Head SHA | Current disposition |
|---|---|---|
| #1032 | `28563f465875ac0cf801fec94d115fa07c7b7e39` | Rebased onto recorded main; iOS runner changed to Xcode 27 after the prior Xcode 16.4 / Swift 6.1 failure against a Swift 6.2 package. CI rerun pending. |
| #1035 | `a497efa143b9c2976f71ca009cbe7eee8cab81a7` | All 33 log/evidence deletions and all four workflow deletions withdrawn; PR now adds only the branch hygiene inventory doc. The 13 reported branch deletions still lack per-branch zero-ahead provenance, and the 250-vs-251 branch-count snapshots remain unreconciled; CI rerun pending; branch remains two commits behind main and must be rebased after team5 is merged. |
| #1036 | `9a84a70de9aee93dc6ee56b644eb30fc647e31be` | Eight-document inventory PR. P0 catalog corrected from live three-way comparisons; 194 branches remain functionally unexamined. Not a harvest-completion claim. |
| #1037 | `9e09d379b404de553055bf6ca83f560e8db6a9c4` | Restores 17 original #1034 evidence artifacts; the 17-file exact size/SHA-256 regression test passed in OpsCore CI. Vercel and Android validation remain in progress/queued; not merged. |

## Team5 YAML permissions parser

The six-test mainline implementation still invokes Ruby. The Node-only parser and two remaining regression fixes described in the execution brief are not visible in a remote branch/PR yet. The user's local work must be published before it can be independently reviewed and CI-tested; no local-only change is recorded as merged.

## P0 source-delta baseline

| Branch | Ahead / behind | Changed files | Functional acceptance |
|---|---:|---:|---|
| i18n | 109 / 575 | 48 | pending per-hunk review |
| Global Supply | 117 / 15 | 43 | pending migrations, RLS, API and behavioural tests |
| Turnkey Buyer Delivery | 90 / 602 | 22 | pending buyer journey and mobile/backend review |
| Enterprise Complete | 65 / 43 | 27 | pending module-by-module behavioural review |

## Harvest accounting

- Functional features accepted from the four P0 branches in this batch: **0**.
- Functional features merged from the four P0 branches in this batch: **0**.
- #1032, #1035, #1036 and #1037 remain open; none is recorded as merged.
- The full 251-branch harvest remains incomplete. P1, P2, P3 and the 16 partially absorbed branches remain in scope.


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
