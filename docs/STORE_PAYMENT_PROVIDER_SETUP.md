# Store payment provider setup

The commerce order flow can issue a tenant-scoped invoice from an accepted order. The customer Store can then create a Stripe PaymentIntent and confirm it with Stripe Elements. OpsCore changes invoice payment state only after the signed webhook is verified and the event is recorded idempotently.

## Required Vercel environment variables

Configure these values in the appropriate Vercel environment; never place secret values in browser code or repository files.

| Variable | Purpose | Exposure |
|---|---|---|
| `STRIPE_PUBLISHABLE_KEY` | Stripe.js initialization in the Store | Public key; returned only by the portal billing config endpoint |
| `STRIPE_SECRET_KEY` | Server-side PaymentIntent creation | Secret |
| `STRIPE_WEBHOOK_SECRET` | Signature verification for webhook events | Secret |

The payment endpoint remains disabled unless both server-side secret and webhook signing secret are configured. The Store also requires the publishable key before it displays the card form.

## Stripe webhook

Configure the endpoint:

`POST https://<production-domain>/api/v1/billing/stripe/webhook`

Subscribe to at least:
- `payment_intent.succeeded`
- `payment_intent.payment_failed`

OpsCore verifies the Stripe signature, validates the invoice and tenant metadata, checks currency and received amount, and records the settlement using the Stripe event ID as the idempotency key. A browser success callback is not treated as proof of settlement.

## Operational constraints

- An order must be accepted before an invoice can be issued.
- One invoice is linked to each commerce order.
- Invoice total must reconcile to the order total before issue.
- A customer can only create a PaymentIntent for an invoice exposed through their own portal-scoped order.
- Missing provider configuration fails closed; no local/demo payment is reported as paid.
- Use Stripe test mode and verify success, failure, duplicate webhook delivery, currency mismatch, and amount mismatch before production enablement.
