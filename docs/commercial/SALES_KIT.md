# OpsCore — Seller Sales Kit

**Offer type:** proposed source-code handoff for buyer-controlled infrastructure.  
**Offer status:** pricing and buyer discovery may be prepared; any public listing must state that delivery is conditional.
**Delivery status:** HOLD — no buyer licence, no distribution authorization in the current release statement, and provider-neutral self-hosted production is not yet qualified. No checkout or source download is authorized.

## Product description

OpsCore is a multi-sector operational software source candidate with a web console, HTTP API, PostgreSQL schema/migration assets, operational workflows and Expo mobile source. Its proposed deployment model is buyer-controlled infrastructure rather than a seller-hosted SaaS subscription.

The current source has automated CI and isolated PostgreSQL/RLS test evidence on the identified revision. That evidence does not establish a supported self-hosted production install, buyer production acceptance or an independent certification.

## What the source candidate contains

- Customer/site/asset and work-order workflows.
- Scheduling, dispatch, field execution, evidence, audit and completion paths.
- Multi-tenant API and authorization controls, PostgreSQL schema/migration assets and test tooling.
- Contact Center resources and machine-assisted translation material.
- Expo mobile source and release/dependency tooling.

## Material limitations — disclose before a buyer decision

- Provider-neutral self-hosted production qualification is **BLOCKED**. The existing release-verification endpoint now has a distinct Ed25519 self-hosted operator-attestation mode, but signed tenant context remains Vercel-gated, PostgreSQL migration targeting remains Neon-specific, and the signed measurements are not independently collected by the verifier.
- The exact-head Secure Release archive for the 2026-11-24 evidence cut is not established. Historical packages, hashes, deployment IDs and pipeline reports are not current delivery evidence.
- Expo source only; no signed APK/AAB/IPA, native signing, physical-device QA or store publication.
- Contact Center officially adopts 101 locales: 100 machine-translated locales plus English source. The concise disclosure “ترجمة آلية” remains visible; customer-requested human review is optional and does not gate availability.
- Licensed maps, road routing, attribution, quotas and traffic ETA are not included.
- External identity, email/SMS/WhatsApp, telephony, payments, webhook, object-storage, KMS/HSM and cloud provider accounts/credentials/live acceptance are buyer-specific.
- Payment processing is disabled until a provider is selected, credentials are configured, signed webhooks are verified and buyer-environment payment flows pass.
- No ISO 27001, SOC 2, PCI DSS or other independent certificate is claimed.

## Commercial / IP terms

The package metadata is `UNLICENSED`. The root `NO_LICENSE_GRANT_NOTICE.txt` remains controlling.

### Pricing and transaction-specific terms

No public or legacy list prices are published. Any prospective transaction must use a current seller-approved written offer that states the agreed price and currency, exact rights, deliverable, taxes, payment, term and dispute terms. The online checkout is not configured; do not charge a buyer while legal identity/location, tax handling, processor, consumer disclosures and an authorized exact-hash deliverable remain unresolved.

## Buyer message (safe wording)

> “OpsCore is a multi-sector operational source-code candidate designed for a buyer-controlled deployment model. Automated source and isolated PostgreSQL checks have passed on the stated revision. Provider-neutral self-hosted production qualification, buyer-environment acceptance and external certification are not yet established. Delivery and use are subject to a transaction-specific written licence.”

See [Self-Hosted Buyer Edition](SELF_HOSTED_BUYER_EDITION_2026-11-24.md), [Buyer Evidence Index](BUYER_EVIDENCE_INDEX.md), [Buyer Installation Guide](BUYER_INSTALLATION_GUIDE.md), and [License Schedule Template](LICENSE_SCHEDULE_TEMPLATE.md).
