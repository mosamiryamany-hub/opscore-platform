# Consent Outreach — Resend AUP compliance

Source of the rules: https://resend.com/legal/acceptable-use-policy (retrieved 2026-12-30).

## What the policy says (verbatim)

> "You are prohibited from sending unsolicited messages of any kind, including cold outreach, purchased lists, or scraped contact data."

> "some laws allow email to recipients who haven't opted in. This policy does not."

> "Your complaint rate must be lower than 0.08%." / "Your bounce rate must be lower than 4%."

> "We do not approve use cases, review your content or campaigns before you send, or grant exceptions to this policy."

## Consequence for this repository

The 582-row Odoo-partner CSV is a scraped list. It **cannot** be mailed through Resend, and no
code change makes it compliant. This pipeline therefore starts at consent, not at the CSV:

1. `public/opt-in.html` — checkbox is **unticked**; the form refuses to post without it.
2. `lib/consent.js` — `buildConsentRecord()` throws `CONSENT_NOT_GIVEN` unless `consent === true`;
   stores text version, text SHA-256, page URL, user-agent, salted IP hash, timestamp, evidence hash.
3. Double opt-in — `/api/confirm?t=` with an HMAC token, 72 h TTL (`CONFIRM_TOKEN_TTL_MS`).
4. `lib/guard.js` — the only gate: `status === 'confirmed'` + not suppressed → `ELIGIBLE`.
   Everything else is `NO_CONSENT_RECORD` / `CONSENT_NOT_CONFIRMED` / `SUPPRESSED` / `INVALID_EMAIL`.
5. `lib/warmup.js` — ramp 20/20/20/50… and a hard stop at 4 % bounce or 0.08 % complaint.
6. `lib/resend.js` — batch API (≤ 100 per request, 10 req/s team limit respected by `RateThrottle`),
   idempotency key per campaign+batch, `List-Unsubscribe` + `List-Unsubscribe-Post` on every message.
7. `lib/webhook.js` — Svix signature verification; `email.bounced`/`email.failed` → bounce,
   `email.complained` → complaint, both written to the suppression file.
8. `scripts/send-campaign.js` — dry-run by default; `--apply` required to call Resend.

## Environment

| Variable | Purpose |
|---|---|
| `OPSC_OUTREACH_SIGNING_SECRET` | HMAC for confirm + unsubscribe tokens (required) |
| `OPSC_OUTREACH_WEBHOOK_SECRET` | Svix `whsec_…` signing secret for `/api/webhooks/resend` |
| `RESEND_API_KEY` | Resend API key (send scope is enough) |
| `OPSC_OUTREACH_FROM` | Verified sender, e.g. `Yaman Mohamed <updates@updates.opscore-platform.com>` |
| `OPSC_OUTREACH_BASE_URL` | Public base URL that serves `/api/confirm` and `/api/unsubscribe` |
| `OPSC_OUTREACH_PLAN` | `free` \| `pro` \| `scale` — drives the daily/monthly quota |
| `OPSC_OUTREACH_DATA_DIR` | Where `consent-events.jsonl`, `suppression.json`, `send-log.jsonl` live |

## Operating order

```
# 1. serve the form
OPSC_OUTREACH_SIGNING_SECRET=… RESEND_API_KEY=… OPSC_OUTREACH_FROM=… OPSC_OUTREACH_BASE_URL=… \
  node scripts/collect-consent-server.js

# 2. look at the numbers before touching the provider
node scripts/send-campaign.js --data-dir data            # DRY_RUN, never sends
node scripts/report.js data 3                            # consents, suppression, cap for day 3

# 3. send, capped by warm-up + quota
node scripts/send-campaign.js --data-dir data --apply --base-url https://… --signing-secret … --from …
```

## What is deliberately absent

- No CSV import into the send path. `scripts/classify-leads.js` is read-only and its verdict for an
  unconverted list is `ZERO_ELIGIBLE_NO_CONSENT_RECORD`.
- No "assume consent" flag, no `force`, no bypass of the bounce/complaint stop.
- No hard-coded provider key; missing key → `RESEND_API_KEY_MISSING`, never a silent no-op.
