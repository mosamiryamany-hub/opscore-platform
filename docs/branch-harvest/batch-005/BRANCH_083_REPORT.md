# BRANCH_083_REPORT — closure/team-4-container-hardening

- **Branch:** `closure/team-4-container-hardening`
- **Specified SHA (mandate):** `82e24ddf2e26a4fe4286b95ebb1ed019faf3b35c`
- **Live SHA (verified this round):** `82e24ddf2e26a4fe4286b95ebb1ed019faf3b35c` — match: **YES**
- **Ancestor of main:** False · **ahead:** 4 · **behind:** 138 · **git-cherry unique patch-ids (+):** 3 (equivalent: 0)
- **Files changed (main...branch):** 3 — identical to main: 1 · differs: 2 · only-on-branch: 0
- **Classification:** **PARTIALLY_ON_MAIN**
- **Harvest note:** تصلب Dockerfile (إزالة npm المضمن والمعرض للـCVE) + سجل استثناءات CVE المؤرخ. كلا الملفين على main بنسخ أحدث (البند 195 CLOSED). خطوة التصلب داخل Dockerfile تستحق فحص نقطة واحدة قبل أي تقاعد.

## Commits (main..branch, oldest→newest as recorded)

- `82e24ddf|2026-12-11|Merge branch 'main' into closure/team-4-container-hardening`
- `d03c66f9|2026-12-11|docs(team-4): record the before/after container scan numbers`
- `cda3d3a4|2026-12-11|security(containers): drop the cross-spawn exception now that the fix removed the CVE`
- `0251625c|2026-12-11|build(security): apply Debian fixes and drop the vulnerable bundled npm in the runtime base`

## Files (name-status + per-file content parity vs main)

- `M` `backend/docker/Dockerfile` → **DIFFERS_FROM_MAIN**
- `A` `docs/closure/team-4/CONTAINER_SCAN_AFTER_HARDENING.md` → **IDENTICAL_TO_MAIN**
- `M` `ops/security/container-vuln-exceptions.json` → **DIFFERS_FROM_MAIN**

## Evidence

- Measured on a local clone of `mosamiryamany-hub/opscore-platform` against reference main `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (live-verified via `git ls-remote`; zero drift from the mandated baseline).
- Classification derives from `git merge-base --is-ancestor` + `git rev-list --count` both directions + `git cherry` patch-id uniqueness + per-file blob comparison — not from branch names or commit counts.
- Generated 2026-12-14.
- View: https://github.com/mosamiryamany-hub/opscore-platform/blob/harvest/docs/branch-harvest/batch-005/BRANCH_083_REPORT.md
