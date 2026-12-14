# Batch 013 — Dependency and Risk Register

| Branch | Known dependencies / consumers | Risk | Required pre-deletion / pre-extraction action |
|---|---|---|---|
| 245 | GitHub Actions OIDC endpoints, Vercel production deploy workflow, org trust policy | Exact allowlist may reject rotating/regional hosts | Verify official current host inventory and runner behavior; independent security review |
| 246 | Backup scripts, B2/WORM bucket, restore harness, key escrow, cron/alerts, raw artifacts | All 124 relevant paths are present on main; 120/124 blobs identical; main backup script stronger. Evidence caveats: 8/8 SHA256SUMS payloads absent from both trees; stale main SHA; item 69 differential control supports version-level retention, but overwrite creates a new NONE-retention version while original remains; item 71 external confirmation pending; item 75 custodian blank | No port; preserve main implementation. Retrieve missing original bytes and recompute hashes; rerun WORM with sufficient delete capability; verify alert receipts; assign alternate custodian and conduct witnessed recovery; dependency sweep branch consumers |
| 247 | PostgreSQL 18, Team-1 test env, OPSC_T1_PG_URL | Tests may skip; superseded by #863 | Compare all six tests with main and verify no unique evidence is lost |
| 248 | Migration runner, PostgreSQL 18, self-hosted acceptance workflow | Preview migration skipped; merge does not prove production apply | Check migration state and workflow references; retain PR provenance |
| 249 | Branding config, mobile server config, tenant/org settings, demo environment | Branch test/matrix superseded by tenant-scoped main implementation; external DNS/TLS and buyer evidence still incomplete | No port; preserve historical evidence only if referenced; check PR/workflow consumers before deletion |
| 250 | Release/legal verification, PR #862, release evidence | Closed-unmerged PR and no diff do not prove no consumer | Search workflows, scripts, artifacts, signoff references and release automation |
| 251 | Dispatcher map browser E2E, tenant-B fixtures, MapLibre/tile opt-in | Unique failure diagnostics absent from main, but main E2E is stronger; no run artifacts verified | Keep only as selective diagnostic candidate; browser E2E must emit artifacts before any port decision |
| 252 | pg_dump/pg_restore 18, disposable database, workflow secrets, artifact retention | Harness integrated on main; floating postgres:18 image tag and empty-db positive path only are retained limitations | Keep main's workflow as authority; no port needed; branch dependency sweep only |
| 253 | Mobile cache scope, server origin, user/org identity, Section 7 test harness | Explicitly superseded by main PR #842 per prior mobile audit | Historical only; no port; check branch consumers before deletion |
| 254 | Signed RLS session, PostgreSQL HTTP acceptance, mobile offline queue | Replay-conflict coverage landed through Section 7; main harness newer | No port; retain only provenance; check branch consumers before deletion |
| 255 | Release artifact writer, CI identity variables, signature and legal release policy | Both branch paths have identical blobs on current main | No port; historical only; keep production certification boundary |
| 256 | Signed tenant context, route manifest, PostgreSQL HTTP gate | Branch gate predates main manifest-driven validation | Do not port old script; search for historical workflow references |
| 257 | Neon project/branch secrets, target validation, GIS schema, release runner | CI failure and stale Neon identifiers | Do not reuse credentials/identifiers; inspect every workflow consumer before cleanup |
| 258 | Closure ledger JSON/MD, evidence index, exception register, release signoff, audit scripts | Scope conflict: closure ledger modification prohibited | No port/rebind/status edit; reconcile merged PR #882 only through current main authority |

## Dependency audit status

This is a first-pass source/PR/Actions sweep, not a complete deletion gate. The following remain unverified across all 14 branches: branch protection rules, external automation and connected services, release rollback consumers, artifact retention dependencies, non-default workflow references, scheduled jobs and downstream operators. Therefore **0/14 branches are approved for deletion**.
