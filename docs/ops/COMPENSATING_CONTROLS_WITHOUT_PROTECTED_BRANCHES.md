# Compensating controls when branch protection is limited (item 208)

If GitHub classic branch protection is unavailable, OpsCore relies on:

1. **Repository ruleset `protect-main`** — required status checks (`verify`, `vercel-contract-verify`, `isolated-postgres-rls-and-http-acceptance`).
2. **No direct production deploy on `push`** — production path is `workflow_dispatch` with `I_AUTHORIZE_PRODUCTION_DEPLOYMENT` and `OPSC_PRODUCTION_AUTODEPLOY_ENABLED`.
3. **Environment-scoped secrets** — `production-neon`, `production`, `preview-acceptance` (not repo-wide for mutation).
4. **Production hold** — `OPSC_PRODUCTION_HOLD` fail-closed traffic gate in application code.
5. **Neon prune denylist** — production/recovery/migration branch names cannot be deleted by ephemeral prune workflows.

These compensate for missing classic “protected branch” UI; they do not replace organizational access control on the GitHub org.
