<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 121 — `feat/restore-owner-acl-proof`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `feat/restore-owner-acl-proof` |
| Assigned SHA | `63cb047c98551fed7c2148edcdf74f4facc52bee` |
| Live SHA at inspection | `63cb047c98551fed7c2148edcdf74f4facc52bee` — **matches assignment** |
| Merge-base with main | `cf72706b370d` |
| Commits not on main | 2 |
| Ahead / behind main | 144/2 |
| Diffstat vs main | 13 files, +381 / -29 |
| `git cherry` result | 0 patch-unique (`+`), 1 patch-equivalent already on main (`-`) |
| Focus area | Restore ownership / ACL proof |
| Feature IDs | F7-001,F7-002 |

## 2. Files changed

  - `.github/workflows/digital-twin-postgres-live.yml`
  - `POSTGRES_PARITY_RESULT.json`
  - `PRE_INFRASTRUCTURE_READINESS.json`
  - `backend/RELEASE_COMPONENT_SHA256SUMS.txt`
  - `backend/RELEASE_FILE_SHA256SUMS.txt`
  - `backend/SALES_PACKAGE_MANIFEST.json`
  - `backend/docs/PRE_INFRA_TEST_EXECUTION_RESULT.json`
  - `backend/docs/RED_TEAM_TRANSACTION_AUDIT_RESULT.json`
  - `backend/docs/verification/I18N_FORENSIC_AUDIT_RESULT.json`
  - `backend/docs/verification/I18N_FORENSIC_AUDIT_RESULT.sha256`
  - `backend/docs/verification/RELEASE_TEST_RUN_RESULT.json`
  - `backend/scripts/backup-postgres-encrypted.js`
  - `backend/test/postgres-restore-owner-acl.test.js`

## 3. Evidence (measured on `63cb047c9855`, compared against main `7124c7992e77`)

* `git cherry main 63cb047c` => 0 unique / 1 equivalent patch; `backend/test/postgres-restore-owner-acl.test.js` EXISTS on main; `OPSC_BACKUP_ACL_MODE` present in 5 main files vs 2 on branch; sampled added lines 40/40 present verbatim on main.
* Content-presence probe: 40 of 40 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

No test executed for this branch in this batch. CI state on the branch head was not read (`UNVERIFIED`).

## 5. Classification

**FULLY_ON_MAIN**

## 6. Risk if merged as-is

Mass-refreshed manifest/hash files in the branch would overwrite newer main values if merged wholesale. Feature itself already on main.

## 7. Verdict

{
  "FULLY_ON_MAIN": "Nothing to harvest. The behaviour and its tests are already present on main; merging would either be a no-op or a regression of newer main content.",
  "PARTIALLY_ON_MAIN": "Part of the behaviour is on main; the residual delta must be re-derived against current main before it can be considered a candidate.",
  "MAIN_STRONGER": "The branch carries an older/weaker state of a capability that main has since advanced.",
  "BRANCH_UNIQUE_NOT_ON_MAIN": "A capability absent from main. Recorded as a candidate only — not promoted, not merged, not closed.",
  "DUPLICATE(135) / MAIN_STRONGER": "Same work as another branch in this batch, and weaker than main.",
  "DUPLICATE(134) / MAIN_STRONGER": "Same work as another branch in this batch, and weaker than main.",
  "UNVERIFIED": "Diff exists but supersession cannot be proven from git objects alone; no test was executed to decide it."
}[CLS[n].split(" / ")[0] if CLS[n].split(" / ")[0] in ("FULLY_ON_MAIN","PARTIALLY_ON_MAIN","MAIN_STRONGER","BRANCH_UNIQUE_NOT_ON_MAIN","UNVERIFIED") else CLS[n]]

## 8. References

* Diff: `git diff main...63cb047c98551fed7c2148edcdf74f4facc52bee`
* Patch equivalence: `git cherry main 63cb047c98551fed7c2148edcdf74f4facc52bee`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
