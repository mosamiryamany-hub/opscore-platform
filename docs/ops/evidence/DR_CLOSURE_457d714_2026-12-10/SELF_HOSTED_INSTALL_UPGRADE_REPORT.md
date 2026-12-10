# Self-hosted install / upgrade report — SHA `457d714`

## 1. Clean install from source (executed)

`GITHUB_RUN_ID=dr457d714 bash tests/self-hosted-local-acceptance.sh` — copies the checkout to a temp dir, generates all role secrets, builds the Compose images from this source and runs `./install.sh` in an isolated Compose project.

```
[acceptance] B1-B3 install + health gate
[install] migrate container exited 0 (all migrations applied)
[install:6s] HEALTH_GATE_PASS after attempt 2
{"status":"healthy","version":"0.11.62","engine":"postgres","service":"opscore"}
[acceptance] PASS: real Compose install, health, pg_dump verification, staged restore, retained rollback DB, and data recovery
[acceptance] CLEANUP_PASS: disposable containers, volumes, and networks removed
```

Covered by this single run: install → environment/secret generation → PostgreSQL 18 + PostGIS + pgvector database → full migration ledger → service start → HTTPS health gate → backup → restore → rollback retention → fault-injected recovery → clean teardown.

- Secrets: `.env.self-hosted` generated with 32+ byte role passwords, Base64 32-byte `OPSC_BACKUP_ENCRYPTION_KEY`, 64-hex `OPSC_TOKEN_FP_KEY`; `install.sh` validates format and refuses placeholders.
- TLS: self-signed CA/server cert generated, `ssl=on` for PostgreSQL, Caddy serving the health endpoint over HTTPS on 443.
- Secret boundary: A1 check refuses any `env_file:` in the self-hosted Compose file so role passwords cannot reach every service.

## 2. Container recreation keeps data (executed)

`DR_ACCEPTANCE_PASS attachment hashes and files survive named-volume container recreation` — attachment files and their SHA-256 survive named-volume container removal/recreation.

## 3. Upgrade from the prior release (executed)

`raw/upgrade-path-acceptance.json` — disposable PostgreSQL 18.7 database, migrations 080–084 held out to reproduce the prior release:

```
priorRelease   migrationTip=079_forward_repair_security_definer_closure.sql, migrationRows=78
upgradedRelease migrationTip=084_transaction_only_signed_rls_context.sql,  migrationRows=84
preservedPriorReleaseData organizations/upgrade-preservation-fixture
status=PASS, productionTouched=false
```

**Defect found and fixed during this run:** `backend/scripts/postgres-upgrade-path-acceptance.js` declared `prior` with `const` inside a `try` block and read it after the block, so the script always died with `ReferenceError: prior is not defined` *after* the upgrade had already succeeded — it could never emit a PASS report. Fixed by hoisting the declaration; the run above is the post-fix execution.

## 4. Restore after a failed upgrade (executed)

See `DR_RESTORE_REPORT.md` §4: backup at 084 → injected partial 085 migration failure → restore into an isolated database → canonical export SHA-256 identical to baseline (`RESTORE_MATCH=TRUE`), failed-upgrade artifacts absent.

## 5. Not executed in this run

| Item | Status |
|---|---|
| Host reboot persistence | not executed (no reboot of the sandbox) |
| DB container recreation procedure | not executed (only app/files volume recreation) |
| Image upgrade + image rollback (release-to-release) | not executed; only the database upgrade path ran |
| CPU/memory/disk/connection limit stress | not executed; limits are declared in Compose only |
| Portability matrix across hosts | not executed |
| Runtime outage during non-critical external dependency failure | not executed |
