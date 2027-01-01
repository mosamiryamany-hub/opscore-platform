# OpsCore Global Outreach — Repository Gap Analysis & Acceptance Plan

**Status:** Evidence-based preliminary inventory; source and CI follow-up required  
**Date:** 2027-01-01  
**Main baseline:** `52ffbc0951dd6c2bb1ad3853c889a6d70d113545`

## 1. Scope and method

This inventory distinguishes inspected main-branch source from unmerged PR descriptions. It is not a full code audit and does not certify runtime behavior. PR descriptions are author-provided claims, not independent test evidence.

Inspected:
- main `backend/src/adapters/notifications.js`;
- main `backend/package.json`;
- PR #1338 metadata and description;
- PR #1339 metadata and description;
- PR #1341 metadata and description;
- main ref SHA.

## 2. Confirmed from inspected source / GitHub metadata

1. Repository default branch is `main`; snapshot SHA is `52ffbc0951dd6c2bb1ad3853c889a6d70d113545`.
2. Main `backend/src/adapters/notifications.js` documents email provider keys `resend|sendgrid|mailgun|none`.
3. The same adapter header documents Twilio SMS and WhatsApp configuration.
4. Main `backend/package.json` uses CommonJS and Node engine `>=22.23.4 <23`; its test command is `node scripts/release-test-runner.js`, and it defines a Node test command.
5. PR #1338 is open and unmerged; its description reports newsletter consent/dispatch migrations, worker and opt-in/unsubscribe routes.
6. PR #1339 is draft and unmerged; its description proposes Gmail API support.
7. PR #1341 is open and unmerged and is a MapTiler maps change on a separate branch.

## 3. PR-declared scope and limitations (not independently certified)

### PR #1338
Its description reports:
- consent and dispatch schema/migrations 129 and 130;
- queue claim/mark/suppress/unsubscribe functions;
- throttled worker and RTL subscribe page;
- tests reported as 20 pass / 0 fail.

Its description also explicitly says:
- the worker is not started by this PR and requires a scheduler/daemon;
- bounce/complaint webhook ingestion is absent;
- there is no campaign composer UI;
- migrations 129 and 130 are not applied to any environment;
- throughput is provider-bound.

**Required follow-up:** inspect all changed files, verify migration ordering and schema compatibility, run tests from the PR head, verify worker lifecycle and lease semantics, test suppression races, and add signed provider webhook ingestion before any production claim.

### PR #1339
Its description reports Gmail OAuth refresh-token exchange and Gmail API send support, with tests and setup documentation. It also says:
- no OAuth consent/callback UI or token acquisition flow;
- no live sending;
- CI pending;
- it is provider support only, not a complete outreach UI.

**Required follow-up:** inspect current branch source/diff and tests; repair any source corruption; run syntax and targeted tests; verify OAuth state/redirect and token lifecycle design; ensure credentials remain server-side; perform live owner-authorized test only after user configures secrets and explicitly approves the test. Do not merge based on `mergeable=true`.

### PR #1341
Separate maps scope. It must not be modified or merged as part of outreach work. Preserve its branch and current changes.

## 4. Preliminary gap register

| ID | Capability | Current evidence | Gap / next proof | Priority |
|---|---|---|---|---|
| G-01 | Common provider contract | Main notification adapter exists | Formal capabilities/error/webhook/idempotency contract and adapter tests | P0 |
| G-02 | Existing email adapters | Main header lists Resend/SendGrid/Mailgun | Inspect implementation, error mapping, timeouts, response IDs, tests | P0 |
| G-03 | Gmail API | Draft PR #1339 | Branch repair, review, tests, OAuth lifecycle, owner-authorized live smoke | P1 |
| G-04 | Consent/suppression | PR #1338 claims backend work | Verify code and migrations; race/tenant tests; do not apply DB migrations without approval | P0 |
| G-05 | Durable outbox | PR #1338 claims queue behavior | Prove atomic intent/outbox, leases, crash recovery, idempotency, unknown outcome | P0 |
| G-06 | Worker runtime | PR #1338 says external scheduler required | Select and document durable worker host, health/heartbeat, shutdown and scaling | P0 |
| G-07 | Signed webhooks | PR #1338 says absent for bounce/complaint | Implement provider-specific signature verification, replay defense, dedupe, event normalization | P1 |
| G-08 | Campaign UI | PR #1338 says absent | Campaign composer, immutable revisions, approval inbox, pause/resume | P1 |
| G-09 | Lead intelligence | Not established by inspected files | Provenance, qualification, contact-point normalization, permission evidence | P1 |
| G-10 | Social integrations | Not established by inspected files | Verify official API access; build human-assisted workflows where restricted | P2 |
| G-11 | Analytics truth | Not established by inspected files | Separate accepted/delivered/bounced/complaint/reply/conversion facts | P1 |
| G-12 | Tenant isolation | Existing platform has broader tenant mechanisms, not assessed here | Prove RLS/context and outreach-specific cross-tenant isolation | P0 |
| G-13 | Performance/recovery | No outreach load/restore evidence inspected | Controlled load and failure-injection reports | P2 |
| G-14 | Compliance operations | Partial PR consent scope described | Jurisdictional policy review, retention, DSAR/objection process, audit | P0 |

