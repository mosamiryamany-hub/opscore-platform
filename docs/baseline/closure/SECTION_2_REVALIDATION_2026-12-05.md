# Section 2 security revalidation — 2026-12-05

## Scope and authority

- Repository: `mosamiryamany-hub/opscore-platform`
- Base branch: `main`
- Exact base SHA: `a3609842422deeb4bf690cd49449e6cecb1c9af4`
- Audit branch: `security/section-2-closure-2026-12-05`
- Scope: unified closure ledger items 13–35 only.
- No production deployment, production database mutation, HMAC rotation, secret read/decryption, or PR #667 mutation was performed.
- All conclusions below are bounded to the exact-main evidence cited. A green CI result is not treated as commercial certification.

## Evidence collected on the exact base

1. GitHub confirmed `main` points to the requested SHA `a3609842422deeb4bf690cd49449e6cecb1c9af4`.
2. [OpsCore CI run 47494263198](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47494263198) completed successfully. Its self-hosted acceptance job ran the strict SECURITY DEFINER audit and a fresh self-hosted stack acceptance. The reusable PostgreSQL 18 job in this workflow was skipped.
3. [Vercel source/contract + PostgreSQL 18 acceptance run 47494263162](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47494263162) completed successfully. The real disposable PostgreSQL 18/PostGIS acceptance job ran:
   - migrations against isolated databases and least-privilege runtime/migrator roles;
   - signed tenant context verification through the Node PostgreSQL worker;
   - raw-GUC forgery rejection as `opscore_runtime`;
   - live tenant-pool cleanup, RLS reuse, and SECURITY DEFINER catalog tests;
   - tenant isolation matrix and logical restore drill;
   - authenticated HTTP and browser acceptance.
4. The exact-base evidence command included:
   - `test/postgres-tenant-pool-poison-isolation.test.js`
   - `test/postgres-tenant-rls-live-isolation.test.js`
   - `test/postgres-definer-proconfig-live.test.js`
   - `test/postgres-pg-database-tenant-exception-live.test.js`
   The exact-base TAP output reported 6 tests, 6 passed, 0 failed, 0 skipped. Subsequent PR #688 candidate PostgreSQL 18 acceptance (synthetic merge commit `b945fd6fc37ab0928e71a470ace5670a54939fe6`, merging head `5c689924a094a2af0ed065436e7c1054767f0562`) ran the expanded pool test file: 7 tests, 7 passed, 0 failed, 0 skipped. This included a real child-process SIGKILL after signed-context bind, verification that the child backend disappeared from `pg_stat_activity`, and confirmation that a fresh backend had no tenant or signed-context GUCs. It also poisoned `application_name` on Tenant A's pooled connection and proved `RESET ALL` restored the original baseline before Tenant B reused the connection.
5. The route isolation evidence in the same run reported `CALLER_BOUND_TENANT_MATRIX=PASS routes=346`, with no skipped checks or cleanup errors. The matrix itself states that formal production isolation certification remains `NOT_CERTIFIED`.
6. The logical restore evidence reported `CALLER_BOUND_LOGICAL_RESTORE=PASS tables=139`.
7. Workflow artifacts published for run 47494263162 include:
   - `signed-tenant-postgres-18-ci-coverage-47494263162`
   - `opscore-dispatcher-map-authenticated-postgis-e2e`
   - `mobile-dependency-audit-47494263162-a3609842422deeb4bf690cd49449e6cecb1c9af4`
   Artifact inventory: [run 47494263162 artifacts](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47494263162).
