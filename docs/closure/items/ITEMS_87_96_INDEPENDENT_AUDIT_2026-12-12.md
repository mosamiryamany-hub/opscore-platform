# Independent audit — items 87–96 (2026-12-12)

**Main SHA under test:** `eb177681a83c98fa38bf2927053c7cef660460e6`  
**Auditor environment:** Node v24.15.0, OpenSSL available, **no Docker**, **no DATABASE_URL**  
**CI operational evidence:** OpsCore CI run `48950698783` · job `self-hosted-compose-fresh-db-acceptance` `150556939971` = **success** on the same main SHA (disposable Docker Compose on `ubuntu-24.04`).

## Method
1. Re-read ledger rows 87–96 on main.
2. Re-run unit/preflight/TLS generators locally; capture stdout and SHA-256.
3. Bind CI self-hosted compose job on the **merge SHA** (not an old branch).
4. Do **not** treat skipped live-PG tests as PASS.

## Per-item recommendation

| ID | Prior | Recommendation | Why |
|----|-------|----------------|-----|
| 87 | CLOSED | **CLOSED** | Compose binds PG to `127.0.0.1` + `opscore-internal`; CI started full stack with app→`db:5432` only. Residual: no logged probe from a non-loopback source in this audit host. |
| 88 | CLOSED | **CLOSED** | `generate-self-hosted-db-certs.sh` produced chain; `openssl verify -CAfile` = OK; SAN `DNS:db`; verify without CA fails (untrusted). CI stack uses `sslmode=verify-full`. |
| 89 | CLOSED | **PARTIAL** | No ENOSPC/DNS-down/DB-down **injection** executed in this audit or proven by a dedicated CI step on this SHA. Recovery/health paths exist but do not satisfy the original multi-fault matrix. |
| 90 | CLOSED | **CLOSED** | Compose healthchecks + `restart: unless-stopped`; CI job built/started stack and verified migration/roles/app (step 9–10 success). |
| 91 | CLOSED | **PARTIAL** | CPU/memory limits declared in compose and applied by CI engine; **no measured stress-to-limit** or connection-exhaustion run attached to this SHA. |
| 92 | CLOSED | **PARTIAL** | `pg-database-no-naked-pool` PASS (2). Live pool-poison suite: **3 skipped** (`OPSCORE_POOL_TEST_DATABASE_URL` unset). Not certified for concurrent pool reuse on this audit. |
| 93 | CLOSED | **CLOSED** | `json-file` `max-size 20m` / `max-file 5` in compose; applied when CI stack ran. |
| 94 | CLOSED | **CLOSED** | Preflight rejects Vercel/Neon control-plane secrets and `neon.tech` URLs (PASS). CI self-hosted env has no those tokens. |
| 95 | CLOSED | **CLOSED** | `env.self-hosted.example` + role-secret isolation tests; CI uses dedicated self-hosted env file distinct from hosted path. |
| 96 | CLOSED | **CLOSED** | Preflight FAIL without secrets/TLS; PASS with distinct secrets + TLS material; rejects hosted endpoints (19/19 related tests PASS). |

## Commands (audit host)

```text
git rev-parse HEAD
# → eb177681a83c98fa38bf2927053c7cef660460e6
bash backend/scripts/generate-self-hosted-db-certs.sh /tmp/.../tls-certs
openssl verify -CAfile .../postgres-ca.crt .../postgres-server.crt
node --test backend/test/self_hosted_preflight.test.js backend/test/items_87_96_self_hosted_runtime.test.js
node --test backend/test/postgres-tenant-pool-poison-isolation.test.js backend/test/pg-database-no-naked-pool.test.js
```

## Artifact hashes
See `ITEMS_87_96_MANIFEST.sha256` beside this file.

## Ledger action required
Demote **89, 91, 92** from CLOSED → PARTIAL with the residual notes above. Keep **87, 88, 90, 93, 94, 95, 96** CLOSED with this audit package bound to main SHA `eb17768`.
