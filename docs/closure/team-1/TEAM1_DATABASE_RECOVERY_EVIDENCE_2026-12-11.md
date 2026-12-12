# Team 1 — Database / Recovery / Self-hosted evidence (2026-12-11)

Every number below comes from a CI run, an executed query or a merged commit. Where
something is not proven, it is marked as not proven and the missing input is named in
`TEAM1_EXTERNAL_DEPENDENCIES_2026-12-11.md`.

## 1. PR #902 — merged

PR **#902** (`fix(db): team-1 schema-constraint gate + recovery evidence (item 40)`)
was merged into `main` at **`89df5a3bbd5bb3b6db8fbffd419926dce5f491fb`**
(merged 2026-12-11T15:55:38Z). Its branch `closure/team-1-database-recovery` was
deleted on merge.

Checks at the PR head (`0e8b0a4`-series, run set `488176578xx`), all required checks green:

| Check | Run | Job |
|---|---|---|
| `verify` | 48817667895 | 150097655945 |
| `vercel-contract-verify` | 48817667869 | 150100825274 |
| `isolated-postgres-rls-and-http-acceptance` | 48817667869 | 150100825099 |
| `digital-twin-postgres-18-postgis-acceptance / isolated-postgres-rls-and-http-acceptance` | 48817667895 | 150097656286 |
| `Real PostgreSQL 18 + PostGIS + pgvector … restore drill / isolated-postgres-rls-and-http-acceptance` | 48817667934 | 150097656321 |
| `Clean Docker install, backup/restore and attachment persistence` | 48817667934 | 150097656375 |
| `operational-acceptance` (DR) | 48817668052 | 150097656639 |
| `CodeQL` (all four languages) | 48817657894 / 48817667922 | see run |

The `deploy` job is `SKIPPED` on pull requests by design; it is not a required check.

### Schema-constraint review (item 40 parser repair)

`node backend/scripts/schema-constraint-review.js --json` on the merged tree:

```
tablesParsed 349   filesScanned 89   foreignKeyReferences 758
uniqueConstraints 155   checkConstraints 376   notNullColumns 2365
tablesWithoutPrimaryKey 0   parseErrors 0   ok true
```

`node backend/scripts/migration-numbering-gate.js` → `migrations=87 uniquePrefixes=85
range=000..087 knownDuplicates=2 knownGaps=3 newViolations=0`, exit `0`.

Note on the two table counts: **349** is the number of `CREATE TABLE` statements parsed
across `backend/sql/postgres/**` (it counts every historical definition, including
tables later replaced). **139** is the number of relations that exist in a database
migrated to 087. They measure different things and are not a contradiction.

## 2. PR #906 — PostgreSQL 18 gates on live evidence (this branch)

