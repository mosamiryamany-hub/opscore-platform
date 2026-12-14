# BRANCH_087_REPORT — closure-container-scan-20261211

- **Branch:** `closure-container-scan-20261211`
- **Specified SHA (mandate):** `827c35ea0bee603dc3dfda4a525d295003c78a57`
- **Live SHA (verified this round):** `827c35ea0bee603dc3dfda4a525d295003c78a57` — match: **YES**
- **Ancestor of main:** False · **ahead:** 4 · **behind:** 146 · **git-cherry unique patch-ids (+):** 4 (equivalent: 0)
- **Files changed (main...branch):** 4 — identical to main: 0 · differs: 4 · only-on-branch: 0
- **Classification:** **FULLY_ON_MAIN**
- **Harvest note:** workflow الفحص + سجل الاستثناءات على main؛ فروق الـledger فيه حالات وسيطة أقدم — مكرر/متجاوز.

## Commits (main..branch, oldest→newest as recorded)

- `827c35ea|2026-12-11|docs(closure): record the container scan results for item 195 (still partial)`
- `5fa4e200|2026-12-11|ci(security): honour a dated container CVE exception register`
- `192509ea|2026-12-11|ci(security): scan images with the pinned trivy container instead of the action`
- `736bd700|2026-12-11|ci(security): container vulnerability scan for the self-hosted images (item 195)`

## Files (name-status + per-file content parity vs main)

- `A` `.github/workflows/container-vulnerability-scan.yml` → **DIFFERS_FROM_MAIN**
- `M` `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` → **DIFFERS_FROM_MAIN**
- `M` `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md` → **DIFFERS_FROM_MAIN**
- `A` `ops/security/container-vuln-exceptions.json` → **DIFFERS_FROM_MAIN**

## Evidence

- Measured on a local clone of `mosamiryamany-hub/opscore-platform` against reference main `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (live-verified via `git ls-remote`; zero drift from the mandated baseline).
- Classification derives from `git merge-base --is-ancestor` + `git rev-list --count` both directions + `git cherry` patch-id uniqueness + per-file blob comparison — not from branch names or commit counts.
- Generated 2026-12-14.
- View: https://github.com/mosamiryamany-hub/opscore-platform/blob/harvest/docs/branch-harvest/batch-005/BRANCH_087_REPORT.md
