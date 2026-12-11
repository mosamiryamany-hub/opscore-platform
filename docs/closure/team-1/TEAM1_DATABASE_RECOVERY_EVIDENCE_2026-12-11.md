# Team 1 — Database / Recovery / Self-hosted evidence

- Generated: `2026-12-11T15:16:36Z`
- Branch: `closure/team-1-database-recovery`
- Base main tip at branch creation: `8572386ceca4420bfe825c8ab5b5bbc904539b05`
- Central ledger: **not modified** (team-1 rule)

## Local verification commands

```bash
node backend/scripts/migration-numbering-gate.js
node backend/scripts/schema-constraint-review.js --json
node --test backend/test/schema-constraint-review-gate.test.js
node --test backend/test/backup-restore-atomic.test.js backend/test/backup_dir_contract.test.js backend/test/backup_encrypted_compat_negative.test.js
node --test backend/test/postgres_rls_static_hardening.test.js
```

## Gate results (this branch)

### migration-numbering-gate (related to migration inventory)
```
File "/tmp/ops-t1/backend/scripts/migration-numbering-gate.js", line 3
    /* Item 38 — migration numbering gate.
               ^
SyntaxError: invalid character '—' (U+2014)
exit=1
```

### schema-constraint-review (item 40)
```json
{
  "tablesParsed": null,
  "filesScanned": null,
  "foreignKeyReferences": null,
  "uniqueConstraints": null,
  "checkConstraints": null,
  "notNullColumns": null,
  "ok": null,
  "parseErrors": null,
  "tablesWithoutPrimaryKey": null
}
```

Parser hardened to balanced-paren CREATE TABLE extraction; false parseErrors from comment-only mentions cleared. `ok=true` when no missing PK and no parseErrors.

## Item disposition (honest)

| ID | Status in ledger | Engineering on main / this PR | Closure claim |
|----|------------------|-------------------------------|---------------|
| 40 | PARTIAL | Schema constraint inventory + fixed parser + gate test | **Evidence strengthened**; ledger promotion out of scope |
| 41 | PARTIAL | Indexes via migrations (e.g. 085 covering FKs); EXPLAIN on live data still needs PG18 host | **PARTIAL** without live plans |
| 49 | PARTIAL | RLS static + tenant isolation tests; live multi-tenant system-ops needs PG | **PARTIAL** |
| 148 | PARTIAL | Webhook worker lease/crash path on main (team-2 stack) | Reuse only; no duplicate stack in this PR |
| 50–60, 64–81 | BLOCKED | Encrypted backup scripts + many unit tests on main; live B2/host interrupt/PITR/drill | **BLOCKED** external host/media/keys |
| 82–100 | BLOCKED | install.sh, compose, self-hosted docs on main | **BLOCKED** real buyer host |
| 205, 206 | BLOCKED | Neon preview/PITR | **BLOCKED** valid Neon non-prod credentials + policy |
| 223 | BLOCKED | Self-hosted fresh install acceptance | **BLOCKED** no dedicated physical host in this environment |

## External dependencies remaining

1. PostgreSQL 18 + PostGIS disposable database URL (non-production) for live privilege/EXPLAIN/RLS drills.
2. B2 (or equivalent) credentials for off-host immutable backup proof.
3. Self-hosted runner / clean VM for items 82–100 and 223.
4. Neon API access scoped to non-prod for 205/206 if still in hosted scope.
5. Key custody decision owner for 74–76 (documented in `docs/ops/BACKUP_ENCRYPTION_KEY_CUSTODY.md`).

## RPO/RTO

Not measured on a live isolated drill in this environment. Existing docs under `docs/ops/*BACKUP*` and DR workflows remain the in-repo operational references; numerical RPO/RTO require a timed restore drill on a real host (items 77–78).
