<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 125 — `fix/a11y-browser-audit-violations-2026-11-30`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `fix/a11y-browser-audit-violations-2026-11-30` |
| Assigned SHA | `50fa767cf0588c19db7728ba162c2a4a9635cc7b` |
| Live SHA at inspection | `50fa767cf0588c19db7728ba162c2a4a9635cc7b` — **matches assignment** |
| Merge-base with main | `54023cd9ec46` |
| Commits not on main | 5 |
| Ahead / behind main | 578/5 |
| Diffstat vs main | 6 files, +108 / -14 |
| `git cherry` result | 5 patch-unique (`+`), 0 patch-equivalent already on main (`-`) |
| Focus area | Browser accessibility audit violations |
| Feature IDs | F7-009 |

## 2. Files changed

  - `backend/scripts/ui-browser-audit.js`
  - `backend/test/ui-browser-accessibility-policy.test.js (A)`
  - `backend/web/contact-center.html`
  - `backend/web/control-rooms.html`
  - `backend/web/fabric-core.js`
  - `backend/web/verify/database.html`

## 3. Evidence (measured on `50fa767cf058`, compared against main `7124c7992e77`)

* sampled added lines 40/40 present on main; `backend/test/ui-browser-accessibility-policy.test.js` EXISTS on main; `Command navigation` literal present in 2 main files; test executed on branch checkout: 5/5 pass.
* Content-presence probe: 40 of 40 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

`node --test backend/test/ui-browser-accessibility-policy.test.js` on branch worktree => # tests 5 / # pass 5 / # fail 0

## 5. Classification

**FULLY_ON_MAIN**

## 6. Risk if merged as-is

None material — the same change is on main; branch additionally carries a duplicated policy test.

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

* Diff: `git diff main...50fa767cf0588c19db7728ba162c2a4a9635cc7b`
* Patch equivalence: `git cherry main 50fa767cf0588c19db7728ba162c2a4a9635cc7b`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
