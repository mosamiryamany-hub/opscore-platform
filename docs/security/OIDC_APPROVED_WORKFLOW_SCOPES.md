# Approved OIDC (`id-token: write`) workflow scopes

Status: **ENFORCED BY TEST** (`backend/test/vercel-deploy-oidc-scope.test.js`).

## Policy

1. `id-token: write` is **never** granted at workflow level. The only workflow-level
   permission in `.github/workflows/vercel-deploy.yml` is `contents: read`.
2. A job may request `id-token: write` only if it appears in the allowlist below.
3. Every other job must be unable to obtain a GitHub OIDC token: it either declares
   no `permissions:` block (so it inherits `contents: read`) or declares an explicit
   block without `id-token`.
4. Adding a third job with `id-token: write` requires updating this file **and** the
   allowlist inside the test in the same commit; the test fails otherwise.

## Allowlist

| Workflow | Job | Why the OIDC token is required |
| --- | --- | --- |
| `.github/workflows/vercel-deploy.yml` | `deploy` | Obtains `VERCEL_TRUSTED_OIDC_TOKEN` to prove deployment identity to Vercel for the staged candidate, the `vercel promote` step, and the public-domain verification step. Without it the release proof cannot bind a deployment to a commit. |
| `.github/workflows/vercel-deploy.yml` | `release-sigstore-pr-acceptance` | Keyless Cosign signing/verification of the release archive against Sigstore Fulcio and Rekor. Keyless signing is only possible with a workload identity token. |

## Environment protection (same gate)

Deployments to `production` and `production-backup` must carry both
`required_reviewers` (at least one reviewer) and `branch_policy` restricted to
`main`. The environment state is verified with the GitHub REST API and recorded in
`docs/baseline/closure/SECTION_2_STATUS_2026-12-05.md`.
