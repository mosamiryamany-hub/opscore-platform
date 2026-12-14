<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 127 — `fix/b2-acceptance-versioning-and-licenses-redos-20261212`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `fix/b2-acceptance-versioning-and-licenses-redos-20261212` |
| Assigned SHA | `d9bc8a05edc4b272ce5fd074865a62649963632e` |
| Live SHA at inspection | `d9bc8a05edc4b272ce5fd074865a62649963632e` — **matches assignment** |
| Merge-base with main | `a79ece461d48` |
| Commits not on main | 2 |
| Ahead / behind main | 64/2 |
| Diffstat vs main | 3 files, +75 / -2 |
| `git cherry` result | 2 patch-unique (`+`), 0 patch-equivalent already on main (`-`) |
| Focus area | B2 versioning + license matcher ReDoS |
| Feature IDs | F7-011 |

## 2. Files changed

  - `.github/workflows/opsc-b2-credentials-acceptance.yml`
  - `scripts/__tests__/license-file-pattern.test.mjs (A)`
  - `scripts/generate-third-party-licenses.js`

## 3. Evidence (measured on `d9bc8a05edc4`, compared against main `7124c7992e77`)

* `scripts/__tests__/license-file-pattern.test.mjs` EXISTS on main and main references it; sampled added lines 32/39 on main; test executed on branch checkout: 5/5 pass.
* Content-presence probe: 32 of 39 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

`node --test scripts/__tests__/license-file-pattern.test.mjs` => 5/5 pass

## 5. Classification

**FULLY_ON_MAIN**

## 6. Risk if merged as-is

ReDoS fix is already on main; the branch additionally mutates a B2 acceptance workflow that main has since replaced.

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

* Diff: `git diff main...d9bc8a05edc4b272ce5fd074865a62649963632e`
* Patch equivalence: `git cherry main d9bc8a05edc4b272ce5fd074865a62649963632e`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
