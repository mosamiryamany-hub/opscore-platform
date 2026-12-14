<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Branch 126 — `fix/acceptance-neon-branch-binding-20261204`

## 1. Identity

| Field | Value |
|---|---|
| Branch | `fix/acceptance-neon-branch-binding-20261204` |
| Assigned SHA | `ba3e1cff99965cc1997fcff64cc6a90906726634` |
| Live SHA at inspection | `ba3e1cff99965cc1997fcff64cc6a90906726634` — **matches assignment** |
| Merge-base with main | `fd6e23cef2e0` |
| Commits not on main | 2 |
| Ahead / behind main | 519/2 |
| Diffstat vs main | 2 files, +14 / -2 |
| `git cherry` result | 2 patch-unique (`+`), 0 patch-equivalent already on main (`-`) |
| Focus area | Neon acceptance branch binding |
| Feature IDs | F7-010 |

## 2. Files changed

  - `.github/workflows/digital-twin-postgres-live.yml`
  - `.github/workflows/vercel-deploy.yml`

## 3. Evidence (measured on `ba3e1cff9996`, compared against main `7124c7992e77`)

* `preview_branch` literal present in 0 main files vs 2 on branch; both changed workflows still exist on main and have moved 519 commits forward, so the patch is not directly applicable as-is.
* Content-presence probe: 0 of 7 sampled added lines were found verbatim in the main tree (`git grep -F` against the main commit).

## 4. Tests

No test executed for this branch in this batch. CI state on the branch head was not read (`UNVERIFIED`).

## 5. Classification

**BRANCH_UNIQUE_NOT_ON_MAIN**

## 6. Risk if merged as-is

Patch targets workflows that changed materially on main; applying as-is may silently drop later hardening of the acceptance workflow.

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

* Diff: `git diff main...ba3e1cff99965cc1997fcff64cc6a90906726634`
* Patch equivalence: `git cherry main ba3e1cff99965cc1997fcff64cc6a90906726634`
* Overlap analysis: `DUPLICATES_AND_OVERLAPS.md`
* Evidence rows: `EVIDENCE_INDEX.md`
