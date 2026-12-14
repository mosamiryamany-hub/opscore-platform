<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 132 — `fix/closure-forward-repair-sbom`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `fix/closure-forward-repair-sbom` |
| Assigned SHA | `53759e2f30527e57f92363fda33e3b70a67c43f5` |
| Live SHA at inspection | `53759e2f30527e57f92363fda33e3b70a67c43f5` — **matches assignment** |
| Merge-base with main | `01f531a410f1` |
| Commits not on main | 2 |
| Ahead / behind main | 552/2 |
| Diffstat vs main | 4 files, +546 / -515 |
| `git cherry` result | 2 patch-unique (`+`), 0 patch-equivalent already on main (`-`) |
| Focus area | Closure forward repair SBOM |
| Feature IDs | F7-016 |

## 2. Files changed

  - `backend/scripts/generate-production-acceptance-v1.js`
  - `docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json`
  - `docs/sbom/opscore-v0.11.62.cyclonedx.json`
  - `scripts/generate-sbom.js`

## 3. Evidence (measured on `53759e2f3052`, compared against main `7124c7992e77`)

* 4 files, +546/-515 (regenerated SBOM/license inventory); sampled added lines 18/20 on main; main carries a newer SBOM regeneration.
* Content-presence probe: 18 of 20 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

No test executed for this branch in this batch. CI state on the branch head was not read (`UNVERIFIED`).

## 5. Classification

**FULLY_ON_MAIN**

## 6. Risk if merged as-is

SBOM regeneration conflicts by design; merging this branch would roll main's SBOM backwards.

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

* Diff: `git diff main...53759e2f30527e57f92363fda33e3b70a67c43f5`
* Patch equivalence: `git cherry main 53759e2f30527e57f92363fda33e3b70a67c43f5`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
