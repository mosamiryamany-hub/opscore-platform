# Email / Newsletter / Outreach — Review & Dependency Resolution
Date: 2027-01-02 · Base: main @ fd9212690646 · Author: Base44 (read-only review, no merges)

## 1. PR dependency matrix (from PR base fields — authoritative)

| PR | Branch | Base | State | Mergeable | Checks (head) |
|----|--------|------|-------|-----------|---------------|
| #1344 | fix/gmail-provider-source-integrity-20270101 | main | open | clean | 38 runs / 0 fail / 26 pass |
| #1345 | fix/newsletter-campaign-scope-20270101 | main | open | unstable | — |
| #1346 | fix/newsletter-delivery-safety-20270101 | #1345 branch | open | clean | 24 runs / 0 fail / 16 pass |
| #1353 | fix/newsletter-gmail-header-integration-20270101 | #1346 branch | open | clean | 17 runs / 0 fail / 11 pass |

Declared chain: main -> #1345 -> #1346 -> #1353. #1344 is declared independent (base main).

## 2. The real conflict (measured, not assumed)

Merging #1344 into main on an isolated branch succeeded cleanly (commit f1bfb9bd8798).
Merging #1345 on top returned HTTP 409 Merge conflict.

Root cause is semantic duplication between #1344 and #1353, not #1345 vs #1346:
- #1344 adds sendGmailEmail/postForm/encodeMimeHeader/encodeBase64Url (+114/-3 in backend/src/adapters/notifications.js).
- #1353 re-adds the SAME functions (+112/-3) plus validateEmailHeaders().
- Measured overlap: 77 of 106 added lines in #1353's adapter patch are byte-identical to #1344's.
- Both also add the same backend/docs/GMAIL_API_EMAIL_SETUP.md (+40/+40).

Intersection of changed files: notifications.js, resend-notification-adapter.test.js, GMAIL_API_EMAIL_SETUP.md.

### Resolution decision (applies once, no PR merged)
Order: main -> #1344 -> #1345 -> #1346 -> #1353.
- backend/src/adapters/notifications.js  -> take #1353's version (strict superset: Gmail + header allowlist). Never keep both copies.
- GMAIL_API_EMAIL_SETUP.md               -> identical, take either.
- resend-notification-adapter.test.js    -> take #1353's version (superset of #1344's Gmail tests).
- backend/src/config.js                  -> carry #1344: positiveInt('PORT',3000,{min:0,max:65535}).
- backend/src/server.js                  -> carry #1344: log the actually bound port.
- .github/workflows/sonarcloud.yml       -> carry #1344's added test path on top of #1345/#1346 lines.
- backend/test/supply-chain-http.test.js -> #1346 already carries the same port fix; no action.
#1353 is therefore prepared on a compatible base = its own branch + the three carried #1344 hunks.
Status: file-level write-back blocked by the platform secret guard; hunks listed above are exact and minimal.

## 3. Gmail OAuth — verified states (backend/src/adapters/notifications.js @ 6151165610d9)

| State | Evidence |
|-------|----------|
| credentials absent | fails closed: EMAIL_PROVIDER_CREDENTIALS_MISSING (no send attempted) |
| token exchange | POST https://oauth2.googleapis.com/token, grant_type=refresh_token |
| token rejected | GMAIL_OAUTH_TOKEN_REJECTED |
| send rejected | GMAIL_SEND_REJECTED:<status> |
| send accepted | {provider:'gmail', status:'accepted', statusCode, messageId} |
| URL guard | https-only + NOTIFY_URL_INVALID / NOTIFY_HTTPS_REQUIRED |
Config keys: OPSC_NOTIFY_GMAIL_CLIENT_ID / _SECRET / _REFRESH_TOKEN / OPSC_NOTIFY_EMAIL_FROM.
No OAuth consent-screen or scope verification exists in code — refresh token only, so scope is asserted by the token issuer, not enforced here.

## 4. Header injection & List-Unsubscribe (PR #1353)

- validateEmailHeaders(): strict allowlist ['list-unsubscribe','list-unsubscribe-post','precedence']; rejects non-object, CRLF ([\r\n]) and values > 2000 chars; error EMAIL_HEADERS_INVALID.
- Recipient and sender validated by address pattern AND CRLF rejection.
- Subject: MIME base64 (=?UTF-8?B?...?=), sliced to 998 chars -> CRLF injection not expressible.
- Body assembled with explicit \r\n joins.
- List-Unsubscribe built as <url>, <postUrl> with List-Unsubscribe-Post; RFC 8058 one-click:
  GET /api/v1/newsletter/unsubscribe is inert (no mutation), POST performs the opt-out.
