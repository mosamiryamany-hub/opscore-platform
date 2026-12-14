# Branch 170 — fix/ci-base-ref-for-closure-inventory-20261210

- **Live head:** `72b2e15924c8bd0e645882faee9f43879d71e5bf` (inventory prefix matches)
- **Main:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/behind:** 2 / 189; **merge base:** `846bbe146e13d0824560913c87687261e115527b`
- **Files (2):** `.github/workflows/opscore-ci.yml`; `.github/workflows/vercel-deploy.yml`.

## Finding

This is a workflow-only correction supplying a merge-base/base reference to release regression checks. Main contains later workflow evolution and broader current release checks; the historical workflow snapshot is not a safe replacement.

**Classification:** `MAIN_STRONGER` / `NO_ADDITIONAL_VALUE` as a transplant candidate.

**CI:** OpsCore CI, Vercel, Closure Security/Observability, and CodeQL SUCCESS for the exact head. Local workflow validation was not run.
