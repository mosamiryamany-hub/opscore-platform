# BRANCH_086_REPORT — closure/writable-evidence-191-167

- **Branch:** `closure/writable-evidence-191-167`
- **Specified SHA (mandate):** `369efaeb55ef7efd3bb2399f6b7ec73ed67e2059`
- **Live SHA (verified this round):** `369efaeb55ef7efd3bb2399f6b7ec73ed67e2059` — match: **YES**
- **Ancestor of main:** False · **ahead:** 1 · **behind:** 131 · **git-cherry unique patch-ids (+):** 0 (equivalent: 1)
- **Files changed (main...branch):** 4 — identical to main: 0 · differs: 4 · only-on-branch: 0
- **Classification:** **PARTIALLY_ON_MAIN**
- **Harvest note:** المولد generate-third-party-licenses.js على main؛ وجود THIRD_PARTY_LICENSES.txt/INDEX على main غير مؤكد (UNVERIFIED)؛ cherry=0 (ممتص).

## Commits (main..branch, oldest→newest as recorded)

- `369efaeb|2026-12-11|feat(closure): third-party licence bundle and demo reseed idempotency evidence (items 191, 167)`

## Files (name-status + per-file content parity vs main)

- `A` `.github/workflows/closure-evidence-2026-12-11.yml` → **DIFFERS_FROM_MAIN**
- `A` `docs/commercial/THIRD_PARTY_LICENSES.txt` → **DIFFERS_FROM_MAIN**
- `A` `docs/commercial/THIRD_PARTY_LICENSES_INDEX.json` → **DIFFERS_FROM_MAIN**
- `A` `scripts/generate-third-party-licenses.js` → **DIFFERS_FROM_MAIN**

## Evidence

- Measured on a local clone of `mosamiryamany-hub/opscore-platform` against reference main `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (live-verified via `git ls-remote`; zero drift from the mandated baseline).
- Classification derives from `git merge-base --is-ancestor` + `git rev-list --count` both directions + `git cherry` patch-id uniqueness + per-file blob comparison — not from branch names or commit counts.
- Generated 2026-12-14.
- View: https://github.com/mosamiryamany-hub/opscore-platform/blob/harvest/docs/branch-harvest/batch-005/BRANCH_086_REPORT.md
