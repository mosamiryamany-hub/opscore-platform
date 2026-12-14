# BRANCH_090_REPORT — closure-dast-perm-20261211

- **Branch:** `closure-dast-perm-20261211`
- **Specified SHA (mandate):** `e247e2784dcafec0b863c13d432c59966d637c00`
- **Live SHA (verified this round):** `e247e2784dcafec0b863c13d432c59966d637c00` — match: **YES**
- **Ancestor of main:** False · **ahead:** 4 · **behind:** 139 · **git-cherry unique patch-ids (+):** 0 (equivalent: 1)
- **Files changed (main...branch):** 1 — identical to main: 0 · differs: 1 · only-on-branch: 0
- **Classification:** **FULLY_ON_MAIN**
- **Harvest note:** إصلاح أذونات workspace — ممتص في نسخة main الأحدث.

## Commits (main..branch, oldest→newest as recorded)

- `e247e278|2026-12-11|Merge branch 'main' into closure-dast-perm-20261211`
- `f86b4fda|2026-12-11|Merge branch 'main' into closure-dast-perm-20261211`
- `4c4700c3|2026-12-11|Merge branch 'main' into closure-dast-perm-20261211`
- `fb9bf96a|2026-12-11|ci(security): let the ZAP container write its reports into the workspace`

## Files (name-status + per-file content parity vs main)

- `M` `.github/workflows/dast-baseline.yml` → **DIFFERS_FROM_MAIN**

## Evidence

- Measured on a local clone of `mosamiryamany-hub/opscore-platform` against reference main `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (live-verified via `git ls-remote`; zero drift from the mandated baseline).
- Classification derives from `git merge-base --is-ancestor` + `git rev-list --count` both directions + `git cherry` patch-id uniqueness + per-file blob comparison — not from branch names or commit counts.
- Generated 2026-12-14.
- View: https://github.com/mosamiryamany-hub/opscore-platform/blob/harvest/docs/branch-harvest/batch-005/BRANCH_090_REPORT.md
