# OpsCore Global Outreach — Engineering Specification

**Status:** Proposed target architecture; documentation only  
**Snapshot baseline:** `main` at `52ffbc0951dd6c2bb1ad3853c889a6d70d113545`  
**Date:** 2027-01-01  
**Scope:** Owner-reviewed B2B outreach across email and permitted social/community channels.

> This document is a design and acceptance contract. It does not certify implementation, provider approval, deliverability, production readiness, legal compliance, throughput, or live sending. Every capability must be evidenced separately.

## 1. Product objectives and non-goals

### Objectives
1. Manage qualified business leads and their provenance.
2. Enforce contact eligibility and suppression at the last responsible moment before dispatch.
3. Orchestrate campaigns through a durable, observable, recoverable workflow.
4. Support multiple email providers behind a stable adapter contract.
5. Support social channels only through documented, authorized APIs or human-assisted workflows.
6. Make every consequential action attributable, reviewable, and auditable.
7. Separate internal task acceptance from provider acceptance, delivery, reply, and commercial conversion.
8. Support tenant isolation, least privilege, cost controls, and operational recovery.

### Non-goals
- Unsolicited bulk email, scraped-contact blasting, or treating public directory publication as marketing consent.
- Automating LinkedIn personal accounts, Discord user accounts/self-bots, or other prohibited account automation.
- Circumventing provider quotas, platform restrictions, blocks, or reputation systems.
- Guaranteeing inbox placement, delivery, reply, conversion, or a fixed external-provider throughput.
- Sending messages before explicit owner review and approval.
- Claiming a provider or channel is available merely because an adapter interface exists.

## 2. Architectural principles

- **Policy before dispatch:** every task is checked against current consent/permission, suppression, tenant policy, channel policy, and approval snapshot immediately before provider submission.
- **Durable intent:** persist the business intent and outbox event atomically before asynchronous processing.
- **At-least-once infrastructure, deduplicated business effect:** queues and webhooks may redeliver. Use stable idempotency keys, unique constraints, deduplication, and reconciliation. Do not claim universal exactly-once delivery to external providers.
- **Unknown is a first-class state:** if a request may have reached a provider but its response was lost, mark the outcome unknown and reconcile before retrying.
- **Capability-based UI:** show only features the connected account/provider has actually been verified to support.
- **Tenant-first authorization:** enforce tenant identity on the server and in database policies; never rely on UI filtering.
- **Evidence over assertions:** dashboards distinguish observed, provider-reported, inferred, and unavailable values.
- **Fail closed:** missing credentials, invalid signatures, missing approval, uncertain permission, or stale policy snapshots prevent dispatch.
- **Provider-neutral core:** campaign policy and state transitions must not depend on provider-specific response formats.
- **Modular monolith first:** retain clear domain boundaries in the current application; extract workers/services only when measured scale or isolation requirements justify it.

## 3. Logical components

1. **Experience/API:** authenticated UI, versioned REST endpoints, input validation, request correlation.
2. **Identity & tenant context:** users, tenants, memberships, roles, service identities, session validation.
3. **Lead intelligence:** organizations, contacts, contact points, sources, qualification evidence.
4. **Permission & suppression policy:** lawful basis/permission evidence, channel scope, purpose, expiry, withdrawal, suppression.
5. **Campaign domain:** campaign definition, segments, templates, locale variants, schedule, immutable approval snapshot.
6. **Orchestrator:** plans campaign work, applies quotas and scheduling, creates delivery intents.
7. **Outbox/queue/workers:** durable dispatch, leases, retries, backpressure, dead-letter handling, reconciliation.
8. **Provider adapters:** credentials, capability discovery, provider request/response normalization, provider-specific error classification.
9. **Webhook ingress:** signature verification, replay defense, durable event ingestion, deduplication.
10. **Analytics:** delivery funnel, provider health, operational SLOs, commercial outcomes.
11. **Audit/governance:** immutable append-only audit records, actor attribution, policy decisions, approval history.
12. **Operations:** alerts, dashboards, runbooks, backup/restore, incident handling.

## 4. Domain and data model

All tenant-owned records must carry a non-null `tenant_id`. Tenant-scoped foreign keys should include tenant identity where practical to prevent cross-tenant references.