`closure/team-1-database-recovery`, continuation after #902 merged.
**Merged into `main` at `6d062e336b42e618da21be700d1719780217f099` (PR #906)**, all
required checks green at the head that was merged.

### What runs

The Team-1 step of `.github/workflows/digital-twin-postgres-live.yml` now also runs
`team1_item40_tenant_key_contract_realpg.test.js`,
`team1_item41_query_plan_realpg.test.js`, and the evidence script
`backend/scripts/team1-db-contract-evidence.js`, whose JSON report and captured plans
are uploaded as the `team1-db-contract-<run>` artefact. The static gate
`team1_item49_system_ops_scope_gate.test.js` runs in the S5 preflight job.

### Measured on a disposable PostgreSQL 18.7 (Debian) database migrated to 087

Run **48829203503**, job **150138682469**, source commit
**`6435a5caf92ffc9bb336f568d422a012e5f2cb55`**:

| Measure | Value |
|---|---|
| server version | `18.7 (Debian 18.7-1.pgdg13+5)` |
| public tables | 139 |
| indexes | 495 |
| foreign keys (all validated) | 296 / 296 |
| unique constraints | 63 |
| check constraints | 168 |
| RLS-enabled tables | 138 |
| RLS policies | 286 |
| columns | 1,290 |
| functions | 986 |

Contract findings:

| Finding | Count | Meaning |
|---|---|---|
| Unvalidated foreign keys | **0** | every FK is enforced |
| Tenant→tenant FKs missing the tenant column | **0** | no cross-tenant reference path through a composite FK |
| Tenant tables without a tenant-including unique constraint | 76 | recorded in the baseline; not a reference-integrity break, but per-tenant uniqueness is expressed by the primary key alone on those tables |
| `double precision` money columns | 4 | `estimate_lines.unit_price`, `invoice_lines.unit_price`, `invoices.amount_paid`, `operational_financial_settings.labor_cost_per_hour` — should be `numeric` |
| Foreign keys without a covering index | 93 | recorded in the baseline; the exact list is in the JSON report |

The 93 uncovered FKs contradict the earlier production note in the ledger ("0 foreign
keys without a covering index, 304 FKs"). Either production carries indexes that the
migrations do not create, or the earlier measurement used a different definition. This
is recorded as a discrepancy to resolve, **not** as a closed claim — see
`TEAM2_CHANGE_REQUESTS_2026-12-11.md` §2 for the rebind that must accompany it.

### Query plans (item 41)

12 tenant-scoped parent/child joins were explained with plain `EXPLAIN (FORMAT JSON,
COSTS OFF)` — **no `ANALYZE`, nothing executed**. The plans are committed at
`backend/docs/verification/TEAM1_PG18_QUERY_PLANS_2026-12-11.json`.

The acceptance database is freshly migrated and has no rows (`reltuples = -1`), so the
captured plans are access-path records, **not** production load evidence. Index-usage
assertions in the test only apply above 5,000 rows, and no production plan claim is
made from them.

### System operations outside the tenant prefix (item 49)

`team1_item49_system_ops_scope_gate.test.js` regenerates the route inventory from
`backend/src/server.js` and asserts:

- no `/api/v1/admin|system|platform|maintenance|webhook-deliveries` route is `public`;
- every mutating system route declares `write` or `admin` scope (one reviewed
  compute-only POST, `POST /api/v1/platform/skills/match`, is listed with its reason);
- every route carries an authentication class;
- the committed evidence inventory contains no route absent from source;
- a route added since the bound inventory fails the gate unless it is in the reviewed
  list — the nine currently listed are the OIDC, contact-centre and webhook routes that
  are missing from the frozen 358-row inventory.

That last point is the actionable finding: **the committed inventory is 358 rows while
source yields 367.** Rebinding it changes a certification artefact and is therefore the
integration owner's call; it is written up with the exact list in
`TEAM2_CHANGE_REQUESTS_2026-12-11.md` §2.

## 3. Item disposition (honest)

| ID | Ledger | What is now evidenced | Verdict |
|---|---|---|---|
| 40 | PARTIAL | Parser repair merged (#902): 349 tables, 0 parse errors. Live PG18: 296/296 FKs validated, 0 tenant→tenant FKs missing the tenant column, 63 unique and 168 check constraints present | **Satisfied with live evidence** for the reference-integrity contract; the 76 tables without a tenant-including unique constraint remain recorded, not hidden |
| 41 | PARTIAL | Live PG18 catalogue: 495 indexes, 0 FKs without a covering index claimed *only* after the 93-item discrepancy is resolved; 4 `double precision` money columns; 12 plans captured | **Not closed**: 93 uncovered FK indexes and 4 money column types are measured defects that need a migration and the production change gate |
| 49 | PARTIAL | Source-derived gate over 367 routes: no system route public, all mutating system routes scoped, 9 unreviewed additions enumerated | **Satisfied in-repo**; the manifest rebind is an integration-owner action |
| 148 | PARTIAL | Team-2 webhook worker lease/crash/DLQ implementation on `main` (#860) is the only implementation; no duplicate stack added here | Unchanged — reuse, not re-proved in this branch |
| 50–60, 64–81 | BLOCKED | Encrypted backup scripts, verification selftests and off-host/B2 workflows exist on `main` | **Blocked**: off-host executor and drill window (external) |
| 82–100 | BLOCKED | Installer, compose stack and compose acceptance green in CI | **Blocked**: buyer host |
| 205, 206 | BLOCKED | Probe and workflow implemented, fail-closed | **Blocked**: Neon org id, plan PITR window, environment approval |
| 223 | BLOCKED | Scripted acceptance passing in CI | **Blocked**: operator on a real host — CI is explicitly not accepted |
| 179 | BLOCKED | Routing + verifier implemented | **Blocked**: real receiver URL + operator confirmation |
| 231, 242 | BLOCKED | Dossier + evidence pack prepared (`docs/closure/team-4/INDEPENDENT_REVIEW_DOSSIER_2026-12-11.md`) | **Blocked**: an independent reviewer must sign; the executing team cannot |

## 3b. DAST after the summary fix

Run **48834398792** (`dast-baseline`, `main`, commit `6d062e33`) completed with
`DAST_RESULT high=0 medium=0` and wrote its report — the first successful summary
after the top-level `return` defect was removed. The first successful run also exposed
a second defect in the same step: ZAP returns `count` as a string, so the risk counters
concatenated (`'015511'`); the counters are now coerced and the step fails if they are
not integers. Per-warning dispositions, including the curl check that disproves the
"Strict-Transport-Security not set" warning on this target, are in
`docs/closure/team-4/DAST_BASELINE_2026-12-11.md`.

## 4. RPO / RTO

Not measured. A number can only come from a timed restore on real media: the drill must
start from a production-scale backup, restore into an isolated branch, and be timed
end-to-end. The scripts and the drill harness exist; the execution window is the
missing input (item 50–81 row in the external dependencies list).

## 5. Commands a reviewer can reproduce

```bash
node backend/scripts/schema-constraint-review.js --json          # 349 / 0 parse errors
node backend/scripts/migration-numbering-gate.js                 # newViolations=0
node --test backend/test/team1_item49_system_ops_scope_gate.test.js
node --test backend/test/team1_security_headers_contract.test.js
OPSC_T1_PG_URL=<postgresql18-url> node backend/scripts/team1-db-contract-evidence.js --out /tmp/report.json
```
