# BRANCH_088_REPORT — closure-dast-20261211

- **Branch:** `closure-dast-20261211`
- **Specified SHA (mandate):** `1560b9ece96712393bfd455c659722b4692807c6`
- **Live SHA (verified this round):** `1560b9ece96712393bfd455c659722b4692807c6` — match: **YES**
- **Ancestor of main:** False · **ahead:** 1 · **behind:** 149 · **git-cherry unique patch-ids (+):** 0 (equivalent: 1)
- **Files changed (main...branch):** 3 — identical to main: 2 · differs: 1 · only-on-branch: 0
- **Classification:** **FULLY_ON_MAIN**
- **Harvest note:** dast-baseline.yml على main (نسخة نهائية مطورة)؛ 2 من 3 ملفاته مطابق لـmain.

## Commits (main..branch, oldest→newest as recorded)

- `1560b9ec|2026-12-11|ci(security): add an unauthenticated OWASP ZAP baseline DAST scan (item 196)`

## Files (name-status + per-file content parity vs main)

- `A` `.github/workflows/dast-baseline.yml` → **DIFFERS_FROM_MAIN**
- `A` `.zap/.keep` → **IDENTICAL_TO_MAIN**
- `A` `.zap/rules.tsv` → **IDENTICAL_TO_MAIN**

## Evidence

- Measured on a local clone of `mosamiryamany-hub/opscore-platform` against reference main `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (live-verified via `git ls-remote`; zero drift from the mandated baseline).
- Classification derives from `git merge-base --is-ancestor` + `git rev-list --count` both directions + `git cherry` patch-id uniqueness + per-file blob comparison — not from branch names or commit counts.
- Generated 2026-12-14.
- View: https://github.com/mosamiryamany-hub/opscore-platform/blob/harvest/docs/branch-harvest/batch-005/BRANCH_088_REPORT.md
