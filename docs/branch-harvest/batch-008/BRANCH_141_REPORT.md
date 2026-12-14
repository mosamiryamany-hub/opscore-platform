# BRANCH_141_REPORT — `fix/license-filename-regex-redos-main-20261212`

- **Live SHA:** `fad9740a293bbef36109f7e4517fa60c2dcf652c`
- **Inventory prefix:** `fad9740a293b` (match=True)
- **Main SHA:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/Behind:** 3 / 45
- **Unique commits:** 3

## Commits (unique vs main)
- `fad9740a` ci(licenses): run regex regression test in OpsCore CI
- `826ecda7` test(licenses): add equivalence and adversarial regex coverage
- `bf0ca5be` fix(licenses): remove nested repeated-separator regex

## Files (merge-base diff vs main)
- **DIFF** `M` `.github/workflows/opscore-ci.yml`
- **SAME** `A` `scripts/__tests__/license-file-pattern.test.mjs`
- **SAME** `M` `scripts/generate-third-party-licenses.js`

## Features

| ID | Title | Classification | Notes |
|---|---|---|---|
| F-008-01 | License filename regex ReDoS fix + tests | **PARTIALLY_ON_MAIN** | generate-third-party-licenses.js + test SAME on main; opscore-ci.yml DIFF (main larger by 311B). |

## Tests

Test *execution* not run (docs-only mandate). File presence/identity verified via git blobs only.
