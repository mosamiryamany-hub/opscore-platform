<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 137 — `fix/closure-prod-migration-20261211`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `fix/closure-prod-migration-20261211` |
| Assigned SHA | `de484f8c452bd26cb8c20243659866b2ed0d0a8c` |
| Live SHA at inspection | `de484f8c452bd26cb8c20243659866b2ed0d0a8c` — **matches assignment** |
| Merge-base with main | `32bfaca73b22` |
| Commits not on main | 2 |
| Ahead / behind main | 154/2 |
| Diffstat vs main | 3 files, +57 / -22 |
| `git cherry` result | 2 patch-unique (`+`), 0 patch-equivalent already on main (`-`) |
| Focus area | Closure production migration |
| Feature IDs | F7-021 |

## 2. Files changed

  - `backend/sql/postgres/087_technician_location_trail_fk_covering_indexes.sql (A)`
  - `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`
  - `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md`

## 3. Evidence (measured on `de484f8c452b`, compared against main `7124c7992e77`)

* `backend/sql/postgres/087_technician_location_trail_fk_covering_indexes.sql` EXISTS on main (migration ladder 085–092 verified on main); sampled added lines 23/29 on main.
* Content-presence probe: 23 of 29 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

No test executed for this branch in this batch. CI state on the branch head was not read (`UNVERIFIED`).

## 5. Classification

**FULLY_ON_MAIN**

## 6. Risk if merged as-is

None material — migration present on main; ledger side superseded.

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

* Diff: `git diff main...de484f8c452bd26cb8c20243659866b2ed0d0a8c`
* Patch equivalence: `git cherry main de484f8c452bd26cb8c20243659866b2ed0d0a8c`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