## 5. Required test matrix

### Provider adapter
- missing credentials fail closed;
- malformed configuration rejected;
- network timeout and connection reset classified;
- 2xx response with provider message ID normalized;
- 4xx permanent vs 429/5xx transient classification;
- retry-after honored;
- no secret leakage in logs/errors;
- provider idempotency used only where supported.

### Queue and worker
- two workers cannot claim the same active lease;
- expired lease is reclaimable;
- crash before external request is safely retryable;
- ambiguous timeout enters unknown-outcome reconciliation;
- task retry does not create a new business intent;
- dead-letter replay requires authorization and is audited;
- campaign pause/approval revocation is enforced before dispatch.

### Permission and suppression
- no permission evidence => fail closed according to tenant policy;
- unsubscribe immediately blocks subsequent dispatch;
- suppression check repeated immediately before provider call;
- hard bounce/complaint creates appropriate suppression;
- cross-tenant suppression data cannot be read or mutated;
- withdrawn consent racing with queued task prevents dispatch.

### Webhook
- invalid signature rejected;
- replay/duplicate event has no duplicate side effect;
- event ordering does not regress terminal facts;
- unknown provider event retained safely for later mapping;
- payload size and request rate bounded;
- tenant resolved from verified provider connection, not payload-supplied tenant ID.

### UI and authorization
- campaign editor cannot self-approve without permission;
- reviewer approval binds to exact revision hash;
- edits invalidate approval;
- analyst cannot dispatch or alter credentials;
- status labels distinguish accepted from delivered;
- Arabic RTL/English LTR and responsive layout checks.

### Resilience and performance
- load tests at 10k/100k/1m queued-task tiers using synthetic recipients and mock provider;
- separately run a low-volume live smoke with owner-authorized test recipient;
- record P50/P95/P99, throughput, errors, queue lag, CPU, memory, DB connections, and cost;
- restart worker and database connection during processing;
- verify restore from backup in an isolated environment.

## 6. Execution order and change boundaries

1. Complete code/diff audit of PR #1338 and #1339.
2. Establish a provider contract and error taxonomy.
3. Repair or close out Gmail branch after review; no credentials in repository.
4. Establish outbox, idempotency, unknown-outcome reconciliation and worker lifecycle.
5. Verify consent/suppression race safety and tenant context.
6. Implement signed webhooks and normalized events.
7. Implement campaign UI and approval snapshots.
8. Add further providers one at a time.
9. Add social workflows only after exact API permission review.
10. Run security, performance, resilience, and operational acceptance.

No production database migration, live send, provider credential setup, deployment, PR merge, or direct main edit is authorized by this plan. Each requires a separate explicit approval.

## 7. Evidence record to complete per gate

For every gate attach:
- exact branch and commit SHA;
- changed file list;
- command and environment;
- test result and raw artifact/log reference;
- provider test mode (mock/sandbox/live);
- account and quota evidence without exposing secrets;
- date/time;
- reviewer;
- pass/fail/blocked/unverified;
- known limitations and remediation owner.

Do not copy a test result from a PR description as a verified result without rerunning or inspecting authoritative CI evidence.


## 8. Follow-up code review findings (2027-01-01)

The following findings were observed directly in the PR #1338/#1339 source snapshots. They are blockers, not inferred production incidents.

### PR #1338 — newsletter dispatch

**F-1338-01 — Campaign isolation is not enforced in the claim path (critical).**
- `newsletter-dispatch.js` calls `opscore_newsletter_claim(limit, worker)` without a campaign identifier.
- The SQL function claims every eligible queued row, with no `campaign_id` predicate.
- The worker's initial queue count is campaign-scoped, but the subsequent dispatch claim is global. Therefore a worker invoked for one campaign can claim rows belonging to other campaigns.
- Required fix: include and validate campaign scope in the claim function signature and query, pass it from worker through dispatchBatch, and test two campaigns with concurrent workers.

**F-1338-02 — Campaign content is not represented in the dispatch data model (high).**
- The worker accepts a subject argument and calls `sendEmail({ to, subject, text: subject, headers })`.
- The campaign table stores only `subject`; there is no approved body/template revision in the inspected migration.
- This sends the subject as the body and cannot represent an owner-reviewed message body or immutable template revision.
- Required fix: add versioned subject/body/template content and bind the exact revision hash to an explicit approval record before dispatch.

