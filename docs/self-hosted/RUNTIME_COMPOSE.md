# OpsCore Self-Hosted Runtime (Docker Compose)

This guide describes the buyer-controlled, single-host Compose path shipped with this source package. It is not a Production certification and does not replace the separately managed Vercel/Neon path.

## Requirements

- Linux host with Docker Engine 24+ and Docker Compose v2.
- Permission to create Docker bridge networks and named volumes (the Docker daemon needs the host's normal network-administration capabilities).
- `openssl`, `curl`, and a supported Docker build environment.
- A DNS name and publicly trusted TLS path for a non-localhost deployment. The bundled Caddy development certificate is only for localhost evaluation.

## Install

Run from the repository root:

```sh
./install.sh
```

On first run the installer copies `docs/env.self-hosted.example` to `backend/.env.self-hosted`, generates independent secrets and local PostgreSQL TLS material, validates the Compose secret boundary, then starts the database, migration job, application and Caddy. Keep `backend/.env.self-hosted` offline and mode 0600; it contains the database passwords and cryptographic keys needed for recovery. Do not commit it or share it in support tickets.

The installer deliberately fails closed until the local migration target is explicitly confirmed in `backend/.env.self-hosted`:

- `OPSC_MIGRATION_TARGET_CLASS=self-hosted`
- `OPSC_MIGRATION_ALLOW_SELF_HOSTED=1`
- `OPSC_MIGRATION_EXPECTED_HOST=db` and `OPSC_MIGRATION_CONFIRM_HOST=db`
- `OPSC_MIGRATION_EXPECTED_DATABASE=opscore` and `OPSC_MIGRATION_CONFIRM_DATABASE=opscore`

The expected database must match `POSTGRES_DB` if you change its default. Review the exact host and database before enabling the migration gate. Never copy these self-hosted confirmations into a Neon or other Production environment.

## PostgreSQL migration-role model

The Compose database init script creates separate roles:

- `postgres`: bootstrap-only database administrator; never used by the app.
- `opscore_migrator`: LOGIN, NOSUPERUSER, NOCREATEDB, NOCREATEROLE, NOBYPASSRLS, NOINHERIT.
- `neondb_owner`: NOLOGIN, NOSUPERUSER, NOCREATEDB, CREATEROLE, BYPASSRLS, INHERIT. It is the compatibility owner used only during migration.
- `opscore_runtime` and `opscore_worker`: separate least-privilege service logins; neither receives elevated-role membership.

The init script grants `neondb_owner` to `opscore_migrator` with `INHERIT FALSE, SET TRUE`. The migration process authenticates as `opscore_migrator`, proves that it can `SET ROLE`, and then runs the historical migration chain as `neondb_owner`. It also provisions `opscore_auth_definer` and the explicit owner membership required by migrations 063/082.

This elevated compatibility-owner arrangement is scoped to the isolated self-hosted database. Do not grant these memberships to the application runtime, do not make the migrator a superuser, and do not reproduce this grant on a managed Neon Production database without a separate owner-approved privilege review. A manually-created database that lacks this role contract is not equivalent to the Compose-initialized environment and may fail closed with a role or membership error.

## Inspect and operate

```sh
cd backend
docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml ps
docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml logs --no-color --tail=200 migrate db app caddy
```

The installer waits for the app health endpoint. The default production hold remains enabled; a healthy process is not proof that a commercial Production release has been certified. Create the first real organization only after reviewing the deployment and security configuration:

```sh
docker compose --env-file .env.self-hosted -f docker-compose.self-hosted.yml exec app node scripts/bootstrap.js
```

Do not seed demo data into a customer database.

## Backup, restore and recovery

From the repository root:

```sh
./install.sh --backup
./install.sh --restore backend/backups/FILE.bundle.aesgcm --yes
./install.sh --recover-restore
```

Restore and wipe operations are destructive. Verify the selected archive and database target before confirming. Keep the encryption key and the backup archive in separate secure locations. Test restores on a disposable environment before relying on them for disaster recovery.

## Scope and qualification

- This Compose path is the included buyer-controlled deployment option; the source tree also contains Vercel configuration and a direct Node backend path.
- The presence of configuration is not a claim that every hosting provider is supported or Production-qualified.
- A real Docker-host acceptance run, PostgreSQL migration receipt, backup/restore drill and buyer-domain TLS verification are required before declaring a buyer installation fully qualified.
- Mobile source is included in the delivery tree, but Android/iOS release builds and store signing require their own platform-specific toolchains and credentials.