| Entity | Required fields / invariants |
|---|---|
| Tenant | id, status, policy version, timezone, quotas, created_at |
| User / Membership | id, tenant_id, role, status, MFA/session metadata |
| ProviderConnection | id, tenant_id, provider, account reference, encrypted secret reference, scopes, status, verified_at |
| LeadOrganization | id, tenant_id, normalized domain, legal/display name, country, sector, fit status |
| Contact | id, tenant_id, organization_id, role/title, source and review status |
| ContactPoint | id, tenant_id, contact_id, channel, normalized address/handle, verification status |
| LeadSource | source type, canonical URL, observed_at, collected_at, reviewer, evidence hash |
| PermissionEvidence | subject, channel, purpose, jurisdiction, basis/permission type, source, captured_at, expires_at, withdrawn_at |
| Suppression | normalized contact point, channel/scope, reason, source, effective_at, expires_at if applicable |
| Campaign | tenant_id, goal, state, owner, audience definition, schedule, policy version |
| CampaignRevision | immutable content/audience/channel/provider revision and hash |
| TemplateRevision | locale, subject/body, variables schema, revision hash |
| Approval | reviewer, revision hash, limits, approved_at, expires_at, revoked_at |
| DeliveryIntent | stable business intent, campaign, recipient, channel, revision, idempotency key |
| DeliveryTask | queue state, availability, attempts, lease owner/expiry, provider connection |
| DeliveryAttempt | attempt number, request hash, provider response id, timing, outcome classification |
| ProviderEvent | provider event id, normalized event, received/occurred timestamps, signature verification |
| Conversation / Reply | provider thread/message references, source, privacy classification |
| Conversion | event type, evidence/source, attribution confidence, recorded_by |
| AuditEvent | actor, action, target, before/after hashes, reason, correlation id, timestamp |
| UsageLedger | tenant, provider, units, estimated/actual cost, source, period |

### Data integrity requirements
- Unique normalized contact-point keys within the appropriate tenant and channel scope.
- Unique provider event identity per provider connection where the provider supplies a stable event ID.
- Unique idempotency key for each business delivery intent.
- Foreign keys and check constraints for valid state values and tenant ownership.
- Indexes aligned to `(tenant_id, state, available_at)`, campaign lookup, recipient suppression checks, provider event deduplication, and audit time queries.
- Use cursor pagination for large lead, campaign, and event lists.
- Define data retention/deletion by category; preserve legally required suppression evidence without retaining unnecessary message content.
- Do not store provider secrets in ordinary application tables as plaintext. Store encrypted values or secret-manager references with rotation metadata.
- Do not log message bodies, access tokens, refresh tokens, API keys, or sensitive recipient data unless explicitly justified and protected.

## 5. Delivery state machine

Canonical internal states:

`draft → validating → awaiting_approval → approved → scheduled/queued → processing`

From processing:
- `submitted`: provider explicitly accepted the request.
- `retry_scheduled`: retry is safe and classified as transient.
- `failed_permanent`: provider or policy returned a permanent failure.
- `unknown_outcome`: request may have been accepted but the outcome is not known.
- `suppressed`: policy prevented dispatch.

Provider-reported outcomes after submission may include:
`delivered`, `deferred`, `bounced`, `complained`, `unsubscribed`, `replied`, `delivery_unknown`.

Rules:
1. `submitted` is not `delivered`.
2. Opens are optional, privacy-sensitive, and unreliable; do not use them as the primary success measure.
3. A reply or conversion is a separate event, not a delivery state overwrite.
4. A permanent bounce or complaint must update suppression policy according to the applicable channel rules.
5. An unknown outcome cannot be blindly retried. First query provider status or reconcile using provider message/event identifiers where available.
6. State changes are append-audited with actor/source, prior state, new state, reason, and timestamps.
7. Late or out-of-order provider events must be applied idempotently without regressing terminal facts.

## 6. Dispatch transaction and idempotency

Use a transactional outbox:
1. In one database transaction, persist the approved delivery intent and outbox event.
2. A dispatcher claims outbox rows using short leases and concurrency-safe locking.
3. Create or claim a delivery task using a stable idempotency key.
4. Re-run eligibility and suppression checks immediately before dispatch.
5. Record an attempt before making the external call.
6. Call the provider with a stable idempotency key when supported.
7. Persist provider message identifiers and response classification.
8. If the response is ambiguous, move to `unknown_outcome` and reconcile; do not blindly switch providers.
9. Process provider webhooks through a separate durable ingress path.

