<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Batch 007 — Feature Parity Matrix (deduplicated)

Twenty branches reduced to **24 distinct features** after removing cross-branch duplication.
One feature may span several branches; duplicate rows are collapsed here and expanded in `DUPLICATES_AND_OVERLAPS.md`.

| Feature ID | Branch | SHA | Description | Affected paths | Status on main | Evidence | Candidate for promotion |
|---|---|---|---|---|---|---|---|
| F7-001 | 121 | `63cb047c` | Restore ownership / ACL / RLS proof test for ledger item 48 | `backend/test/postgres-restore-owner-acl.test.js` | **FULLY_ON_MAIN** | test file present on main; patch-equivalent | no |
| F7-002 | 121 | `63cb047c` | `OPSC_BACKUP_ACL_MODE=preserve` path in encrypted backup script | `backend/scripts/backup-postgres-encrypted.js` | **MAIN_STRONGER** | symbol present in 5 main files vs 2 on branch | no |
| F7-003 | 122 | `f485e75e` | Self-hosted signed-context release-readiness resolver | `backend/src/signed-context-readiness.js + test` | **BRANCH_UNIQUE_NOT_ON_MAIN** | file absent from main; test 3/3 pass on branch | YES |
| F7-004 | 122 | `f485e75e` | Gated self-hosted release mode + least-privilege migrator bootstrap role | `backend/src/signed-tenant-context-policy.js, bootstrap-policy.js, server.js` | **PARTIALLY_ON_MAIN** | `OPSC_RELEASE_PROOF_MODE` in 5 main files vs 12 on branch | YES |
| F7-005 | 123 | `bf0e0031` | Three enterprise control systems blueprint + acceptance | `1 docs file (+109)` | **FULLY_ON_MAIN** | file exists on main; 39/40 lines verbatim | no |
| F7-006 | 124 | `a894e87e` | Turnkey buyer delivery bundle (branding, self-hosted compose acceptance) | `backend/branding-config.js, branding.config.json, opscore-ci.yml` | **PARTIALLY_ON_MAIN** | 6 of 9 added files already on main | YES |
| F7-007 | 124 | `a894e87e` | PostgreSQL SSL configuration contract test | `backend/test/postgres-ssl-config.test.js` | **BRANCH_UNIQUE_NOT_ON_MAIN** | file absent from main | YES |
| F7-008 | 124 | `a894e87e` | Buyer delivery status + security rotation blocker documentation | `docs/buyer-delivery/*.md (2 files)` | **BRANCH_UNIQUE_NOT_ON_MAIN** | docs absent from main (main has only PUBLIC_BRANDING_CONTRACT.md) | YES |
| F7-009 | 125 | `50fa767c` | Browser accessibility violations closed + policy test | `backend/web/fabric-core.js, control-rooms.html, ui-browser-accessibility-policy.test.js` | **FULLY_ON_MAIN** | 40/40 lines verbatim; test on main; branch test 5/5 | no |
| F7-010 | 126 | `ba3e1cff` | Neon acceptance branch binding through explicit `preview_branch` input | `digital-twin-postgres-live.yml, vercel-deploy.yml` | **BRANCH_UNIQUE_NOT_ON_MAIN** | `preview_branch` in 0 main files | YES |
| F7-011 | 127 | `d9bc8a05` | B2 Object Lock/Versioning recording + license matcher ReDoS regex repair | `generate-third-party-licenses.js, license-file-pattern.test.mjs, b2 workflow` | **FULLY_ON_MAIN** | test file on main + referenced; 32/39 verbatim; branch test 5/5 | no |
| F7-012 | 128 | `0f8f4fcd` | Bootstrap / runtime role separation | `bootstrap-policy.js, server.js + 22 files` | **UNVERIFIED** | 1/40 lines verbatim; 1254 commits behind | YES |
| F7-013 | 129 | `8db75f09` | Held candidate evidence stored outside the release tree | `backend/src/candidate-evidence-storage.js + test` | **BRANCH_UNIQUE_NOT_ON_MAIN** | file absent from main; branch test FAILS 0/2 | YES |
| F7-014 | 130 | `72b2e159` | Merge-base ref supplied to release regression tests | `opscore-ci.yml (+4 lines)` | **FULLY_ON_MAIN** | 2/2 verbatim; `OPSC_BASE_REF` in 7 main files | no |
| F7-015 | 131 | `51d6350e` | Explicit-approval gate before Neon Demo writes | `3 workflow files (+90/-3)` | **PARTIALLY_ON_MAIN** | 33/40 verbatim; gate not isolated on main | no |
| F7-016 | 132 | `53759e2f` | SBOM forward repair + license inventory bound to branch-tip blob | `generate-sbom.js, cyclonedx json, license inventory` | **FULLY_ON_MAIN** | 18/20 verbatim; main SBOM regenerated later | no |
| F7-017 | 133 | `ead8f05f` | Ledger metadata / evidence-head reconciliation | `ledger json+md, 3 section docs` | **MAIN_STRONGER** | CLOSED 77 on branch vs 234 on main | no |
| F7-018 | 134 | `8c825d72` | Ledger rebind to post-827 main | `ledger json+md` | **DUPLICATE** | same work as 135 (diff 2 files) | no |
| F7-019 | 135 | `fe0b2f2e` | Ledger align to main `272ec40` | `ledger json+md` | **DUPLICATE** | same work as 134 (diff 2 files) | no |
| F7-020 | 136 | `d8a5e040` | Webhook receiver replay refusal + outbox atomicity proof | `backend/src/webhook-verify.js + 2 tests` | **FULLY_ON_MAIN** | patch-equivalent; both files on main; branch test 4/4 | no |
| F7-021 | 137 | `de484f8c` | Migration 087 technician-location-trail covering indexes | `backend/sql/postgres/087_technician_location_trail_fk_covering_indexes.sql` | **FULLY_ON_MAIN** | migration present on main (ladder 085–092 verified) | no |
| F7-022 | 138 | `4717b32b` | Release evidence closure of items 200/202 | `ledger json+md` | **FULLY_ON_MAIN** | patch-equivalent; main ledger ahead | no |
| F7-023 | 139 | `df55cfa5` | Isolated restore-and-upgrade drill evidence (item 42) | `ledger json+md` | **FULLY_ON_MAIN** | patch-equivalent; 6/8 verbatim | no |
| F7-024 | 140 | `f921c737` | Testing evidence closure of items 33/190/220/227/228 | `ledger json+md` | **FULLY_ON_MAIN** | 35/40 verbatim; main ledger ahead | no |

## Counts

| Status | Features |
|---|---|
| FULLY_ON_MAIN | 11 |
| PARTIALLY_ON_MAIN | 3 |
| MAIN_STRONGER | 2 |
| BRANCH_UNIQUE_NOT_ON_MAIN | 5 |
| DUPLICATE | 2 |
| UNVERIFIED | 1 |
| BRANCH_COMPLETE_MAIN_INCOMPLETE | 0 |
| **Total** | **24** |

> Note on `BRANCH_COMPLETE_MAIN_INCOMPLETE`: F7-003 is close, but "complete on branch" is not established — its tests pass, yet no end-to-end self-hosted run was performed in this batch. It is therefore recorded as `BRANCH_UNIQUE_NOT_ON_MAIN`, not as a completeness claim.

## Method

* Presence on main was decided by **content**, not ancestry: `git cherry` (patch-id), verbatim line probes with `git grep -F` against the main commit, and file existence with `git cat-file -e <main>:<path>`.
* Squash-merged work shows as "unique commit" in `git rev-list` while being present on main; F7-001, F7-020, F7-022, F7-023 and F7-024 are exactly that case and were reclassified on patch-id evidence.
