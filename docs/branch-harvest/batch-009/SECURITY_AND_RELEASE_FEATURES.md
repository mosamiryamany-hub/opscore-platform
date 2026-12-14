# Batch 009 — Security and Release Features

| Branch | Security/release theme | Finding | Classification |
|---:|---|---|---|
| 162, 171 | SBOM and third-party license inventory | Generated artifacts are snapshots; main has later deterministic SBOM generation and current acceptance tooling. | MAIN_STRONGER |
| 167 | Backup owner/ACL proof | Test already on main; main backup implementation is later. Branch evidence JSON/manifests are snapshots. | FULLY_ON_MAIN; MAIN_STRONGER |
| 169 | License filename/ReDoS regression test | Test-only addition; generator source remains identical to main. OpsCore CI failed on this exact head. | BRANCH_UNIQUE_NOT_ON_MAIN (test-only); NEEDS_RUNTIME_VALIDATION |
| 170 | CI base-ref wiring | Main contains later release workflow checks. | MAIN_STRONGER |
| 171 | Production acceptance generator | Branch's historical version is superseded by main's later v2 contract and deterministic helpers. | MAIN_STRONGER |
| 176 | Telephony buyer residual | Main release-proof source already includes licensedTelephony. | FULLY_ON_MAIN |
| 177 | CodeQL SARIF upload revert | Compare API returned no changed files; exact-head CI absent. | NO_ADDITIONAL_VALUE; UNVERIFIED |

Do not treat a passing workflow as release certification, production evidence, buyer acceptance, or a security attestation unless the artifact is bound to the exact source and independently validated.
