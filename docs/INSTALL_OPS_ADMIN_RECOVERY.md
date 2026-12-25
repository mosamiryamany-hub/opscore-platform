# Install, operations, admin recovery (item 236)

## Install (self-hosted)
1. Provision Docker 24+ and disk for Postgres + files volume.
2. Copy `docs/self-hosted/env.self-hosted.example` → `backend/.env.self-hosted` (0600).
3. Run `sh install.sh` (or documented compose up path) and wait for health gate.
4. Confirm `GET /api/health` through Caddy returns healthy.

## Day-2 operations
- Prefer `docker compose ... logs` and healthchecks before restarting Postgres.
- Backups: encrypted Postgres dump + paired attachment bundle (see Section 4/5 docs).
- Do not place `NEON_API_KEY` or `VERCEL_TOKEN` in self-hosted env (preflight rejects them).

## Admin recovery
1. Mark attachment legal hold before destructive purge when litigation applies.
2. Restore from last known-good dump **and** attachment volume/bundle.
3. Re-run migrations only with migrator role; never use superuser from app containers.
4. After restore, verify tenant isolation with a dual-org read of attachments and work orders.
