# BRANCH_089_REPORT — closure-dast-fix-20261211

- **Branch:** `closure-dast-fix-20261211`
- **Specified SHA (mandate):** `89ff3acc789e496c52482af8543b2d908c33976a`
- **Live SHA (verified this round):** `89ff3acc789e496c52482af8543b2d908c33976a` — match: **YES**
- **Ancestor of main:** False · **ahead:** 1 · **behind:** 148 · **git-cherry unique patch-ids (+):** 0 (equivalent: 1)
- **Files changed (main...branch):** 1 — identical to main: 0 · differs: 1 · only-on-branch: 0
- **Classification:** **FULLY_ON_MAIN**
- **Harvest note:** إصلاح واحد (تشغيل ZAP من الحاوية) — ممتص في نسخة main الأحدث.

## Commits (main..branch, oldest→newest as recorded)

- `89ff3acc|2026-12-11|ci(security): run ZAP from the container image instead of the marketplace action`

## Files (name-status + per-file content parity vs main)

- `M` `.github/workflows/dast-baseline.yml` → **DIFFERS_FROM_MAIN**

## Evidence

- Measured on a local clone of `mosamiryamany-hub/opscore-platform` against reference main `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (live-verified via `git ls-remote`; zero drift from the mandated baseline).
- Classification derives from `git merge-base --is-ancestor` + `git rev-list --count` both directions + `git cherry` patch-id uniqueness + per-file blob comparison — not from branch names or commit counts.
- Generated 2026-12-14.
- View: https://github.com/mosamiryamany-hub/opscore-platform/blob/harvest/docs/branch-harvest/batch-005/BRANCH_089_REPORT.md
