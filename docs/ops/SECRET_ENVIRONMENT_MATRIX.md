# Secret / Environment matrix (OpsCore)

**Generated for PR security closure — no secret values.**

## Rule
Jobs that need `NEON_API_KEY` MUST declare a protected `environment`.  
Repository-level `NEON_API_KEY` is a **bypass** for any job that does not bind an environment (GitHub falls through to repo secrets).

## Environments
| Environment | Purpose | Required secret names |
|-------------|---------|------------------------|
| `production-neon` | Production Neon API, migrations, PITR probe, isolation evidence | `NEON_API_KEY` |
| `preview-acceptance` | Preview/Demo Neon + preview HMAC rotation | `NEON_API_KEY`, `VERCEL_TOKEN`, `VERCEL_PROJECT_ID` (rotation only) |
| `admin-cleanup` | Destructive branch/snapshot hygiene only | `NEON_API_KEY` |
| `production` | Vercel production deploy + production HMAC rotation | existing production secrets; `NEON_API_KEY` only if job needs Neon |
| `production-backup` | Encrypted backup to B2 | backup/B2 secrets (not Neon API unless added) |

## Workflow binding (post-fix)
| Workflow | Environment |
|----------|-------------|
| `rotate-preview-tenant-hmac.yml` | `preview-acceptance` (not production-neon) |
| `preview-synthetic-accounts-and-proof.yml` | `preview-acceptance` |
| `apply-preview-migrations.yml` | `preview-acceptance` |
| `opscore-customer-demo-neon-migrations.yml` | `preview-acceptance` |
| `digital-twin-postgres-live.yml` → `production-neon-pitr-history-probe` | `production-neon` |
| `ops-neon-primary-snapshot.yml` | `production-neon` |
| `ops-delete-named-neon-branches.yml` | `admin-cleanup` |
| Production migrations / isolation / diagnose | `production-neon` |

## Closure checklist
1. Populate environment secrets listed above (names only in docs).
2. Confirm each consumer job has `environment:`.
3. Remove **repository** `NEON_API_KEY` only after all consumers are environment-bound and env secrets are set.
4. Keep Vercel tokens out of `admin-cleanup` unless required.
