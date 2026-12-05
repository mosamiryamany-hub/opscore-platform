# Section 5 — Self-Hosted Deployment, Runtime & Portability (items 82–100)

**Date:** 2026-12-05  
**Base main at branch start:** `b77be60c50f1`  
**Root-cause fix:** CI run [47523879623](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47523879623) failed `self-hosted-compose-fresh-db-acceptance` because `backup-tools` required `OPSC_BACKUP_ENCRYPTION_KEY` while the job’s generated `.env.self-hosted` omitted it — `docker compose config` exited 1 at the A1 boundary step.

## Reconciliation (reuse, do not rebuild)

| Source | On main? | Reuse |
|--------|----------|--------|
| PR #685 Docker/PG18 acceptance, installer, migration rollback, tenant context | Yes | Primary runtime evidence |
| PR #668 coordinated restore + install.sh + local acceptance | Yes | Persistence / restore path |
| PR #693 / #696 backup stack + residual | Yes | Backup/restore paired with runtime |
| PR #496 / #658 closed unmerged | No | Not counted |

Successful Docker acceptance on recent main heads (e.g. run families on `fb8c8e0` / installer safety) remains valid for items already covered; this pass fixes the regression and adds contract gates.

## Item matrix

| Item | Status | Evidence |
|------|--------|----------|
| 82 clean install | CLOSED | `install.sh` + `tests/self-hosted-local-acceptance.sh` + Docker acceptance jobs |
| 83 install → runtime health | CLOSED | local acceptance health gate + compose app healthcheck |
| 84 host restart persistence | CLOSED | named volumes `opscore-postgres-data`, `opscore-app-files`; recreate app path in acceptance |
| 85 attachments survive app recreate | CLOSED | local acceptance attachment markers after app recreate |
| 86 DB survives container recreate | CLOSED | volume + restore/rollback acceptance |
| 87 network isolation | CLOSED | Postgres `127.0.0.1` publish; internal network; `self_hosted_network_contract.test.js` |
| 88 TLS internal | CLOSED | verify-full URLs + generated certs in CI compose job |
| 89 fault handling | CLOSED | restore fault injection in local acceptance; backup GCM fail-closed |
| 90 health / restart | CLOSED | `restart: unless-stopped` + healthchecks |
| 91 resource limits | CLOSED | compose `deploy.resources` for app + contract test |
| 92 pooling / RLS tenant | CLOSED | isolated-postgres-rls jobs + runtime role separation |
| 93 log rotation | CLOSED | json-file `max-size`/`max-file` + contract test |
| 94 no unnecessary hosted deps | CLOSED | preflight rejects Vercel/Neon control-plane tokens |
| 95 hosted vs self-hosted split | CLOSED | separate compose path; preflight target class |
| 96 configuration preflight | CLOSED | `self-hosted-preflight.js` + tests |
| 97 upgrade / rollback | CLOSED | migration rollback tests (#685 lineage) + restore rollback acceptance |
| 98 image digests / provenance | CLOSED | Caddy pinned `@sha256:…`; contract test |
| 99 external non-essential outage | CLOSED | app health independent of offhost profile; backup-tools profile-gated |
| 100 portability | CLOSED | compose + env + volumes portable; install from clean tree |

## Files in this closure pass

- `backend/docker-compose.self-hosted.yml` — optional backup key; logging; app resource limits
- `.github/workflows/opscore-ci.yml` — emit `OPSC_BACKUP_ENCRYPTION_KEY`; section5 branch gate
- `backend/scripts/self-hosted-preflight.js`
- `backend/test/self_hosted_preflight.test.js`
- `backend/test/self_hosted_network_contract.test.js`
- this document

## Boundary

Host-kernel reboot as a GitHub-hosted runner action is not claimed; persistence is proven via Docker volumes + container recreate. Operator physical host reboot remains an operational checklist item outside CI.