Suggested key composition: hash of tenant, campaign revision, recipient contact-point identity, channel, and logical step identifier. Do not include transient attempt number.

The system can guarantee deduplication of internal intent and processing. It cannot universally guarantee exactly-once external delivery where a provider offers no idempotency or status lookup.

## 7. Provider adapter contract

Every adapter must implement or explicitly declare unsupported:
- `getCapabilities()`
- `validateConfiguration()`
- `healthCheck()`
- `send(message, idempotencyContext)`
- `getStatus(providerMessageId)`
- `verifyWebhook(headers, rawBody)`
- `normalizeWebhook(event)`
- `classifyError(error)`
- `getQuotaOrLimits()`
- `disconnect()`

Capability metadata must include:
- channel and message types;
- send and status-lookup support;
- delivery, bounce, complaint, unsubscribe, and reply events;
- provider-side idempotency support;
- rate/quota source and last verified time;
- required OAuth scopes or API permissions;
- account approval/verification state;
- region/retention constraints where known.

Never infer a capability from a UI control or adapter name. Unknown values remain `unknown`, not `false` or zero.

## 8. Routing and failover

Routing inputs: verified account state, capability match, policy, provider health, quota headroom, region, message type, tenant preference, cost, and previous submission state.

- Failover is allowed only when the prior attempt is known not to have been accepted.
- Never use failover to evade provider restrictions, account suspension, complaints, or rate limits.
- Respect provider retry headers and documented quotas.
- Keep provider selection and decision reasons in the audit trail.
- Allow tenant-level pinned-provider policy.
- Apply circuit breakers and bulkheads per provider connection.
- Do not route a recipient to a new provider solely because the first provider's result is unknown.

## 9. Consent, permission, privacy, and suppression

This product is not a permission bypass. Publicly listed contact data is not automatically consent to marketing.

Each contact point must have a documented eligibility decision for the specific purpose and channel. Store source/provenance, jurisdiction, permission or lawful-basis classification, date, scope, expiry, withdrawal, and reviewer where relevant.

Before every dispatch:
- resolve the current suppression state;
- check channel and purpose scope;
- check withdrawal/expiry;
- check campaign approval and revision hash;
- check local time/quiet-hour policy if configured;
- check provider and tenant limits;
- record the decision and policy version.

Unsubscribe and suppression must be idempotent and take effect before any subsequent dispatch. Complaints and hard bounces must be handled conservatively. Provide a clear human path for data access, correction, deletion, and objection requests where applicable. Obtain jurisdiction-specific legal review before enabling outreach in a market.

## 10. Human approval model

Approval is bound to an immutable snapshot containing:
- audience membership hash and count;
- exclusions and permission-policy result;
- template revision and locale;
- links and attachment hashes;
- channel and provider connection;
- schedule and timezone;
- per-campaign and per-tenant send caps;
- expected cost estimate;
- approver identity and timestamp.

Any material change invalidates the approval. The dispatch worker must verify the approved snapshot hash and current policy again. A user with campaign-edit permission must not implicitly gain approval permission.

## 11. Queue and worker design

Logical queues:
- transactional notifications;
- owner-approved outreach;
- scheduled campaign work;
- provider webhooks;
- reconciliation;
- analytics/reporting;
- dead-letter/manual repair.

Required mechanics:
- durable persistence;
- atomic claim/lease;
- lease expiry and safe reclaim;
- bounded attempts and exponential backoff with jitter;
- provider-specific rate limiting;
- per-tenant fair scheduling;
- backpressure and queue age limits;
- dead-letter reason and replay authorization;
- graceful shutdown;
- worker heartbeat and concurrency caps;
- poison-message isolation.

Do not use an in-memory timer or a short-lived serverless request as the sole durable scheduler. Vercel request handlers may enqueue or expose status; long-running dispatch needs a suitable durable queue and worker runtime.

## 12. Webhook security and processing

