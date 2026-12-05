# Section 2 (items 13–35) — verified status

Generated: 2026-12-05. Every row below is re-checkable with the handle in the last column.
**Nothing is marked CLOSED here unless a remote artifact proves why.**

| Item | Subject | Status | Handle / why not closed |
| --- | --- | --- | --- |
| 13 | Files/GIS/notifications/DLQ/background tenant isolation | PARTIAL | Live Tenant A/B coverage missing for notification fanout and background workers. |
| 17 | Session-scoped GUC boundary | PARTIAL | Test claimed locally only; the five session-scoped call sites are not classified one-by-one on this branch. |
| 19 | `pool.query` / `connect` inventory gate | PARTIAL | Inventory claimed locally only; gate file absent from this branch. |
| 20 | Negative context matrix (PID/TXID/assertion reuse) | PARTIAL | PID, TXID and assertion-replay cases not implemented. |
| 21 | Live pg catalog FORCE RLS count | PARTIAL | 133/134 claimed locally only; no reproducible catalog dump on this branch. |
| 22 | Three-role superuser/bypass/create limits | PARTIAL | Effective + inherited + ownership privileges not audited; role attributes alone are insufficient. |
| 26 | Revoke PUBLIC EXECUTE (migration 081) | PARTIAL | Migration 081 is not on this branch; cannot be reviewed or applied. |
| 27 | HTTP attack round (SQLi/IDOR/mass-assignment/priv-esc) | OPEN | No adversarial HTTP run recorded for this commit. |
| 28 | Browser/session attack round (CSRF/XSS/CORS/cookies/expiry/revocation) | OPEN | No browser-level adversarial run recorded for this commit. |
| 29 | Live HMAC key lifecycle (dual-key overlap / expiry / revocation) | OPEN | Requires a governed key rotation on the live project; not performed. |
| 31 | Secret canary across every path | OPEN | No synthetic canary planted and traced through API/logs/errors. |
| 32 | CI logs and artifacts secret scan | OPEN | No artifact download + scan recorded for this commit. |
| 33 | Workflow permissions + environment protection | **CLOSED** | `docs/security/OIDC_APPROVED_WORKFLOW_SCOPES.md` + `backend/test/vercel-deploy-oidc-scope.test.js` (5 assertions incl. negative control) + live environment API state: `production` and `production-backup` both `required_reviewers` (mosamiryamany-hub) + `branch_policy` = `main` only. |
| 34 | Second least-privilege test principal | OPEN | No second GitHub/Vercel principal exists; the owner must create one. |
| 35 | Admin entrypoint adversarial review | OPEN | Admin entrypoint inventory + RBAC + audit-log tamper tests not written. |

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