**F-1338-03 — Retry scheduling is not actually implemented (high).**
- `retryDelayMs()` exists but the dispatch path does not use it.
- Failed transient tasks are returned to `queued` immediately by `opscore_newsletter_mark_failed`; there is no `available_at`/next-attempt timestamp or durable delayed retry.
- Required fix: persist next-attempt time, honor provider Retry-After, apply capped exponential backoff with jitter, and prove retry behavior under repeated 429/5xx.

**F-1338-04 — Provider message ID normalization mismatch (medium).**
- Dispatch reads `result.id`; the Gmail adapter returns `messageId`, and the inspected notification adapters do not consistently return a common `id`.
- Required fix: define a normalized adapter response contract and persist provider message identifiers consistently.

**F-1338-05 — Queue claim is not campaign-scoped and does not bind completion to a lease owner (high).**
- Claim marks `locked_by`, but mark-sent/mark-failed functions update by campaign/email/status without checking worker identity or lease token.
- Required fix: use task IDs plus unguessable lease tokens, validate lease ownership on completion, and test stale-worker completion races.

**F-1338-06 — Confirmation link is a state-changing GET (medium).**
- `GET /confirm?token=...` confirms the subscription. Link scanners and email security prefetchers may visit GET links automatically.
- Required fix: use a safe confirmation landing page and require an explicit user POST action to confirm, or document and mitigate scanner behavior with a robust challenge.

**F-1338-07 — No provider webhook event ingestion (high).**
- The PR itself acknowledges bounce/complaint webhook ingestion is absent. Queue states cannot be treated as delivery truth.
- Required fix: signed provider-specific webhook ingress, replay defense, deduplication, event normalization and reconciliation.

**F-1338-08 — Public newsletter routes do not constitute B2B campaign management (scope gap).**
- The inspected routes cover public subscribe/confirm/unsubscribe; no authenticated lead management, campaign composer, reviewer workflow, or campaign analytics was identified in this PR diff.
- Required fix: build owner-only campaign and lead workspaces separately, with permission and approval controls.

### PR #1339 — Gmail provider

**F-1339-01 — Malformed source in notifications.js (critical).**
- The PR head contains a broken fragment beginning with a duplicate `postFormBasic` declaration followed by escaped source text and an undefined `lines` reference.
- This is a source-integrity/syntax blocker. PR #1344 contains a separate repair branch based on the PR #1339 head, rebuilt from the clean main adapter baseline.
- PR #1344 remains draft; no test result is claimed until CI or a controlled Node test run confirms it.

**F-1339-02 — Gmail readiness is configuration-only (medium).**
- Presence of OAuth values does not prove refresh-token validity, sender authorization, OAuth app state, Gmail API access or delivery.
- Required fix: preserve readiness wording as credentials-present/connectivity-unverified; add owner-authorized connectivity smoke and explicit sender verification without exposing tokens.

**F-1339-03 — No OAuth consent/callback lifecycle (scope gap).**
- Setup documentation explicitly states token acquisition and consent UI are not included.
- Required fix: implement secure state/nonce-bound authorization-code flow, exact redirect allowlist, encrypted refresh-token storage, revocation/reconnect lifecycle, and least-privilege scope review; otherwise retain a documented owner-managed setup procedure.

### Immediate acceptance blockers

Do not merge PR #1338 or PR #1339 based only on `mergeable=true`. Do not run worker or apply migrations to production. Resolve critical/high findings, add targeted regression tests, and obtain green authoritative CI before any merge consideration. PR #1344 is a repair proposal, not yet verified.


## 9. Remediation branches opened (2027-01-01)

- **PR #1344** — `fix/gmail-provider-source-integrity-20270101`: rebuilds the Gmail adapter section from the clean main adapter, removes the malformed duplicate fragment, corrects MIME/base64url escaping and recipient/header-injection validation, and adds a mock regression test. Current head: `4a2ea33df6ed391842c8f61c02eae67767bf512f`. At the latest check snapshot, SonarQube was queued; no completed passing test result was available. This remains draft and unverified.
- **PR #1345** — `fix/newsletter-campaign-scope-20270101`: adds campaign ID to the dispatch claim contract, filters the SQL claim by that ID, forwards it from the worker, and adds a regression test. Current head: `f32a80ac9cdf0d8be58e4376a7083f0d68d9473c`. At the latest check snapshot, 25 checks were present, most queued and one in progress; no final green result was available. This remains draft and unverified.
- **PR #1342** remains the documentation/gap-analysis PR and is draft. Its head includes this review update.
- PR #1338 and #1339 have top-level audit comments documenting blockers. Automated review-request actions are not available to the repository author on their own PRs; comments were used instead.

No merge, production deployment, database migration, worker invocation, credential setup, or live outbound send was performed. GitHub checks that are queued/in progress must not be reported as passed.
