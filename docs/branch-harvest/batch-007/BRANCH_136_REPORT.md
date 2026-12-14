<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 136 — `fix/closure-outbox-replay-20261211`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `fix/closure-outbox-replay-20261211` |
| Assigned SHA | `d8a5e040327183034aec0f41ea520d5cde193f73` |
| Live SHA at inspection | `d8a5e040327183034aec0f41ea520d5cde193f73` — **matches assignment** |
| Merge-base with main | `0510f43ac478` |
| Commits not on main | 1 |
| Ahead / behind main | 150/1 |
| Diffstat vs main | 5 files, +467 / -19 |
| `git cherry` result | 0 patch-unique (`+`), 1 patch-equivalent already on main (`-`) |
| Focus area | Closure outbox replay |
| Feature IDs | F7-020 |

## 2. Files changed

  - `backend/src/webhook-verify.js (A)`
  - `backend/test/outbox-atomicity.test.js (A)`
  - `backend/test/webhook-receiver-replay.test.js (A)`
  - `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`
  - `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md`

## 3. Evidence (measured on `d8a5e0403271`, compared against main `7124c7992e77`)

* `git cherry main d8a5e040` => 0 unique / 1 equivalent patch; `backend/src/webhook-verify.js` and `backend/test/outbox-atomicity.test.js` EXIST on main; sampled added lines 40/40 on main; test executed on branch checkout: 4/4 pass.
* Content-presence probe: 40 of 40 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

`node --test backend/test/outbox-atomicity.test.js` => 4/4 pass

## 5. Classification

**FULLY_ON_MAIN**

## 6. Risk if merged as-is

None material — equivalent patch already on main.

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

* Diff: `git diff main...d8a5e040327183034aec0f41ea520d5cde193f73`
* Patch equivalence: `git cherry main d8a5e040327183034aec0f41ea520d5cde193f73`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
