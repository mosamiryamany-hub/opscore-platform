# BRANCH_095_REPORT — docs/close-224-225

- **Branch:** `docs/close-224-225`
- **Specified SHA (mandate):** `beb10d7602cb6b3604d3779c93508c8161f6bad2`
- **Live SHA (verified this round):** `beb10d7602cb6b3604d3779c93508c8161f6bad2` — match: **YES**
- **Ancestor of main:** False · **ahead:** 1 · **behind:** 142 · **git-cherry unique patch-ids (+):** 1 (equivalent: 0)
- **Files changed (main...branch):** 9 — identical to main: 0 · differs: 9 · only-on-branch: 0
- **Classification:** **DUPLICATE**
- **Harvest note:** إعادة إثبات 224/225 على رأس سابق — cherry+1 — مكرر (سبق تغطيته في دفعة سابقة).

## Commits (main..branch, oldest→newest as recorded)

- `beb10d76|2026-12-11|docs(closure): close 224 and 225 on acceptance runs at the current main head`

## Files (name-status + per-file content parity vs main)

- `M` `MASTER_UNIFIED_REMAINING_AUDIT.json` → **DIFFERS_FROM_MAIN**
- `M` `MASTER_UNIFIED_REMAINING_AUDIT.md` → **DIFFERS_FROM_MAIN**
- `M` `OPSCORE_EVIDENCE_INDEX.md` → **DIFFERS_FROM_MAIN**
- `M` `OPSCORE_EXCEPTION_REGISTER.md` → **DIFFERS_FROM_MAIN**
- `M` `OPSCORE_FINAL_CLOSURE_REPORT.json` → **DIFFERS_FROM_MAIN**
- `M` `OPSCORE_FINAL_CLOSURE_REPORT.md` → **DIFFERS_FROM_MAIN**
- `M` `OPSCORE_RELEASE_SIGNOFF.md` → **DIFFERS_FROM_MAIN**
- `M` `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` → **DIFFERS_FROM_MAIN**
- `M` `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md` → **DIFFERS_FROM_MAIN**

## Evidence

- Measured on a local clone of `mosamiryamany-hub/opscore-platform` against reference main `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (live-verified via `git ls-remote`; zero drift from the mandated baseline).
- Classification derives from `git merge-base --is-ancestor` + `git rev-list --count` both directions + `git cherry` patch-id uniqueness + per-file blob comparison — not from branch names or commit counts.
- Generated 2026-12-14.
- View: https://github.com/mosamiryamany-hub/opscore-platform/blob/harvest/docs/branch-harvest/batch-005/BRANCH_095_REPORT.md
