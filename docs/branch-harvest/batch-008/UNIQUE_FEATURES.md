# Batch 008 — Unique / partial not fully on main

| ID | Branch # | Title | Classification | Notes |
|---|---:|---|---|---|
| F-008-01 | 141 | License filename regex ReDoS fix + tests | **PARTIALLY_ON_MAIN** | generate-third-party-licenses.js + test SAME on main; opscore-ci.yml DIFF (main larger by 311B). |
| F-008-06 | 146 | Release attestation proof fields | **PARTIALLY_ON_MAIN** | write-release-attestation.js same size; residual DIFF may be whitespace/context—main carries current release path. |
| F-008-09 | 149 | Secure builder provenance release workflow | **NEEDS_RUNTIME_VALIDATION** | opscore-secure-release.yml larger on branch (17396 vs 10947). Not proven better—needs functional diff before harvest. |
