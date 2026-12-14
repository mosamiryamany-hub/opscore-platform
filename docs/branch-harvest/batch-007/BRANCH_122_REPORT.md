<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 122 — `feat/self-hosted-signed-context-mainline-20261214`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `feat/self-hosted-signed-context-mainline-20261214` |
| Assigned SHA | `f485e75e065ebd67a3c9929d7384edbff8cc3435` |
| Live SHA at inspection | `f485e75e065ebd67a3c9929d7384edbff8cc3435` — **matches assignment** |
| Merge-base with main | `e96ccbdc5a99` |
| Commits not on main | 10 |
| Ahead / behind main | 1/10 |
| Diffstat vs main | 8 files, +167 / -16 |
| `git cherry` result | 10 patch-unique (`+`), 0 patch-equivalent already on main (`-`) |
| Focus area | Self-hosted signed context on mainline |
| Feature IDs | F7-003,F7-004 |

## 2. Files changed

  - `backend/.env.example`
  - `backend/src/bootstrap-policy.js`
  - `backend/src/server.js`
  - `backend/src/signed-context-readiness.js (A)`
  - `backend/src/signed-tenant-context-policy.js`
  - `backend/test/bootstrap-security-policy.test.js`
  - `backend/test/signed-context-readiness.test.js (A)`
  - `backend/test/signed-tenant-context-policy.test.js`

## 3. Evidence (measured on `f485e75e065e`, compared against main `7124c7992e77`)

* `git cherry` => 10/10 unique patches; `backend/src/signed-context-readiness.js` NOT on main; sampled added lines 3/40 present on main; `OPSC_RELEASE_PROOF_MODE` in 5 main files vs 12 on branch; branch only 1 commit behind main.
* Content-presence probe: 3 of 40 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

`node --test backend/test/signed-context-readiness.test.js` => 3/3 pass

## 5. Classification

**BRANCH_UNIQUE_NOT_ON_MAIN / PARTIALLY_ON_MAIN**

## 6. Risk if merged as-is

Only 1 commit behind main (fresh). Risk is integration surface: signed-tenant-context-policy.js and server.js are hot paths; needs full release-regression run before any integration.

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

* Diff: `git diff main...f485e75e065ebd67a3c9929d7384edbff8cc3435`
* Patch equivalence: `git cherry main f485e75e065ebd67a3c9929d7384edbff8cc3435`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
