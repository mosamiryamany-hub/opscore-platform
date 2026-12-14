<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 124 — `feat/turnkey-buyer-delivery-20261127`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `feat/turnkey-buyer-delivery-20261127` |
| Assigned SHA | `a894e87e9dce101c258415d4ae7d185f9fe63650` |
| Live SHA at inspection | `a894e87e9dce101c258415d4ae7d185f9fe63650` — **matches assignment** |
| Merge-base with main | `4df283b4182a` |
| Commits not on main | 90 |
| Ahead / behind main | 605/90 |
| Diffstat vs main | 22 files, +733 / -22 |
| `git cherry` result | 85 patch-unique (`+`), 3 patch-equivalent already on main (`-`) |
| Focus area | Turnkey buyer delivery |
| Feature IDs | F7-006,F7-007,F7-008 |

## 2. Files changed

  - `.github/workflows/opscore-ci.yml`
  - `backend/.env.example`
  - `backend/branding.config.json (A)`
  - `backend/package.json`
  - `backend/scripts/backup-postgres-encrypted.js (A)`
  - `backend/src/adapters/postgres.js`
  - `backend/src/bootstrap-policy.js`
  - `backend/src/branding-config.js (A)`
  - `backend/src/server.js`
  - `backend/src/signed-tenant-context-policy.js`
  - `backend/test/backup_postgres_encrypted.test.js (A)`
  - `backend/test/bootstrap-security-policy.test.js`

## 3. Evidence (measured on `a894e87e9dce`, compared against main `7124c7992e77`)

* 9 added files, 6 already on main, 3 not (`backend/test/postgres-ssl-config.test.js`, `docs/buyer-delivery/TURNKEY_IMPLEMENTATION_STATUS_20261127.md`, `docs/buyer-delivery/SECURITY_ROTATION_BLOCKERS_20261127.md`); sampled added lines 31/40 on main; 605 commits behind.
* Content-presence probe: 31 of 40 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

No test executed for this branch in this batch. CI state on the branch head was not read (`UNVERIFIED`).

## 5. Classification

**PARTIALLY_ON_MAIN**

## 6. Risk if merged as-is

605 commits behind; the 3 unique files include a postgres-ssl-config test that may describe an obsolete SSL contract. `scripts/backup-postgres-encrypted.js` is re-added (A) while main has its own evolved copy — merge would be destructive.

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

* Diff: `git diff main...a894e87e9dce101c258415d4ae7d185f9fe63650`
* Patch equivalence: `git cherry main a894e87e9dce101c258415d4ae7d185f9fe63650`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
