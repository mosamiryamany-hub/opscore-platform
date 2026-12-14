<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 131 — `fix/ci-neon-demo-explicit-approval`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `fix/ci-neon-demo-explicit-approval` |
| Assigned SHA | `51d6350ea0a2043c8d32ca63a4255be011610f66` |
| Live SHA at inspection | `51d6350ea0a2043c8d32ca63a4255be011610f66` — **matches assignment** |
| Merge-base with main | `8045015f335a` |
| Commits not on main | 4 |
| Ahead / behind main | 567/4 |
| Diffstat vs main | 3 files, +90 / -3 |
| `git cherry` result | 4 patch-unique (`+`), 0 patch-equivalent already on main (`-`) |
| Focus area | Neon demo explicit approval |
| Feature IDs | F7-015 |

## 2. Files changed

  - `3 CI workflow files (+90/-3)`

## 3. Evidence (measured on `51d6350ea0a2`, compared against main `7124c7992e77`)

* 4 commits, +90/-3, 3 workflow files; sampled added lines 33/40 present on main; the explicit-approval gate itself not isolated to a single main location.
* Content-presence probe: 33 of 40 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

No test executed for this branch in this batch. CI state on the branch head was not read (`UNVERIFIED`).

## 5. Classification

**PARTIALLY_ON_MAIN**

## 6. Risk if merged as-is

Only 33/40 sampled lines on main; the explicit-approval guard must be re-verified on main before declaring parity.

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

* Diff: `git diff main...51d6350ea0a2043c8d32ca63a4255be011610f66`
* Patch equivalence: `git cherry main 51d6350ea0a2043c8d32ca63a4255be011610f66`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
