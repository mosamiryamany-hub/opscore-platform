# Branch 245 — security/strict-github-oidc-host-allowlist-2026-11-13

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `5f769eb2a0966fb9e9faf9fcff5def84d594b52f` · Commit: 2026-11-13T11:22:49Z
- Ahead / Behind: **3 / 1136** · Compare: 3 files, 10 line changes
- PR: #68 closed, unmerged. CI on head: OpsCore CI #43416603958 SUCCESS; Digital Twin PostgreSQL #43416603947 SUCCESS; Vercel #43416603997 SUCCESS.
- Classification: **BRANCH_STRONGER (security restriction) / UNIQUE_PARTIAL (candidate)**

## Changed paths
- `.github/workflows/digital-twin-postgres-live.yml`
- `backend/test/request-vercel-trusted-oidc.test.js`
- `scripts/request-vercel-trusted-oidc.js`

## Technical comparison
Branch enforces an exact three-host allowlist for the GitHub Actions OIDC request URL: pipelines, results-receiver and token.actions.githubusercontent.com. Its tests reject arbitrary and unlisted subdomains. Current main instead accepts HTTPS subdomains matching a broad `*.actions.githubusercontent.com` pattern, explicitly to tolerate regional/rotating endpoint names. The branch is therefore stricter against unexpected subdomains, while main is more forward-compatible.

Workflow changes are older than the current main workflow and are not a candidate for wholesale replacement. The security behavior is a narrow candidate only; exact allowlist completeness must be checked against the current GitHub runner endpoints before adoption.

## Evidence and limitations
CI success is branch-head evidence, not proof of production OIDC exchange or Vercel trust configuration. PR #68 was intentionally closed unmerged. No current production request/endpoint telemetry was established in this harvest pass.

## Decision
Preserve as a **security-hardening candidate**, not a merge instruction. Compare current official GitHub OIDC request host inventory and test regional runner behavior before porting. Dependency and workflow-consumer audit remains open; **not deletion-eligible**. Documentation-only harvest; no main/PR/production/ledger changes.


## Direct source review addendum

The source-level comparison confirms the host policy difference, and reveals a second behavioral restriction: branch 245 hard-codes `EXPECTED_EVENT='push'`, while current main explicitly accepts both `push` and `workflow_dispatch`. Thus this branch would reject a manually dispatched production workflow even if its OIDC request host is otherwise valid. The branch's exact host set is `pipelines.actions.githubusercontent.com`, `results-receiver.actions.githubusercontent.com`, and `token.actions.githubusercontent.com`; main uses a constrained hostname-suffix regular expression for subdomains of `actions.githubusercontent.com`.

The branch test asserts rejection of an unlisted subdomain, but does not establish the complete currently used GitHub-hosted and self-hosted runner endpoint inventory or regional rotation behavior. Security posture is narrower, but not automatically superior: strict allowlisting needs an authoritative host inventory and a decision on manual dispatch. Do not port the branch's event restriction or replace main's URL validator without those compatibility checks.