- Verify signature against the raw request body before parsing or acting.
- Enforce timestamp/replay windows where supported.
- Store verified event envelope before asynchronous processing.
- Deduplicate provider event IDs; where absent, use a deterministic fingerprint and document its limitations.
- Handle event reordering and duplicate delivery.
- Bound body size, parsing time, and per-provider ingress rates.
- Never trust tenant IDs supplied by an unverified payload; resolve tenant through the provider connection.
- Keep raw payload retention minimal and encrypted/redacted.
- Provide replay tooling restricted to authorized operators and audit every replay.

## 13. API contract

Versioned endpoints (illustrative; confirm existing route conventions before implementation):
- `POST /api/v1/outreach/leads`
- `GET /api/v1/outreach/leads`
- `POST /api/v1/outreach/campaigns`
- `POST /api/v1/outreach/campaigns/{id}/validate`
- `POST /api/v1/outreach/campaigns/{id}/approve`
- `POST /api/v1/outreach/campaigns/{id}/schedule`
- `POST /api/v1/outreach/campaigns/{id}/pause`
- `GET /api/v1/outreach/deliveries/{id}`
- `GET /api/v1/outreach/providers`
- `POST /api/v1/outreach/providers/{id}/connect`
- `POST /api/v1/outreach/webhooks/{provider}`
- `GET /api/v1/outreach/analytics/campaigns`

Requirements:
- OpenAPI contract, schema validation, consistent error envelope, request IDs, pagination, authorization, rate limits, and idempotency for mutation endpoints.
- Never expose secret values or raw provider credentials in responses.
- Use optimistic concurrency or revision preconditions for mutable campaign resources.
- Return 202 for accepted asynchronous work, with an operation resource; do not imply provider submission or delivery.

## 14. Security and tenant isolation

- Enforce tenant membership and resource ownership in every server-side operation.
- Use database RLS where supported, with explicit transaction-scoped tenant context and fail-closed behavior.
- Test missing, forged, stale, and cross-tenant context.
- Separate human user and worker/service identities.
- Use least-privilege OAuth scopes and provider permissions.
- Encrypt secrets at rest and in transit; support rotation and revocation.
- Protect against CSRF, SSRF, injection, mass assignment, replay, privilege escalation, and unsafe redirects.
- Apply MFA/step-up authentication for secret changes, provider connection, approval, and bulk-impact actions.
- Keep audit events append-only and exportable.
- Define incident response for credential compromise and provider abuse.

## 15. Observability and operations

Metrics:
- API latency P50/P95/P99 and error rate;
- queue depth, oldest age, lag, lease expiry, retries, DLQ;
- worker throughput, concurrency, memory, and crash count;
- provider latency, throttles, auth failures, and error classes;
- webhook verification failures, duplicates, and processing delay;
- accepted, delivered, bounced, complained, unsubscribed, replied;
- cost per provider, tenant, campaign, and successful outcome.

Every request/task/event must carry correlation IDs linking tenant, campaign, intent, task, attempt, and provider event. Redact secrets and sensitive content.

Alerts should be actionable and tied to runbooks: auth failure, provider outage, queue age, DLQ growth, complaint/bounce spike, webhook signature failures, database saturation, and backup/restore failure.

## 16. Performance, capacity, and SLOs

All values below are proposed acceptance targets for a named test environment, not current measurements and not external-provider delivery promises.

| Area | Initial target |
|---|---:|
| Read API latency | P95 ≤ 250 ms; P99 ≤ 800 ms |
| Mutation/API enqueue | P95 ≤ 400 ms; P99 ≤ 1 s |
| Internal webhook acknowledgement | P95 ≤ 300 ms after verification/persistence |
| Control-plane availability | 99.9% initial target; 99.95% only after operational evidence |
| Accepted internal intent loss | 0 in crash/recovery tests |
| Duplicate internal delivery intent | 0 in idempotency tests |
| Audit coverage | 100% of privileged and state-changing actions |
| Queue recovery | recoverable after worker restart without lost accepted tasks |

Load-test tiers are synthetic system-capacity tests, not send-volume recommendations:
- Tier A: 10k queued tasks/day;
- Tier B: 100k queued tasks/day;
- Tier C: 1m queued tasks/day.

Test queue creation, provider-independent orchestration, database pressure, event ingestion, tenant fairness, and recovery separately. External sends must remain within actual provider quotas and approved recipient eligibility.

Record environment, dataset size, concurrency, duration, warm/cold state, provider mock vs live mode, hardware/plan, P50/P95/P99, throughput, errors, and cost. Never extrapolate a mock-provider benchmark into a live delivery claim.

