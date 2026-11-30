# WS-03 — Database Security Closure Status

Evidence-bound status. Every PASS cites a workflow run on a specific commit.
A gate is `PASS` only for the scope the cited run actually exercised; it is never
extended to production certification.

Pinned commit for this revision: `d50a6048a9cd16e7e5e3d219a530a854c349dd05`.

| Gate | Scope | Status | Evidence |
|---|---|---|---|
| A1 role secret isolation (compose) | self-hosted compose, resolved model | **REOPENED → see this branch** | PR #572 merged but its check greps YAML text and never inspects `env_file:`. A shared `env_file: .env.self-hosted` handed all four role passwords to `app`, `migrate` and `webhook-worker`. Fixed on `fix/ws03-a1-compose-secret-boundary-20261130` with `scripts/assert-compose-secret-boundary.js` over `docker compose config --format json`, negative fixtures and an `install.sh` guard. |
| A2 migrations on disposable PG18 | disposable PostgreSQL 18 cluster | PASS (CI scope) | OpsCore CI run 46382892550; isolated acceptance run 46382892591 |
| A3 runtime cannot read migration ledger | runtime role vs ledger table | PASS (partial scope) | `backend/test/migration-app-role-absent-semantics.test.js`, run 46382892550 |
| A4 RLS + signed tenant context | RLS policies + signed GUC rejection | PASS (tested scope) | run 46382892591 |
| A5 tenant isolation routes | 346 unauthorized / 101 foreign-id / 12 cross-tenant; 67/67 signed route coverage | PASS (tested scope) | run 46382892591 |
| A6 composite foreign keys | cross-tenant reference rejection | PASS | run 46382892591 |
| A7 SECURITY DEFINER / search_path | static audit of `sql/postgres` | **NOT COMPLETE** | `scripts/audit-security-definer.js` added; first run: 76 files, 29 SECURITY DEFINER definitions, 26 pinned, 3 requiring review (052, 056, 059). Report-only — no closure claimed. |

## What this document does NOT assert

- It does not certify production isolation. Production isolation requires a
  production acceptance artifact bound to the deployed commit.
- It does not certify recovery, GIS scale, mobile, or licensing.
- A `PASS (CI scope)` row means the named run exercised that behaviour on a
  disposable cluster. It is not a production attestation.

## A1 — why the previous closure was wrong

`backend/docker-compose.self-hosted.yml` at `d50a604` declared, on `migrate`,
`app` and `webhook-worker`:

```yaml
env_file:
  - ${OPSCORE_SELF_HOSTED_ENV_FILE:-.env.self-hosted}
```

`install.sh` writes `POSTGRES_SUPERUSER_PASSWORD`, `OPSCORE_RUNTIME_PASSWORD`,
`OPSCORE_MIGRATOR_PASSWORD` and `OPSCORE_WORKER_PASSWORD` into that one file.
Setting a least-privilege `DATABASE_URL` per service does not remove the other
inherited variables, so every service could read every role password. The #572
check only searched each YAML service block for role names, never the shared
file, so it passed while the boundary was absent.

## A1 — the fix

1. No service uses `env_file:`; the secrets file is Compose interpolation input only.
2. `db` holds all four (it creates the roles). `migrate` holds the migrator
   password, `app` the runtime password, `webhook-worker` the worker password,
   `caddy` none.
3. `scripts/assert-compose-secret-boundary.js` validates the resolved model from
   `docker compose config --format json`, checking both forbidden keys and
   forbidden secret values, and never trusts YAML text.
4. `install.sh` fails if `env_file:` reappears and runs the boundary validator.
5. CI runs the resolved check plus an independent inline JSON assertion, so a
   regression fails the build rather than silently passing.
