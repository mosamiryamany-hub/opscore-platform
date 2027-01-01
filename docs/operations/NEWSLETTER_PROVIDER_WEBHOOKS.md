# Newsletter provider webhook configuration

## Resend (implemented; live provider verification pending)

Configure the Resend webhook destination as:

`POST https://<public-opsCore-origin>/api/v1/newsletter/webhooks/resend`

Subscribe only to the events needed for suppression:

- `email.bounced`
- `email.complained`

Store the Resend/Svix signing secret in the server environment as
`OPSC_NOTIFY_RESEND_WEBHOOK_SECRET`. Never expose it to browser code, logs,
Git, build output, or support tickets. The handler verifies the signature over
the exact raw request bytes, checks a five-minute timestamp window, and uses
the Svix event ID plus recipient address for database idempotency.

A verified bounce or complaint is recorded in
`newsletter_provider_events` and suppresses that recipient through the
newsletter suppression function. Replayed events return a duplicate result and
do not apply the suppression twice. Unsupported event types are acknowledged
as ignored; invalid signatures are rejected.

## Acceptance boundary

Unit/route tests cover signature validation, replay-window rejection, raw-body
tampering, recipient normalization, and dispatch to the idempotent database
function. This does not prove a live Resend delivery. Before enabling a real
endpoint, configure the secret in the deployment environment and perform a
controlled provider test with a dedicated test recipient.

SendGrid, Mailgun, Gmail, and Twilio require their own provider-specific
verification and event mapping. They are not accepted by this Resend endpoint.
