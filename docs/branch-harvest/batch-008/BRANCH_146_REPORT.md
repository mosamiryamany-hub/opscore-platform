# BRANCH_146_REPORT — `fix/release-attestation-proof-fields-20261203`

- **Live SHA:** `4408d5a6b7abe5c1aaf58e6c7211eec38d5d04c1`
- **Inventory prefix:** `4408d5a6b7ab` (match=True)
- **Main SHA:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/Behind:** 3 / 567
- **Unique commits:** 3

## Commits (unique vs main)
- `4408d5a6` test(release): bind HMAC to digest of actual archive bytes
- `8e5d10c8` test(release): assert fail-closed attestation and detached signature fields
- `fb875415` fix(release): report archive attestation and detached signature separately

## Files (merge-base diff vs main)
- **DIFF** `M` `backend/src/release-proof.js`
- **DIFF** `M` `backend/test/release-proof.test.js`

## Features

| ID | Title | Classification | Notes |
|---|---|---|---|
| F-008-06 | Release attestation proof fields | **PARTIALLY_ON_MAIN** | write-release-attestation.js same size; residual DIFF may be whitespace/context—main carries current release path. |

## Tests

Test *execution* not run (docs-only mandate). File presence/identity verified via git blobs only.
