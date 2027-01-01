# Backend & Infrastructure Remediation Backlog

Status: OPEN - official fix list. No item is closed by code alone.
Created: 2027-01-01
Isolated branch: `audit/backend-infrastructure-backlog-20270101`
Base: `main` @ `fd9212690646e2cf85ef9c9d91b8d10324b3a43a`
Production changes: NONE. No merge, no deploy, no main modification.

## Source and scope of this document

Derived from the independent read-only backend/infrastructure audit of 2027-01-01.
The figures below are as reported by that audit and are NOT re-verified by this commit:

- 275 API routes enumerated
- 2,174 tests recorded: 2,095 passed, 40 environmental failures, 39 skipped
- Authn/authz, webhook/DLQ/outbox design, monitoring, backup and self-deployment components reviewed
- No production or repository file changes were made by the audit

Closure rule: an item moves to CLOSED only with before/after evidence captured on an
isolated branch or an isolated environment. Writing code is not evidence of remediation.

## Open items

| # | Item | Risk | Priority | Status |
|---|------|------|----------|--------|
| 1 | RLS present on only 27 of 190 tables | Partial tenant isolation | CRITICAL | OPEN |
| 2 | Sensitive tables without RLS | Cross-tenant data exposure | CRITICAL | OPEN |
| 3 | Webhook deduplication held in memory | Not durable across processes/restarts | HIGH | OPEN |
| 4 | docker.sock exposure | Broad read access to container data | HIGH | OPEN |
| 5 | Backblaze B2 restore | Never proven in practice | HIGH | OPEN |
| 6 | Container resource limits / healthchecks | Incomplete coverage | MEDIUM | OPEN |
| 7 | Object storage permissions | Never tested in practice | OPEN | OPEN |
| 8 | Real PITR | Not proven | OPEN | OPEN |
| 9 | Network penetration test | Not performed | OPEN | OPEN |

## 1-2. Tenant isolation and RLS (do not start by adding RLS to 164 tables)

Required sequence, in order, on an isolated branch:

1. Inventory every table and relationship.
2. Classify each table by sensitivity and access path (user-facing, internal, operational, audit).
3. Decide per table: RLS required, FORCE RLS required, or deliberately exempt with a written reason.
4. Review table ownership, application roles and maintenance/scheduler roles.
5. Build Tenant A / Tenant B tests for read, write and delete on every protected table.
6. Roll out incrementally, never in one change, and never against production.

Definition of done: per-table classification committed; Tenant A/B read, write and delete
test output attached; exemptions justified in writing.

## 3. Webhook idempotency durability

Move deduplication out of process memory into shared durable storage:

- unique constraint on the provider event identity
- atomic claim on first delivery, safe under concurrency
- retry after process restart must not re-run a side effect
- evidence: concurrent duplicate delivery + restart test, before/after

## 4. docker.sock exposure reduction

- document the actual need for each use
- replace with a scoped API surface or a monitoring mechanism that does not grant broad
  container data access
- evidence: capability diff and the resulting permission set

## 5. Backblaze B2 restore proof

Restore a real backup into an isolated environment, verify file integrity, data integrity
and encryption, and record elapsed restore time and results.

## 6. Container hardening

CPU and memory limits, healthchecks for all six services, and restart/failure behaviour
tested and recorded.

## 7. Object storage permissions

Test in practice: anonymous read denial, scoped credential least privilege, signed-URL
expiry, and cross-tenant object access denial.

## 8. PITR proof

Real point-in-time restore of the production database through the authorized protected
path, with recorded timestamp, target point, result and elapsed time.

## 9. Network penetration test

Not performed. Must be scheduled and its report attached before any full production
readiness declaration.

## Test decision (unchanged)

2,095 passed, 40 environmental failures, 39 skipped.
Environmental failures alone do not establish product failure; a full suite pass is not
claimed until the affected tests are re-run in a complete environment with the required
dependencies present. Environment failures must be separated from product failures in the
evidence.

## Credentials

No secret, token or key may be committed to this repository or written to any run log.
Credentials exposed in any chat or ticket must be rotated at source before further use.

## GitHub upload blocker

The earlier branch/report upload was blocked by `401 Bad credentials`. Read access was
re-established before this branch was created; this commit is the first successful upload.
