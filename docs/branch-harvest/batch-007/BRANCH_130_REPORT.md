<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 130 — `fix/ci-base-ref-for-closure-inventory-20261210`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `fix/ci-base-ref-for-closure-inventory-20261210` |
| Assigned SHA | `72b2e15924c8bd0e645882faee9f43879d71e5bf` |
| Live SHA at inspection | `72b2e15924c8bd0e645882faee9f43879d71e5bf` — **matches assignment** |
| Merge-base with main | `846bbe146e13` |
| Commits not on main | 2 |
| Ahead / behind main | 189/2 |
| Diffstat vs main | 2 files, +4 / -0 |
| `git cherry` result | 2 patch-unique (`+`), 0 patch-equivalent already on main (`-`) |
| Focus area | CI base ref for closure inventory |
| Feature IDs | F7-014 |

## 2. Files changed

  - `.github/workflows/opscore-ci.yml`
  - `1 further CI definition (+4 lines total)`

## 3. Evidence (measured on `72b2e15924c8`, compared against main `7124c7992e77`)

* 2 files, +4 lines; sampled added lines 2/2 present on main; `OPSC_BASE_REF` literal in 7 main files vs 5 on branch.
* Content-presence probe: 2 of 2 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

No test executed for this branch in this batch. CI state on the branch head was not read (`UNVERIFIED`).

## 5. Classification

**FULLY_ON_MAIN**

## 6. Risk if merged as-is

None material — +4 lines already on main.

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

* Diff: `git diff main...72b2e15924c8bd0e645882faee9f43879d71e5bf`
* Patch equivalence: `git cherry main 72b2e15924c8bd0e645882faee9f43879d71e5bf`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
