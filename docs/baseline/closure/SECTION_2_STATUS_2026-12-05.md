# Section 2 (items 13–35) — verified status

Generated: 2026-12-05. Every row below is re-checkable with the handle in the last column.
**Nothing is marked CLOSED here unless a remote artifact proves why.**

| Item | Subject | Status | Handle / why not closed |
| --- | --- | --- | --- |
| 13 | Files/GIS/notifications/DLQ/background tenant isolation | PARTIAL | Live Tenant A/B coverage missing for notification fanout and background workers. |
| 17 | Session-scoped GUC boundary | PARTIAL | `adapters/postgres.js#acquireTenantClient` now starts a transaction, binds signed context to `pg_backend_pid()` + `pg_current_xact_id()`, and sets all tenant GUCs transaction-locally; release commits, clears legacy session residue, runs `RESET ALL`, verifies no signed/tenant GUC remains, and destroys on cleanup failure. Added static and live pool-reuse assertions. Not CLOSED until PostgreSQL 18 CI executes these tests on the final reconciled head and all remaining session-context paths are verified. |
| 19 | `pool.query` / `connect` inventory gate | PARTIAL | Current-head fail-closed inventory gate passed; direct pool.query fallbacks in PgDatabase remain and require tenant-boundary review. |
| 20 | Negative context matrix (PID/TXID/assertion reuse) | CLOSED | Live PostgreSQL 18.7 artifact 15925748355: missing/raw-GUC, expired, forged signature, altered tenant/purpose, wrong PID/TXID/request ID and transaction replay all rejected; cleanup PASS. |
| 21 | Live pg catalog FORCE RLS count | CLOSED | Run 47512013063 artifact 15929263601: 127/127 tenant-key tables ENABLE+FORCE RLS; 263 policies, 130 restrictive signed boundaries; no missing policy/boundary, raw GUC or unexpected owner. |
| 22 | Three-role superuser/bypass/create limits | CLOSED | Run 47512013063 artifact 15929263601: role flags and migrator NOLOGIN/INHERIT FALSE/SET TRUE pass; DB/schema CREATE denied; 414 table-role entries over 138 tables, zero elevated grants/owners. |
| 26 | Revoke PUBLIC EXECUTE (migration 081) | CLOSED | Run 47512013063 artifact 15929263601: 24 functions across both app owners; zero PUBLIC EXECUTE; effective role ACLs and default ACLs for both owners complete with no missing owners. |
| 27 | HTTP attack round (SQLi/IDOR/mass-assignment/priv-esc) | PARTIAL | Live HTTP probes pass for session-revocation IDOR, membership BOLA/role mass-assignment and work-order tenant/creator/admin-field mass-assignment; SQLi and privilege-escalation remain. |
| 28 | Browser/session attack round (CSRF/XSS/CORS/cookies/expiry/revocation) | PARTIAL | HTTP probes pass for Secure/HttpOnly/SameSite=Strict cookie, CSP/security headers, hostile CORS rejection and cross-site logout without cookie; browser-executed XSS/CSRF and full expiry/revocation remain. |
| 29 | Live HMAC key lifecycle (dual-key overlap / expiry / revocation) | PARTIAL | Disposable PG18.7 synthetic-key drill passes overlap, old-key expiry/revocation and future not_before; no production key was read or rotated, and cross-deployment rollout/rollback remains unproven. |
| 31 | Secret canary across every path | CLOSED | Run 47512013063 artifact 15929114208: 8/8 source/log/error/API/backup canary surfaces PASS; synthetic keys only. |
| 32 | CI logs and artifacts secret scan | CLOSED | Run 47512013063 artifact 15929114208: 212 files scanned, zero scan errors, negative control detected; incomplete scans fail closed. |
| 33 | Workflow permissions + environment protection | **CLOSED** | `docs/security/OIDC_APPROVED_WORKFLOW_SCOPES.md` + `backend/test/vercel-deploy-oidc-scope.test.js` (5 assertions incl. negative control) + live environment API state: `production` and `production-backup` both `required_reviewers` (mosamiryamany-hub) + `branch_policy` = `main` only. |
| 34 | Technical substitute for second principal | PARTIAL | User decided not to add a second human. Active protect-main ruleset has no bypass actors and requires verify, vercel-contract-verify and isolated-postgres acceptance; OIDC is allowlisted. Secret-read denial, fail-closed deploy rejection and audit binding still need proof. |
| 35 | Admin entrypoint adversarial review | CLOSED | Current-head OpsCore CI run 47511751525: 43/43 inventory routes denied member sessions; 43 structured deny decisions and 43 chained audit events; audit tamper detection 4/4 and owner-positive control pass. |

## Item 33 — what the evidence proves, and what it does not

Proven:
1. `id-token: write` appears in exactly two jobs of `.github/workflows/vercel-deploy.yml`
   (`deploy`, `release-sigstore-pr-acceptance`). The workflow-level block grants only
   `contents: read`, so the seven remaining jobs cannot obtain an OIDC token.
2. The allowlist is written down with a justification per job, and the test fails if a
   third job appears or if the document drifts from the allowlist.
3. A negative control injects `id-token: write` into a real job and asserts the detector
   reports it, so the gate cannot silently pass.
4. `production` and `production-backup` now carry `required_reviewers` and a `branch_policy`
   limited to `main` (verified with `GET /repos/{owner}/{repo}/environments`).

Not proven (disclosed, not hidden):
- `prevent_self_review` is `false` on both environments because the repository has a single
  human account. Turning it on would make every production deployment unreviewable. A second
  reviewer account is required to raise this to a true two-person rule — that is item 34.


## Item 34 — accepted technical alternative (single-human constraint)

The owner explicitly decided that no second human principal will be added. This is not treated as a reason to invent a reviewer or claim two-person approval. The substitute control set is:

- Active GitHub ruleset `protect-main` (ID `26995740`), with deletion and non-fast-forward prohibited.
- Mandatory status contexts: `verify`, `vercel-contract-verify`, and `isolated-postgres-rls-and-http-acceptance`.
- `current_user_can_bypass=never` and no configured bypass actors in the ruleset.
- OIDC write permission limited to the two documented deployment/signing jobs.

Still required before #34 can close: a negative deployment test proving that production secrets are not exposed before required gates pass, an explicit deployment rejection when a gate fails, and a commit/run/deployment audit binding. No two-person review is claimed.