## 17. Resilience and recovery

Define RPO/RTO per environment and prove with restore drills. Initial proposed targets: RPO ≤ 5 minutes and RTO ≤ 60 minutes, subject to actual Neon/Vercel plan capabilities and tested recovery paths.

Required failure-injection cases:
- worker crashes before provider call;
- worker crashes after provider accepted but before local acknowledgement;
- network timeout with ambiguous provider outcome;
- expired OAuth token;
- provider 429/5xx/4xx;
- duplicate and out-of-order webhooks;
- queue lease expiry;
- database disconnect;
- suppression/withdrawal while a task is queued;
- approval revoked or campaign revision changed;
- cross-tenant resource and event attempts.

Each case must define expected state, retry eligibility, audit evidence, and operator action before execution.

## 18. UI requirements

Workspaces:
- Campaigns and approval inbox;
- Lead intelligence and provenance;
- Provider connections and health;
- Delivery operations and dead-letter review;
- Analytics and conversion;
- Audit and policy administration.

UI must support Arabic RTL and English LTR, keyboard navigation, accessible labels, responsive layouts, filter/sort/cursor pagination, clear empty/error states, live or explicitly timestamped status, and visible distinction between provider-reported facts and estimates.

Never show a green "delivered" state for a provider-accepted request. Show "submitted/accepted by provider" until a delivery event or authoritative status confirms delivery.

## 19. Acceptance gates

A feature is complete only when all applicable evidence exists:
1. implementation commit and file inventory;
2. unit and adapter contract tests;
3. integration tests with controlled provider fixtures;
4. live provider smoke test using owner-authorized account and test recipient, if claimed;
5. tenant-isolation and authorization tests;
6. permission/suppression/approval tests;
7. duplicate, retry, timeout, and unknown-outcome tests;
8. webhook signature/replay/deduplication tests;
9. load report with raw measurements and environment metadata;
10. operational logs, metrics, alerts, and runbook;
11. backup/recovery evidence where persistent state is introduced;
12. explicit unresolved and unverified list.

CI passing is necessary but not sufficient for production readiness or external delivery proof.

## 20. Delivery phases

- **P0 — Repository audit:** inventory current routes, adapters, migrations, tests, worker runtime, and PR overlap.
- **P1 — Safety foundation:** permission model, suppression, approval snapshot, outbox, delivery state machine, idempotency.
- **P2 — Email baseline:** repair Gmail branch; contract tests; add providers only after capability and credential review.
- **P3 — Campaign workspace:** lead provenance, segments, template revisions, approvals, scheduling, pause/resume.
- **P4 — Event truth:** signed webhooks, normalized provider events, reconciliation, analytics.
- **P5 — Social channels:** approved APIs and human-assisted workflows only.
- **P6 — Scale certification:** failure injection, load tests, recovery drills, cost and operational certification.

## 21. Repository-specific known baseline (2027-01-01 snapshot)

- Main `backend/src/adapters/notifications.js` documents and implements provider keys for email `resend|sendgrid|mailgun|none`; it also documents Twilio SMS and WhatsApp. This is source-level support, not proof of live credentials, account approval, or delivery.
- PR #1338 is open and unmerged. Its description reports consent/dispatch migrations, a throttled worker and opt-in/unsubscribe routes. It explicitly states the worker is not started by the PR, webhook ingestion for bounce/complaint is absent, there is no campaign composer UI, and migrations 129/130 are not applied. These are PR-author claims and must be verified against branch code/CI before acceptance.
- PR #1339 is a draft and unmerged. It proposes Gmail API support and setup documentation. Its description says no OAuth consent/callback flow, no live sending, and CI pending. The branch must be reviewed and its current source/tests repaired or rejected before merge.
- PR #1341 is the separate MapTiler map change and is outside this outreach documentation branch. Do not modify, rebase, or merge it as part of this work.
- No live sending, OAuth setup, migrations, production DB change, deployment, or provider expansion is performed by this documentation change.

## 22. Definition of done

The platform may be described as production-ready only for the exact scope supported by current, reproducible evidence. Provider availability, legal permission, throughput, deliverability, security certification, and disaster recovery must each be independently proven. Unknown remains unknown; recommendations remain recommendations.