8. Vercel project environment metadata was read with decryption disabled. The production-target entries `OPSC_TENANT_CONTEXT_KEY_JSON` and `OPSC_TENANT_CONTEXT_HMAC_KEY` were both present as `type=sensitive`, `visibility=secret`, `decrypted=false`, with no reported security issues. `OPSC_TENANT_CONTEXT_KEY_ID` was present as encrypted metadata. No secret value was requested or exposed. This proves configured metadata, not a cryptographic production rotation or a live runtime proof that every deployment consumed the current key.
9. Current source inspection confirms `releaseTenantClient` explicitly wipes tenant GUCs, executes `RESET ALL`, and checks tenant/organization context before release. The expanded PostgreSQL 18 live test additionally poisons `application_name`, forces same-backend Tenant A→B reuse, and proves the baseline value is restored; item 16 is CLOSED on the PR candidate evidence.
10. Deep call-graph review confirms item 17 cannot safely be closed by changing the boolean argument on `set_config`:
    - `backend/src/adapters/postgres.js::acquireTenantClient` binds signed payload/signature/request ID and tenant/user/access GUCs with session scope (`false`); `releaseTenantClient` clears them and `RESET ALL` before pool return.
    - `backend/src/signed-tenant-context.js::bindSignedRlsSessionContext` is another session-scoped helper.
    - The sync worker has two distinct contracts: `bindSignedContext` is already transaction-local (`true`) and requires a transaction identity; `bindSignedSessionContext` chooses transaction-local only while a transaction is open, otherwise backend-session scope. The request worker pins one checked-out backend until `endRequest`.
    - `pg-database-sync.js::sendWithVerifiedContext` wraps verified-principal statements in explicit BEGIN/bind/statement/COMMIT and is the safe transaction-local pattern. But `setSessionContext` still supports compatibility/auth/field/API-key callers without a verified principal.
    - Concrete consumers remain in `store.js` (bootstrap, `_bindAuthContext`, `_bindFieldContext`) and `server.js` (`ctx`, `requireCtx`, identity/session lookup). These callers include identity lookup under auth purpose and legacy session binding.
    - Therefore, flipping `false` to `true` would leave context only for the binding statement's transaction and break subsequent queries; simply wrapping every call would also risk purpose confusion and partial multi-statement workflows. Safe closure requires migrating every consumer to verified-principal propagation or a narrowly defined transaction wrapper, then removing the legacy API and proving route/auth/bootstrap/background regressions live. Item 17 remains PARTIAL; no code behavior was changed in this audit.
11. Current source inspection confirms the strict A7 audit is wired into the self-hosted acceptance workflow as `node scripts/audit-security-definer.js --strict --json`. The live catalog test passed against the disposable PostgreSQL 18 database and verifies exact pinned `search_path` for the classified SECURITY DEFINER inventory.

## Item-by-item disposition

