# OpsCore Global Outreach — Provider Capability & Evidence Matrix

**Status:** Planning and evidence matrix; not an integration certification  
**Snapshot:** `main` at `52ffbc0951dd6c2bb1ad3853c889a6d70d113545`  
**Date:** 2027-01-01

## 1. Status vocabulary

- **Baseline source support:** code exists on the inspected main snapshot. It does not prove credentials, account eligibility, or live delivery.
- **Open PR:** proposed code exists on an unmerged branch. It is not part of main.
- **Target:** proposed integration; no implementation claim.
- **Human-assisted:** the system prepares/reviews content, but a person performs the platform action.
- **Unverified:** evidence is missing or has not been independently checked.

## 2. Email providers

| Provider | Snapshot status | Target capability | Required proof before "ready" |
|---|---|---|---|
| Resend | Baseline source support | Email send; normalize response; webhooks if enabled | Valid account/API key, sender/domain verification, quota evidence, live test to owner-controlled recipient, webhook verification |
| SendGrid | Baseline source support | Email send and event ingestion | Account/sender verification, API permission, event webhook signature, bounce/complaint test, live smoke |
| Mailgun | Baseline source support | Email send and event ingestion | Domain/account verification, region/API endpoint correctness, webhook signature, live smoke |
| Gmail API | Open PR #1339 (draft, unmerged) | Owner-reviewed single-message send using OAuth | Repair branch source; OAuth consent and narrow scope; refresh-token security; account/sender validation; quota check; live owner-controlled test; no claim before proof |
| Brevo | Target | Email send/events subject to plan and API | Official API contract, account approval, domain auth, quota, webhook, adapter contract tests |
| Mailjet | Target | Email send/events subject to plan and API | Official API contract, account approval, domain auth, quota, webhook, adapter contract tests |
| SMTP2GO | Target | Email send/events subject to plan and API | Official API contract, account approval, domain auth, quota, webhook, adapter contract tests |

Do not add a second provider merely to route around a block, suspension, complaint rate, or quota. Provider routing is for resilience within each provider's rules, not policy evasion.

## 3. Social and community channels

| Channel | Target mode | Constraints / evidence required |
|---|---|---|
| LinkedIn | Official approved API where available; otherwise human-assisted individual outreach | Verify product/API permissions and approved scopes for the exact account/app. No personal-account browser automation, scraping, or assumed Groups API access. |
| Reddit | Official API for permitted submissions, otherwise human-assisted | App credentials, endpoint permission, subreddit/community rules, rate limits, content policy, moderator restrictions, audit record. |
| Discord | Official bot/app in servers where invited and authorized; otherwise human-assisted | Bot application, server installation, explicit permissions, channel-specific authorization, rate limits. No user-account self-bot. |
| Facebook Groups | Human-assisted workflow by default | Do not assume general Groups API publishing is available. Respect group rules and platform controls; user performs final post where API is unavailable. |

## 4. Existing notification channels outside this outreach scope

The inspected main adapter header also documents Twilio SMS and WhatsApp provider settings. These are existing notification-adapter concerns, not proof that the requested global outreach workflows, consent controls, templates, or analytics exist. Keep them out of the email/social provider count unless the product scope explicitly includes them.

## 5. Per-connection verification record

Every connected account should have:
- tenant and owner identity;
- provider and account identifier (avoid storing unnecessary personal data);
- connection status and last successful health check;
- granted scopes/permissions;
- credential reference and rotation date, never plaintext credential;
- verified sender/domain/phone/channel where applicable;
- provider quota/limit value, source URL or account evidence, and observation timestamp;
- capabilities confirmed and capabilities unknown;
- webhook endpoint and signature-verification status;
- last live smoke-test date, test mode, recipient class, and result;
- incident/suspension state and operator notes.

## 6. Capability truth table

A provider adapter must expose capability values as `supported`, `unsupported`, or `unknown`, with evidence and last-verified time. Do not treat a missing API field as unsupported unless provider documentation confirms it. Do not treat a successful mocked test as live provider verification.

Minimum capability flags:
- send email / send attachments / HTML / text;
- status lookup;
- idempotency support;
- delivery, defer, bounce, complaint, unsubscribe, and reply events;
- suppression support;
- per-account quota visibility;
- OAuth/API-key lifecycle;
- region and data-retention constraints;
- provider-side scheduling or bulk-send behavior, if used.

## 7. Acceptance status template

For each provider, record:
- Implementation: yes/no/partial;
- Unit contract tests: PASS/FAIL/NOT RUN;
- Integration fixture tests: PASS/FAIL/NOT RUN;
- Live authentication: PASS/FAIL/NOT RUN;
- Live send to owner-controlled test recipient: PASS/FAIL/NOT RUN;
- Webhook signature and event tests: PASS/FAIL/NOT RUN;
- Rate/quota behavior: PASS/FAIL/NOT RUN;
- Security review: PASS/FAIL/NOT RUN;
- Operational runbook: present/missing;
- Unresolved limitations.

No provider is "production-ready" until the applicable checks have evidence attached.
