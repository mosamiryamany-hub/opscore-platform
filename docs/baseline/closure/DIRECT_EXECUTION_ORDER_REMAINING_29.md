# Direct execution order — close the remaining 29 PARTIAL ledger items

**Authority:** This is an execution directive, not a status change. The authoritative ledger remains `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`. Do not change any item to CLOSED merely because code was added, a PR merged, or CI passed. Every closure must cite reproducible evidence generated against the exact current `main` SHA.

## Non-negotiable execution rules

1. Work from the current `main`; reuse existing implementations from branches and history before writing replacements.
2. For each item: inspect code and prior branch implementations; identify the smallest safe delta; add a regression test; run the relevant isolated acceptance test; merge only after required checks pass; then rerun/verify on the new `main` SHA.
3. Record exact commit SHA, workflow/run/job IDs, commands, outputs, and remaining external dependencies in the evidence field. Keep PARTIAL/OPEN/BLOCKED when evidence is incomplete.
4. Never write to Production Neon, production data, or B2 objects as part of CI. Neon production probes remain read-only. No secrets in chat, logs, or artifacts.
5. Do not claim production, legal, buyer, device, or off-host recovery acceptance from CI-only evidence. Escalate any required customer/owner/external approval as an explicit blocker.
6. Update both JSON and generated Markdown ledger through the repository's canonical generator; do not hand-edit Markdown rows. Recompute all 242 totals after every accepted batch.

## Remaining 29 items — ordered execution queue

### Batch A — tenant isolation and security (11)
- **13** Tenant A/B isolation: adversarial live PostgreSQL tests across HTTP, workers, background jobs, cache, and every tenant-bearing data path; prove cross-tenant reads/writes fail.
- **16** Client cleanup: prove RESET ALL plus residual tenant/session-context verification on success, error, rollback, timeout, and connection reuse.
- **17** Session GUC safety: inventory every literal and dynamic GUC write across JS and SQL; prove transaction-local binding and cleanup on COMMIT/ROLLBACK; reject unreviewed session-scoped writes.
- **19** Pool bypass: complete per-file inventory of raw pool.query/connect; classify and constrain every call; enforce a merge-base regression gate.
- **20** Signed context: invalid, expired, forged, wrong-tenant, replayed, and missing signatures must fail closed in live PostgreSQL/HTTP tests.
- **21** FORCE RLS: enumerate all sensitive tables and prove FORCE RLS plus tenant isolation under runtime, worker, and non-owner roles.
- **22** Role separation: prove runtime, worker, migrator, and acceptance roles have only their required grants; reject superuser/BYPASSRLS runtime paths.
- **24** SECURITY DEFINER: audit static and dynamic definitions, pin search_path, and prove effective privileges/EXECUTE grants.
- **25** A7 CI gate: strict scan must fail on an unpinned definition and pass only when every definition is pinned; make the gate required.
- **27** Injection/IDOR/privilege escalation: complete route and data-layer threat review with executable negative tests for SQLi, IDOR, mass assignment, and escalation.
- **28** Browser/session protections: CSRF, XSS, cookie, CORS, origin, and session-expiry tests across browser/API flows.

**Batch A exit:** all tests run against disposable PostgreSQL 18 with tenant A/B adversarial cases; role/grant and RLS inventories attached; no production DB writes.

### Batch B — recovery and external storage (3)
- **61** Atomic restore protocol: prove a complete, consistent restore using a disposable target and a verified snapshot.
- **62** Attachment swap failure: inject failure at every swap stage and prove rollback leaves the prior database and attachments consistent.
- **63** Database swap failure: inject failure before attachment activation and prove deterministic rollback and recoverability.

**Batch B exit:** local deterministic fault-injection tests first. Off-host B2 recovery remains BLOCKED until an explicitly authorized, separately controlled restore exercise is performed; do not upload, overwrite, or delete B2 objects under this directive.

### Batch C — maps, mobile and offline operation (6)
- **111** Map privacy: prove coordinates are not exposed through unauthorized API responses, logs, caches, analytics, or exports; test cache isolation and audit controls.
- **116** Mobile queue conflicts: test concurrent edits, conflict resolution, and server authority.
- **117** Idempotency: replay offline mutations and prove exactly-once effects/idempotent responses.
- **120** Session expiry: expire credentials during offline use and prove safe re-authentication without privilege carryover.
- **122** Offline replay: test ordering, partial failures, retries, duplicate delivery, and tenant boundaries.
- **124** Cache isolation: prove no cross-user or cross-tenant data survives account switch, logout, token expiry, or offline cache restore.

**Batch C exit:** automated API/mobile tests plus signed build and real-device matrix. Emulator or one local APK smoke test alone is not device qualification.

### Batch D — SSRF and observability (3)
- **154** SSRF: block loopback, private, link-local, metadata, IPv6, encoded, redirect, and alternate-IP targets; verify egress controls.
- **155** DNS rebinding: resolve/validate every hop and connection target; test rebinding, mixed DNS answers, redirects, and TOCTOU windows.
- **189** Grafana: assert every provisioned panel's actual query returns non-empty valid data; keep synthetic fixtures clearly labelled CI-only and obtain separate production telemetry evidence.

**Batch D exit:** negative SSRF/DNS tests pass in isolated network fixtures; Grafana panel coverage is 14/14 in CI and production monitoring remains separately evidenced.

### Batch E — security claims, legal and independent acceptance (6)
- **196** CodeQL/security findings: resolve or formally disposition every current finding on the target main SHA; attach SARIF and verify no accepted finding is silently hidden.
- **204** Release claims: remove unsupported approvals, certifications, locale, security, pricing, and production-readiness claims; retain only claims with linked evidence.
- **231** Independent review: obtain a named, independent review with scope, findings, remediation, and sign-off; internal CI is not independent review.
- **233** Buyer install/E2E: complete a clean buyer-controlled installation and end-to-end acceptance with recorded environment and outcome.
- **234** Buyer-held keys: prove buyer-controlled key custody and rotation without exposing secret material.
- **241** Final independent release acceptance: obtain external acceptance against the release candidate and bind the signed result to the final main SHA.

**Batch E exit:** legal/independent/buyer approvals must come from the relevant external parties; never synthesize or self-approve them.

## Current PR #820 handoff

PR #820 is the active implementation batch for items 17, 19, 25, and 189. It remains a draft until all required checks finish on its latest head and its inventories/tests are reviewed. The observed CI run has passed the 18-test closure-gate suite, PostgreSQL 18/PostGIS/pgvector isolated RLS+HTTP acceptance, local restore acceptance, Grafana 14/14, CodeQL, Cosign, and Disaster Recovery. Neon Preview and Production Neon PITR probes were skipped; they are not accepted as passed. Do not merge while any required check is pending or failing.

## Completion command

Execute batches A through E in the order above. For each item, either:
- close it only after reproducible evidence is bound to the new main SHA; or
- keep it PARTIAL/OPEN/BLOCKED and write the exact missing evidence, owner, and external dependency.

At the end, regenerate the 242-item ledger and final evidence index. Report the remaining non-CLOSED count honestly. **The objective is to close all 29 PARTIAL items, not to relabel them CLOSED.**