| ID | Prior status | Revalidation and evidence | Final status |
|---:|---|---|---|
| 13 | PARTIAL | 346-route source-derived matrix, live RLS tests, worker and signed-context acceptance passed. The matrix's true cross-tenant fixtures cover work orders, customers and evidence uploads; it does not prove every non-HTTP/background/file/map/notification path exhaustively. | PARTIAL |
| 14 | OPEN | Exact-head PostgreSQL live pool suite passed 6/6 with `max:1` pool reuse, Tenant A→B isolation, exception and rollback cleanup; no skips. | CLOSED |
| 15 | OPEN | Expanded PostgreSQL 18 candidate test SIGKILLs a child immediately after signed tenant bind; it confirms backend termination in `pg_stat_activity`, a different fresh backend PID, and absence of all tenant/signed GUCs. | CLOSED |
| 16 | PARTIAL | PostgreSQL 18 same-backend reuse test poisons `application_name` on Tenant A and proves `RESET ALL` restores its baseline before Tenant B receives the connection. | CLOSED |
| 17 | PARTIAL | Legacy session-level `set_config(..., false)` remains in `acquireTenantClient` and other compatibility helpers. Removing it without migrating every consumer would be unsafe. | PARTIAL |
| 18 | CLOSED | Current `PgDatabase.withTransaction` rejects a naked pool transaction with `TENANT_SIGNED_CONTEXT_REQUIRED`; the exact-main CI/release regression path passed. | CLOSED |
| 19 | PARTIAL | `PgDatabase.run/get/all/exec` retain direct `pool.query` fallback outside ALS for non-tenant paths. A complete all-callsite classification and enforced boundary proof is still required. | PARTIAL |
| 20 | PARTIAL | Signed verifier, raw-GUC forgery rejection and live signed-purpose tests are present. A complete exact-head matrix for missing, expired, forged, altered tenant/purpose/signature cases was not established by the evidence collected here. | PARTIAL |
| 21 | PARTIAL | Migrations and live RLS checks prove selected sensitive tables and test fixtures use FORCE RLS. A complete catalog-derived inventory of every sensitive table against owner/runtime/worker roles was not produced. | PARTIAL |
| 22 | PARTIAL | Fresh self-hosted acceptance verifies runtime/migrator/worker role boundaries; disposable PostgreSQL acceptance uses least-privilege roles. A full inherited/effective grant and ownership review for every deployment topology remains outstanding. | PARTIAL |
| 23 | CLOSED | Strict A7 audit passed on exact main in CI; live PostgreSQL 18 SECURITY DEFINER catalog test passed. | CLOSED |
| 24 | CLOSED | Migrations 078/079 enforce the SECURITY DEFINER closure; live catalog test verifies the complete classified inventory and exact ordered pinned search_path. | CLOSED |
| 25 | CLOSED | A7 strict fail-closed audit is invoked as an actual CI acceptance step, not merely available as a command. Strict audit regression tests cover unpinned and empty-scan failure behavior. | CLOSED |
| 26 | OPEN | Migration 078/079 provide per-function EXECUTE allowlisting, but a complete effective EXECUTE/PUBLIC/CREATE/default-privilege/inherited-privilege review across all database roles was not completed. | OPEN |
| 27 | PARTIAL | Existing red-team and route-level evidence is useful but does not constitute a complete current-main SQLi/IDOR/mass-assignment/privilege-escalation review with regression evidence for every finding. | PARTIAL |
| 28 | PARTIAL | Existing cookie/session/auth contract checks and CI pass; a complete live CSRF/XSS/CORS/session-expiry/revocation/authz adversarial suite was not demonstrated here. | PARTIAL |
| 29 | OPEN | Rotation workflows and key identifiers exist, but a complete dual-key overlap, old-key expiry/revocation and cross-deployment compatibility lifecycle test was not demonstrated. No production rotation was attempted. | OPEN |
| 30 | CLOSED | Vercel production environment metadata confirms both HMAC material variables are sensitive/secret and not decrypted, with key ID present as encrypted metadata. This closes publication/configuration only; it does not claim a production key rotation. | CLOSED |
| 31 | OPEN | No complete runtime/API/log/error redaction test covering signing and backup key material was established. | OPEN |
| 32 | OPEN | No synthetic canary-secret sweep over actual CI logs, error responses and produced artifacts was completed. | OPEN |
| 33 | OPEN | Workflow source has top-level read-only permissions and scoped deploy OIDC/production environment, but the complete all-workflow permission, OIDC subject/audience, environment approval and unauthorized-access review is outstanding. | OPEN |
| 34 | OPEN | Vercel env metadata is visible without decrypting values, but this does not prove GitHub/Vercel least-privilege principals cannot read secrets. External principal/access tests remain required. | OPEN |
| 35 | OPEN | No complete inventory and adversarial authorization/audit-trail verification of every administrative entrypoint was completed. | OPEN |

## Confirmed residual findings

- **High / architectural:** session-scoped tenant GUC compatibility path remains (#17). Do not remove until all consumers are identified and migrated to transaction-local signed context.
- **High / evidence gap:** all-sensitive-table FORCE RLS catalog inventory and complete effective-role privilege audit remain incomplete (#21–22, #26).
- **High / verification gap:** complete signed-context negative matrix and application adversarial review remain incomplete (#20, #27–28).
- **High / secret lifecycle:** Vercel publication is verified as sensitive metadata, but rotation/overlap/revocation compatibility is not proven (#29); no production rotation was performed.
- **High / access control:** GitHub/Vercel secret-read boundaries, complete workflow OIDC hardening and administrative RBAC/audit trail remain unverified (#33–35).
- **Closed by candidate evidence:** process crash during signed-context bind is now tested with child-process SIGKILL and backend termination verification (#15).
- **Closed by candidate evidence:** live same-backend reuse proves a poisoned non-tenant session setting is restored by RESET ALL (#16).

## Recalculated ledger

Only Section 2 items 13–35 were re-evaluated. No status outside Section 2 was changed.

- CLOSED: 20
- PARTIAL: 15
- OPEN: 140
- BLOCKED: 67
- Total: 242

The section is **not closed**. Eight of the 23 Section 2 items are CLOSED (#14, #15, #16, #18, #23, #24, #25, #30); eight remain PARTIAL and seven remain OPEN. Candidate CI is evidence for the two new test closures, not production certification.

## Explicit exclusions

- No production deployment, Production database mutation, Neon branch mutation, or Production secret rotation.
- No decryption or disclosure of Vercel environment values.
- No branch deletion or merge.
- PR #667 remains untouched and open.
- No status outside Section 2 was changed.
