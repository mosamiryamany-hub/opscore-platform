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
