# BRANCH_091_REPORT — closure-docker-restore-items-20261211

- **Branch:** `closure-docker-restore-items-20261211`
- **Specified SHA (mandate):** `0aed7246d96a8bdeb00432f25b79719747f3e401`
- **Live SHA (verified this round):** `0aed7246d96a8bdeb00432f25b79719747f3e401` — match: **YES**
- **Ancestor of main:** False · **ahead:** 1 · **behind:** 142 · **git-cherry unique patch-ids (+):** 0 (equivalent: 1)
- **Files changed (main...branch):** 2 — identical to main: 0 · differs: 2 · only-on-branch: 0
- **Classification:** **DUPLICATE**
- **Harvest note:** إغلاق 224/225 بحالة ledger أقدم — main يحمل الاثنين CLOSED بنسخ أحدث — مكرر.

## Commits (main..branch, oldest→newest as recorded)

- `0aed7246|2026-12-11|docs(closure): close items 224 and 225 on the executed Docker recreation and restore-fault runs`

## Files (name-status + per-file content parity vs main)

- `M` `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` → **DIFFERS_FROM_MAIN**
- `M` `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md` → **DIFFERS_FROM_MAIN**

## Evidence

- Measured on a local clone of `mosamiryamany-hub/opscore-platform` against reference main `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (live-verified via `git ls-remote`; zero drift from the mandated baseline).
- Classification derives from `git merge-base --is-ancestor` + `git rev-list --count` both directions + `git cherry` patch-id uniqueness + per-file blob comparison — not from branch names or commit counts.
- Generated 2026-12-14.
- View: https://github.com/mosamiryamany-hub/opscore-platform/blob/harvest/docs/branch-harvest/batch-005/BRANCH_091_REPORT.md