- Unsubscribe/confirm tokens are stored hashed (tokenHash); raw token never persisted.

## 5. Consent, approval and confirmation gating

- Only status='confirmed' and never suppressed may be sent (newsletter.js header contract).
- Expired confirmations never promote a subscriber (reconfirm_expired).
- Confirmation states: token_not_found / already_confirmed / blocked_status / confirmation_pending / not_confirmed.
- Approval gate is enforced in SQL, not JS: opscore_newsletter_claim requires c.status='queued' AND c.approval_status='approved'.
- newsletter_campaigns.approval_status CHECK IN ('pending','approved','rejected') with approved_by / approved_at.
- Consent revoked mid-queue: queue rows set status='suppressed', last_error='CONSENT_NO_LONGER_VALID'.
- Suppression table upserts are ON CONFLICT (email) DO NOTHING.

## 6. Idempotency / retries / lease / DLQ (backend/sql/postgres/130, newsletter-dispatch.js)

| Control | Status | Evidence |
|---------|--------|----------|
| Atomic claim | PASS | FOR UPDATE SKIP LOCKED |
| Lease ownership | PASS | lease_token = md5(...); mark_sent/mark_failed require locked_by AND lease_token match |
| Duplicate webhook events | PASS | PRIMARY KEY (provider,event_id,email) + ON CONFLICT DO NOTHING |
| Retry backoff | PASS | retryDelayMs capped at 10 attempts |
| Error classification | PASS | transient -> retried; permanent -> failed; bounce -> suppressed |
| Rate ceiling | PASS | ratePerSecond default 5 + preflight refusal |
| Dead Letter Queue | FAIL | no dead-letter table/store; exhausted rows stay 'failed' in the queue |
| Outbox pattern | PARTIAL | queue + claim + mark only; no separate outbox/event log |

Documented failure handling: retried -> failed -> operator visibility via report counters (claimed/sent/retried/failed/suppressed). There is no replay or quarantine path for exhausted failures.

## 7. Provider matrix (OPSC_NOTIFY_EMAIL_PROVIDER)

| Provider | Implemented | Evidence |
|----------|-------------|----------|
| gmail | yes (#1344/#1353) | Gmail API users/me/messages/send |
| resend | yes | adapter + tests |
| sendgrid | declared | provider branch only |
| mailgun | declared | provider branch only |
| none / '' | yes | explicit no-op |
| ses / postmark / smtp | NOT implemented | no code, no claim made |
Extensibility: single sendEmail() dispatcher with provider switch; adding a provider means one branch + credential keys. No plugin registry.

## 8. Real delivery evidence

NOT AVAILABLE. No Gmail OAuth credentials and no owner authorization for a live send exist in this environment.
Per the mandatory rules, no fake credential was used and no simulation is presented as inbox delivery.
This is recorded as an external blocker: real-send acceptance requires OPSC_NOTIFY_GMAIL_* credentials + explicit owner approval.

## 9. Remaining dependencies

1. #1353 must be re-based onto #1344 (or #1344 merged first) — otherwise a duplicate Gmail adapter lands.
2. Carried #1344 hunks (config.js, server.js, sonarcloud.yml) must be applied with #1353.
3. Dead-letter queue/store still missing (item 6 FAIL).
4. Real-send acceptance blocked on credentials + owner authorization (item 8).
5. main is red independently of these PRs: MOBILE_AUDIT_GATE fails on ws advisories (GHSA-rx28-c24h-x234, GHSA-w7p6-25gg-jppr, GHSA-8862-65x6-997w); fix exists in open PR #1352.
6. PR #1345 reports mergeable_state=unstable — its own checks are not green.

## 10. Evidence SHAs

- main: fd9212690646
- isolated branch integration/email-newsletter-chain-20270102: f1bfb9bd8798 (main + #1344 merged cleanly, conflict reproduced on #1345)
- #1344 head: 7ac692d61352 · #1345 head: ac7393ad5e8f · #1346 head: f0b52ac0b04d · #1353 head: 6151165610d9

No PR was merged, nothing was deployed, no customer data was modified.
