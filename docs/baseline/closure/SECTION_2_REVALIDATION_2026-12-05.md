# Section 2 security revalidation — 2026-12-05

## Scope and authority

- Repository: `mosamiryamany-hub/opscore-platform`
- Base branch: `main`
- Exact base SHA: `a3609842422deeb4bf690cd49449e6cecb1c9af4`
- Audit branch: `security/section-2-closure-2026-12-05`
- Exact audited branch HEAD: `d88ffc0a88121a087e5c3a684d7e2f419904d423`
- PR: [#688](https://github.com/mosamiryamany-hub/opscore-platform/pull/688), OPEN / Draft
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

## Artifact availability at exact PR HEAD

The recursive Git tree at `d88ffc0a88121a087e5c3a684d7e2f419904d423` was checked (not truncated). The following six claimed artifacts are absent:
- `backend/test/section2-item17-session-guc-scope.test.js`
- `backend/test/section2-item19-pool-als-inventory-gate.test.js`
- `backend/test/section2-item21-rls-catalog-live.test.js`
- `backend/test/section2-item22-role-privileges-live.test.js`
- `backend/test/section2-item26-public-execute-gate.test.js`
- `backend/sql/postgres/081_revoke_public_execute_on_functions.sql`

The latest numbered migration in `backend/sql/postgres` is `080_sync_events_technician_trail.sql`. No replacement migration or test was fabricated. Items 17, 19, 21, 22 remain PARTIAL; item 26 is PARTIAL pending the exact artifact and full effective-privilege proof.

## Item 33 — newly CLOSED on this branch

- Policy: `docs/security/OIDC_APPROVED_WORKFLOW_SCOPES.md`.
- Gate: `backend/test/vercel-deploy-oidc-scope.test.js`, 5 tests / 5 pass / 0 fail. Includes a negative control that injects a third job with `id-token: write` after `jobs:` and verifies detection.
- Workflow measurement: top-level permissions are `contents: read`; `id-token: write` occurs only in `deploy` and `release-sigstore-pr-acceptance`; the other seven jobs cannot obtain OIDC from inherited workflow permissions.
- Live environment API: `production` and `production-backup` both have `required_reviewers` and `branch_policy=main`.
- Disclosed limitation: `can_admins_bypass=true` and `prevent_self_review=false` on both environments. A second human principal is required for a real two-person rule; that dependency is item 34 and remains BLOCKED.
- The reported related regression bundle is 55/55 pass, 0 fail, 0 skipped. This does not mean all CI workflows are green.

## Current-head CI status

For exact HEAD `d88ffc0a88121a087e5c3a684d7e2f419904d423`:
- OpsCore CI run [47498692865](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47498692865): `verify` succeeded; authenticated PostgreSQL/HTTP/browser acceptance was still in progress at inspection; self-hosted compose acceptance was skipped.
- PostgreSQL/Self-hosted run [47498692979](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47498692979): migration inventory/regression and local runtime acceptance succeeded; live PostgreSQL/HTTP/browser acceptance was still in progress.
- Vercel run [47498692970](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47498692970): pending with no jobs exposed at inspection.
- Therefore exact-head CI is NOT GREEN / NOT FINAL. In-progress and pending jobs are unresolved, not PASS.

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
| 26 | PARTIAL | Claimed migration 081 and item-26 gate are absent from the exact PR tree; latest migration is 080. No substitute was fabricated. Effective EXECUTE/PUBLIC/CREATE/default/inherited privilege review remains incomplete. | PARTIAL |
| 27 | OPEN | No adversarial HTTP attack round on exact branch HEAD `d88ffc0a88121a087e5c3a684d7e2f419904d423` was evidenced. SQLi/IDOR/mass-assignment/privilege-escalation tests and per-finding regressions remain required. | OPEN |
| 28 | OPEN | No browser/session adversarial round on exact branch HEAD `d88ffc0a88121a087e5c3a684d7e2f419904d423` was evidenced. CSRF/XSS/CORS/cookie/session expiry/revocation/authz coverage remains required. | OPEN |
| 29 | OPEN | Rotation workflows and key identifiers exist, but a complete dual-key overlap, old-key expiry/revocation and cross-deployment compatibility lifecycle test was not demonstrated. No production rotation was attempted. | OPEN |
| 30 | CLOSED | Vercel production environment metadata confirms both HMAC material variables are sensitive/secret and not decrypted, with key ID present as encrypted metadata. This closes publication/configuration only; it does not claim a production key rotation. | CLOSED |
| 31 | OPEN | No complete runtime/API/log/error redaction test covering signing and backup key material was established. | OPEN |
| 32 | OPEN | No synthetic canary-secret sweep over actual CI logs, error responses and produced artifacts was completed. | OPEN |
| 33 | CLOSED | Exact-head OIDC allowlist policy and `backend/test/vercel-deploy-oidc-scope.test.js` passed 5/5, including injected third-job negative control. Workflow-level permissions are `contents: read`; `id-token: write` is limited to `deploy` and `release-sigstore-pr-acceptance`. Live GitHub environment API confirmed both `production` and `production-backup` require reviewers and `main` branch policy. Disclosed residual: `can_admins_bypass=true` and `prevent_self_review=false` on both; true two-person enforcement depends on #34. | CLOSED |
| 34 | BLOCKED | No second least-privilege human Principal exists. Owner must invite a second GitHub member with Read/Triage and a second Vercel team member with Viewer role, then execute secret-read denial tests. Self-review protection cannot be truthfully enforced with one human. | BLOCKED |
| 35 | OPEN | No complete inventory and adversarial authorization/audit-trail verification of every administrative entrypoint was completed. | OPEN |

## Confirmed residual findings

- **High / architectural:** session-scoped tenant GUC compatibility path remains (#17). Do not remove until all consumers are identified and migrated to transaction-local signed context.
- **High / evidence gap:** all-sensitive-table FORCE RLS catalog inventory and complete effective-role privilege audit remain incomplete (#21–22, #26).
- **High / verification gap:** complete signed-context negative matrix and application adversarial review remain incomplete (#20, #27–28).
- **High / secret lifecycle:** Vercel publication is verified as sensitive metadata, but rotation/overlap/revocation compatibility is not proven (#29); no production rotation was performed.
- **High / access control:** item 33 OIDC scope and environment reviewer/branch protections are closed with disclosed single-principal limitations; secret-read boundaries remain BLOCKED pending a second principal (#34), and administrative RBAC/audit trail remain OPEN (#35).
- **Closed by candidate evidence:** process crash during signed-context bind is now tested with child-process SIGKILL and backend termination verification (#15).
- **Closed by candidate evidence:** live same-backend reuse proves a poisoned non-tenant session setting is restored by RESET ALL (#16).

## Recalculated ledger

Only Section 2 items 13–35 were re-evaluated. No status outside Section 2 was changed. Global totals were recomputed from all 242 item statuses.

- CLOSED: 21
- PARTIAL: 14
- OPEN: 139
- BLOCKED: 68
- Total: 242

The section is **not closed**. Nine of the 23 Section 2 items are CLOSED (#14, #15, #16, #18, #23, #24, #25, #30, #33); seven remain PARTIAL (#13, #17, #19, #20, #21, #22, #26), six remain OPEN (#27, #28, #29, #31, #32, #35), and one is BLOCKED (#34). Exact-head CI remains unresolved; in-progress/pending jobs are not PASS.

## Explicit exclusions

- No production deployment, Production database mutation, Neon branch mutation, or Production secret rotation.
- No decryption or disclosure of Vercel environment values.
- No branch deletion or merge.
- PR #667 remains untouched and open.
- No status outside Section 2 was changed.


## Current branch-head follow-up — 2026-12-05

The audit branch advanced to `87fa2453f8695a0a294b9a91288f3d0830e5b559` with ledger/report reconciliation. On this exact HEAD, PostgreSQL/Self-hosted run [47499104010](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47499104010) completed successfully. Its acceptance jobs passed migration/local regression, clean Docker install with backup/restore and attachment persistence, and live PostgreSQL 18 + PostGIS + pgvector migration/RLS/restore. The Neon PITR historical and Preview subjobs were skipped. Downloaded artifacts: `15923558343` reports 67/67 signed-tenant HTTP routes PASS; `15923558775` reports authenticated Tenant A/B PostGIS browser isolation and forged-tenant rejection PASS. This supplements but does not complete the broader all-path tenant isolation or red-team requirements. OpsCore CI `47499104048` and Vercel `47499103998` were still in progress at the time of this report update. Status counts remain unchanged pending additional evidence.


## Current-head addendum — 2026-12-05

- Latest `main` tip: `4fa436f89406c04816bd1d615b4a73262f057e25`.
- Security branch: `security/section-2-closure-2026-12-05`; synchronized with latest main by merge commit `2862bca3d51c25d5bd4b78f36eea8de3f406826d`. The merge commit has latest main as first parent and prior security head `e21e310474e816a78ecbe14395c4cbbd8fa6da4c` as second parent. Main was not modified by this branch synchronization.
- PR #688 remains OPEN / Draft; no merge to main.
- Current-head PostgreSQL/Self-hosted run: [47502164518](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47502164518). The Section 2 live gate and evidence upload passed on the synthetic merge commit `8b03b2f9f685c0a05d9c019b2b89980bd9c0c8a6`.
- Artifact `section-2-postgres-security-47502164518`: SHA-256 `115880db30dc2f6f6d8454e79abfb555f68fd9b7c800e984954e9c9319253ff9`; PostgreSQL 18.7; runtime/worker/migrator role checks PASS; migrator membership `INHERIT FALSE / SET TRUE`; effective database/schema CREATE denied for all three roles; 127/127 discovered tenant-key tables have RLS and FORCE RLS; 21 scoped application functions have no PUBLIC EXECUTE; transaction-local GUC disappears after COMMIT and on fresh connection.
- Migration 081 is present, applies successfully in the disposable PostgreSQL 18 acceptance database, and its live postcondition passes. No production database or production secret was changed.
- #19 inventory gate no longer contains the prior tautological self-comparison; the current-head migration/regression job passed. The item remains PARTIAL because PgDatabase retains direct pool.query fallbacks outside ALS.
- #21, #22 and #26 remain PARTIAL despite the new live evidence: the complete per-table owner/runtime/worker ACL and policy matrix, full inherited/effective object ownership/grant audit, and all-function-owner EXECUTE inventory have not yet been established.
- #34 is no longer BLOCKED on a second human: the user explicitly chose not to add one. It is PARTIAL pending proof of fail-closed production secret/deployment access and audit binding under the technical substitute controls. No two-person review is claimed.
- At addendum time, the full current-head HTTP/browser acceptance and other workflow runs were still in progress. In-progress checks are not PASS; do not mark Section 2 closed until all current-head required runs and remaining item-specific adversarial gates are complete.


## Execution reconciliation — 2026-12-05 (follow-up)

The GitHub Actions runs associated with the security branch acceptance head were inspected at job/step and artifact level:

- OpsCore CI run 47503836386: required `verify` job succeeded.
- S3-S5 run 47503836446: migration/local regression, clean Docker backup/restore/attachment persistence, and isolated PostgreSQL 18 + PostGIS + pgvector live acceptance jobs succeeded. Neon Preview and Production PITR subjobs were skipped.
- Combined GIS/Contact Center run 47503836413: isolated PostgreSQL 18 HTTP/browser acceptance succeeded; Neon Preview and Production PITR subjobs were skipped.
- Vercel run 47503836469: source verification, deploy-bound PostgreSQL acceptance, and keyless Cosign PR signature acceptance succeeded; actual deploy job was skipped.
- OpsCore Demo run 47503836415: migration dry-run/validation succeeded, but all write/apply/seed/customer-journey steps were skipped. This is not a live Demo migration acceptance.

Important artifact reconciliation:
- Artifact `section-2-postgres-security-47503836446` (artifact 15926122204) is present and SHA-256 verified by GitHub artifact metadata. Its report says PASS, PostgreSQL 18.7, role attributes/membership, database/schema CREATE denial, 127 tenant-key tables with ENABLE+FORCE RLS, and a scoped PUBLIC EXECUTE check.
- The downloaded report contains only seven check records. It does **not** contain the source-defined `tenant-table-policy-inventory`, `effective-application-table-privileges`, or `default-function-privileges` records. Therefore it is insufficient evidence to close items 21, 22, or 26, despite the source test file defining those additional checks.
- The job log for job 145623570500 does not contain execution of the `Run synthetic signing / backup secret canary and artifact sweep` step and the corresponding artifact is absent from run 47503836446. The current branch workflow source contains that step, but the inspected execution does not prove it ran. Items 31 and 32 remain OPEN.
- The current-head HTTP tenant matrix reports 346 route checks with zero skips and cross-tenant work-order/customer/evidence fixtures passing. Its own report explicitly keeps production tenant isolation certification NOT_CERTIFIED; it does not prove every background worker, notification, attachment, webhook, and DLQ path. Item 13 remains PARTIAL.
- The tenant matrix logs include passing IDOR/session-revocation, membership BOLA/mass-assignment, work-order mass-assignment, and cookie/CSP/CORS/logout probes. These are meaningful probes but do not constitute a complete SQLi, XSS, CSRF, privilege-escalation and admin-entrypoint red-team review. Items 27 and 28 remain OPEN pending the full required scope.

No Section 2 status is upgraded by this addendum. The next acceptance run must be bound to the actual latest branch HEAD and must publish the full catalog/privilege report and the synthetic-canary report; absent or partial artifacts are a hard evidence failure. No production secret, database, deployment, main branch, or PR #667 was changed.


## Administrative route matrix added — pending execution

Added `backend/test/admin-route-rbac-matrix.test.js` to the normal release test discovery path. It reads the source-generated API inventory, enumerates every route marked `scope=admin`, sends each route using a real non-admin member session, requires HTTP 403 / `FORBIDDEN`, and then requires one structured `SESSION_ROLE_FORBIDDEN` decision plus one valid tamper-evident audit event per route. The current inventory contains 43 unique admin route/method records.

The matrix deliberately performs no owner-side mutations across all 43 routes; the existing owner-positive control remains limited to the Stripe-link guard path (which reaches the provider-disabled 409 response). This new matrix is intended to establish broad negative RBAC coverage, not to claim full positive behavior for every admin route. It has been committed on the security branch and has not yet been executed in a fresh CI run. Item 35 remains OPEN until the new matrix passes on the current branch head and the remaining admin authorization/audit tamper cases are reviewed.


## Item 20 / 27 / 28 / 29 evidence disposition — 2026-12-05

Artifact-level review of `signed-rls-purpose-lifecycle-47503836446` (artifact 15925748355) confirms:
- `negativeAssertionMatrixStatus=PASS`, with eight passing cases: expired assertion, forged signature, altered tenant, altered purpose, wrong backend PID, wrong transaction ID, wrong request ID, and replay into a later transaction.
- The script also tests absence of a valid signed assertion/raw-GUC forgery, valid original transaction-bound assertion, valid auth/system/backoffice/api-key/field purposes, cross-tenant write denial, revoked field session, and fixture/key cleanup.
- `keyLifecycleStatus=PASS`: disposable random test keys prove dual-key overlap, old-key expiry, explicit old-key revocation, and future `not_before` rejection. No production key was read, changed, or rotated.

Accordingly, item 20 is upgraded to CLOSED for the signed-context negative matrix on the disposable PostgreSQL 18.7 acceptance environment. Item 29 moves from OPEN to PARTIAL: lifecycle mechanics pass with synthetic keys, while production rollout/rollback compatibility across independently deployed instances remains unproven and no production rotation is claimed.

The same run's HTTP tenant-matrix logs show passing probes for:
- Cross-tenant session revocation (IDOR), with the foreign session remaining active.
- Cross-tenant membership role update with forged body fields (BOLA/mass assignment).
- Work-order mass assignment of tenant, creator, role and admin fields, with authenticated context retained.
- Host-only Secure/HttpOnly/SameSite=Strict cookie, CSP/security headers, hostile CORS origin not reflected, and cross-site logout without the ambient cookie leaving the session active.

Items 27 and 28 therefore move from OPEN to PARTIAL, not CLOSED: SQL injection, privilege escalation, browser-executed XSS/CSRF, and full session expiry/revocation matrices remain outstanding.

### Updated Section 2 / global tally

- Section 2: CLOSED 10 / PARTIAL 10 / OPEN 3 / BLOCKED 0 (23 total).
- Global ledger: CLOSED 22 / PARTIAL 17 / OPEN 136 / BLOCKED 67 (242 total).
- Item 35 remains OPEN. A new source-inventory-driven test, `backend/test/admin-route-rbac-matrix.test.js`, now enumerates the 43 unique API inventory entries marked `scope=admin`, requires each to deny a real member session with 403/FORBIDDEN, and checks one structured denial plus one valid audit-chain event per route. It intentionally avoids owner-side mutations across all routes. This test has been committed, but no fresh CI execution for the new test has yet been observed; item 35 is not upgraded.
- The ledger and status documents were synchronized to these dispositions. The subsequent documentation/test commits are newer than the referenced acceptance run and must receive fresh CI before the branch can be declared fully revalidated.


## Item 35 closed from current-head CI — 2026-12-05

Current-head OpsCore CI run `47511751525`, job `145648390300`, completed the backend release regression suite successfully. The exact test records in its log are:
- `admin-route-rbac-matrix.test.js`: 1 test, 1 pass, 0 fail, 0 skipped.
- `audit-chain-order.test.js`: 4 tests, 4 pass, 0 fail, 0 skipped (includes post-write tamper detection).
- `security_scopes.test.js`: 3 tests, 3 pass, 0 fail, 0 skipped (member denial and owner-positive control).

The new admin matrix reads the source-derived API inventory and exercises all 43 unique routes marked `scope=admin` using a real non-admin member session. It requires HTTP 403 / `FORBIDDEN` on every route, exactly 43 `SESSION_ROLE_FORBIDDEN` authorization decisions, exactly 43 `authorization_decision` audit events, and a valid audit chain. Independent source reconciliation on this branch found 43 admin `requireScope(c,'admin')` guard occurrences and 43 admin inventory entries. The existing positive owner control reaches the Stripe provider-disabled 409 response; no owner-side mutations were run across the 43-route matrix.

Item 35 is therefore upgraded to CLOSED. This closes the API admin-entrypoint inventory/RBAC/audit requirement represented by the 43 source-inventoried routes and the existing audit tamper test; it does not claim that every admin business operation was positively executed.

### Updated tally after item 35

- Section 2: CLOSED 11 / PARTIAL 10 / OPEN 2 / BLOCKED 0 (23 total).
- Global ledger: CLOSED 23 / PARTIAL 17 / OPEN 135 / BLOCKED 67 (242 total).
- Remaining Section 2 OPEN items are #31 and #32 only. Their runtime canary and complete artifact-sweep evidence is still pending on the latest branch head.
- The Section 2 ledger JSON, Markdown ledger, and status document were synchronized to this evidence. These documentation commits are newer than the test run and require fresh current-head CI; the backend test evidence above is bound to the code/test head `aa6d427fa8e9ee9797258d04bcf0ee6737eae47a`.


## Current-head PostgreSQL catalog and synthetic canary revalidated — 2026-12-05

Fresh OpsCore CI run `47512013063` is associated with the current branch head at the time of execution. Its live PostgreSQL 18.7 job `145649234088` completed the Section 2 gates and uploaded SHA-256-verified artifacts:

- Section 2 catalog/privilege artifact `15929263601`, report SHA-256 `6b0bd2a34a9b598fab4828996b60abae5adcc6bf086165d8713d5cd2bc21aa63`, source merge commit `d733850f152df321f530fc8b8f6e504e4de21683`, status PASS, ten checks PASS.
  - 127 tenant-key tables: ENABLE RLS + FORCE RLS; all 127 have policies.
  - 263 policies, including 130 restrictive signed boundaries; zero missing policies/boundaries, raw-GUC policies, or unexpected owners.
  - 138 application tables × 3 restricted roles = 414 effective table privilege entries; zero elevated entries and zero runtime/worker/migrator table owners.
  - Runtime/worker/migrator database and schema CREATE denied; migrator is NOLOGIN and has INHERIT FALSE / SET TRUE membership.
  - 24 application functions across `neondb_owner` and `opscore_auth_definer`; zero PUBLIC EXECUTE; per-function effective runtime/worker/migrator ACLs present; default function ACLs for both owners have PUBLIC EXECUTE revoked and no missing owners.
  - Transaction-local GUC cleanup and reconnect test PASS.
- Signed RLS/key lifecycle artifact `15929149079`, SHA-256 `62250cf4e1f5f2fa6bdfbca5ea5c3a1e9743468ede637d66c31417c4a2ecfdd6`: eight negative signed-context probes PASS; dual-key overlap, old-key expiry, old-key revocation and future `not_before` enforcement PASS; cleanup PASS.
- Synthetic secret-canary artifact `15929114208`, SHA-256 `b35645c064441dc534599375d26da5d166fb34e217b9565ef8b4cb91fc806d56`: all eight redaction/scanning surfaces PASS; 212 files scanned, zero scan errors; scanner negative control detected. Canary classes were random synthetic tenant HMAC and backup encryption keys only. No production keys or credentials were read or changed.

These current-head artifacts close items 21, 22, 26, 31 and 32. Together with the already-accepted #20 negative matrix and #35 admin route matrix, Section 2 now has 16 CLOSED / 7 PARTIAL / 0 OPEN / 0 BLOCKED. Remaining PARTIAL items: #13, #17, #19, #27, #28, #29 and #34.

### Updated global tally

- Section 2: CLOSED 16 / PARTIAL 7 / OPEN 0 / BLOCKED 0 (23 total).
- Global ledger: CLOSED 28 / PARTIAL 14 / OPEN 133 / BLOCKED 67 (242 total).

The JSON ledger, Markdown ledger and Section 2 status document have been synchronized. The subsequent documentation commits require their own fresh current-head CI before final closure. No production secret, database, deployment, main branch or PR #667 was changed.


## Follow-up: exact pool callsite inventory and workflow revalidation

The current branch includes commit `e78373ebffd49a0c9d98be4c45905f0953038584`, which expands the #19 source inventory to detect both direct `pool.query/connect` and `getPool().connect()` use. The explicit allowlist now includes the worker's `pg-sync-worker.js` connection acquisition. This is a source-inventory hardening change, not proof that every worker operation is tenant-isolated; #13 and #19 remain PARTIAL until the current-head CI proves the new scanner and the complete transaction-context lifecycle.

On the preceding head `9ba774377e50995591ca70d395f1c7f6cdabe1ea`, OpsCore CI run `47513635692` completed:
- `verify`: SUCCESS; `stage2-tenant-isolation-inventory.test.js` 2/2, `vercel-deploy-hold-gate.test.js` 13/13, `vercel-deploy-oidc-scope.test.js` 5/5.
- Real PostgreSQL 18/PostGIS acceptance: SUCCESS.
- The self-hosted-compose fresh-db acceptance job: SKIPPED; not counted as PASS.
- Demo migration `47513635625`: SUCCESS.
- Combined authenticated PostGIS browser acceptance `47513635731` and Vercel deploy-bound PostgreSQL acceptance `47513635725` were still running at the time of this record; no result is inferred.
- The Docker clean install/backup/restore/attachment persistence job in run `47513635689`: SUCCESS.
- Preview Neon and production PITR jobs were SKIPPED; no preview or production credential/restore evidence is inferred.

Because commit `e78373e` changed the scanner after that run, all these results are historical evidence only and must not be attributed to `e78373e`. A new current-head run is required. Ledger counts remain Section 2: 16 CLOSED / 7 PARTIAL / 0 OPEN / 0 BLOCKED; global: 28 CLOSED / 14 PARTIAL / 133 OPEN / 67 BLOCKED. No status was promoted by this note.


## Item 17 implementation update — transaction-bound adapter context

The adapter's legacy backend-session assertion was replaced on the security branch with an explicit transaction boundary:
- acquireTenantClient now issues BEGIN, reads pg_backend_pid() and pg_current_xact_id(), and signs the assertion against both identities.
- Signed payload, signature, request ID, tenant, organization, user and access-mode GUCs are set with transaction-local scope (set_config(..., true)).
- releaseTenantClient ends the transaction, clears any legacy session-scoped residue, runs RESET ALL, checks tenant and signed-context GUCs are absent, and destroys the connection if cleanup cannot be proven.
- The pool-reuse regression now decodes the assertion claims and requires binding_scope=transaction, a numeric transaction ID and a valid backend PID.
- The Stage 2 source contract now requires transaction identity, transaction-local GUCs, COMMIT, RESET ALL, residual checks and destroy-on-failure.

Commits: adapter transaction-bound migration 45b72425fad3e56a99116f8f3393559131326b76; live pool assertion 7f77e199ef989505cc845eb19b3dbb1af3751945; legacy residue cleanup 2c13ff9ca4e06ae6070aa535e320217dea3e41ef; static contract 551ebf4ffcd1b5aa0efce82f665c80458c1ebb7e; status documentation 86350cd26396a2ca8421029082dbed953571ea6b.

**Disposition remains PARTIAL.** No local or remote PostgreSQL test execution has been observed for these new commits. Workflow-run lookup for the preceding head returned no associated runs; that is not a pass. The new code must pass the live PostgreSQL 18 pool-reuse, rollback, crash-after-bind and Section 2 source gates on the exact final head. This update does not certify all possible external consumers or close item 17.
