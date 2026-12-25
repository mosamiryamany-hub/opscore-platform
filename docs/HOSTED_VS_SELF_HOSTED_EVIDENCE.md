# Hosted vs self-hosted evidence (item 219)

| Concern | Hosted (Vercel + Neon) | Self-hosted (Compose) |
|---------|------------------------|-------------------------|
| Runtime proof | Deployment ID, `/api/verify/release`, production hold | `install.sh`, Docker acceptance, `/api/health` on Caddy |
| Database | Neon project/branch, PITR window (plan-limited) | Volume `opscore-postgres-data`, pg_dump/pg_restore, WAL archive optional |
| Secrets | GitHub Environments `production` / `production-neon` | `.env.self-hosted` mode 0600, preflight rejects Vercel/Neon tokens |
| CI binding | `vercel-deploy.yml` + release identity | `self-hosted-compose-fresh-db-acceptance`, local acceptance scripts |

Do not mix hosted deployment IDs into self-hosted acceptance reports, or Compose volume hashes into Vercel promotion evidence.
