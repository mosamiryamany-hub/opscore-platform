# Batch 008 — Feature Parity Matrix

| ID | Branch # | Title | Classification | Notes |
|---|---:|---|---|---|
| F-008-01 | 141 | License filename regex ReDoS fix + tests | **PARTIALLY_ON_MAIN** | generate-third-party-licenses.js + test SAME on main; opscore-ci.yml DIFF (main larger by 311B). |
| F-008-02 | 142 | PostgreSQL CA env file path support (r2) | **FULLY_ON_MAIN** | postgres.js + CA tests blob-identical to main. |
| F-008-03 | 143 | PostgreSQL CA env file path support (r3) | **DUPLICATE** | Same feature family as 142; all blobs SAME on main. Duplicate tip of r2 line. |
| F-008-04 | 144 | Production hold staged release gate | **MAIN_STRONGER** | vercel-deploy.yml main 101597B vs branch 30013B; hold-gate test main much larger. |
| F-008-05 | 145 | Work-order isolation probe guardrails | **MAIN_STRONGER** | collect-production-session-isolation.js main larger (+3531B). |
| F-008-06 | 146 | Release attestation proof fields | **PARTIALLY_ON_MAIN** | write-release-attestation.js same size; residual DIFF may be whitespace/context—main carries current release path. |
| F-008-07 | 147 | Runtime PostgreSQL TLS proof | **MAIN_STRONGER** | postgres.js main larger (+2236B); branch is older TLS proof tip. |
| F-008-08 | 148 | Work-order isolation B2 restore probe | **MAIN_STRONGER** | collector script main larger; overlaps 145. |
| F-008-09 | 149 | Secure builder provenance release workflow | **NEEDS_RUNTIME_VALIDATION** | opscore-secure-release.yml larger on branch (17396 vs 10947). Not proven better—needs functional diff before harvest. |
| F-008-10 | 150 | Neon preview final replay ledger pointer | **MAIN_STRONGER** | Ledger JSON slightly smaller on branch; main ledger authoritative. |
| F-008-11 | 151 | Strict GitHub OIDC host allowlist | **MAIN_STRONGER** | opscore-ci.yml on branch is tiny (3075B) vs main 25802B—stale CI snapshot, not stronger. |
| F-008-12 | 152 | Team-1 security database closure gates | **FULLY_ON_MAIN** | privilege-review-gate.js identical size/identity among SAME files; residual DIFF docs/workflow noise. |
| F-008-13 | 153 | Ledger rebind 3adf6cf | **MAIN_STRONGER** | UNIFIED_CLOSURE_LEDGER only; main larger. |
| F-008-14 | 154 | Ledger rebind post-848 | **MAIN_STRONGER** | Ledger only; main larger. |
| F-008-15 | 155 | Ledger main pointer rebind 20261213 | **MAIN_STRONGER** | Ledger only. |
| F-008-16 | 156 | Ledger main pointer rebind b1d2c2a | **MAIN_STRONGER** | Ledger only; DUPLICATE family with 155. |
| F-008-17 | 157 | Ledger rebind after #813 | **MAIN_STRONGER** | Ledger only. |
| F-008-18 | 158 | Map CSP contract follow-up | **MAIN_STRONGER** | map-config.js SAME; geomap.test.js main larger. |
| F-008-19 | 159 | Ledger rebind after #831 | **MAIN_STRONGER** | Ledger only. |
| F-008-20 | 160 | Revalidate items 29 ledger projection | **MAIN_STRONGER** | Ledger-only revalidation snapshot. |
