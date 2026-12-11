# OpsCore — Release Support Policy

- Policy version: 1.0
- Effective for seller offers prepared on: 2026-12-11
- Approval basis: the seller-approved defaults recorded in [Seller commercial model](SELLER_COMMERCIAL_MODEL.md).
- Status: seller-side default policy; not a signed buyer Schedule, service-level agreement, or warranty of production availability.

## 1. Support period

The default support period is **30 calendar days**, beginning only when the exact contracted source deliverable has been securely delivered to the buyer. Merely publishing the repository, opening a pull request, issuing an offer, or receiving payment does not start the period unless the signed buyer Schedule expressly says otherwise.

## 2. Contact channel and acknowledgement

Support is requested through the seller-provided email channel. The buyer-specific Schedule must identify the actual support email address before delivery; this policy does not invent or publish an unverified address.

The seller's target is to acknowledge a properly submitted support request within **two business days**. This is an acknowledgement target only. It is not a guaranteed resolution time, 24/7 coverage, a guaranteed response window outside business days, or an uptime/availability SLA.

## 3. Included scope

During the support period, the default scope is limited to:

1. Reasonable answers to documented installation and delivery questions for the exact delivered version.
2. Triage of reproducible defects in that delivered version, where the buyer supplies the steps to reproduce, relevant version/commit, and non-sensitive diagnostic information.
3. Corrective or security fixes that the seller makes available for that delivered version during the support period.

A fix may be supplied as a patch or a replacement artifact. The buyer must verify the artifact and apply it in the buyer-controlled environment unless a separate written service agreement says otherwise.

## 4. Exclusions

Unless a signed buyer Schedule expressly adds them, support does not include:

- New features, enhancements, redesigns, custom integrations, or scope expansion.
- Operation, administration, monitoring, hosting, or incident response for the buyer's environment.
- 24/7 support, guaranteed uptime, on-call coverage, or a guaranteed repair deadline.
- Fixes for buyer modifications, unsupported versions, misconfiguration, compromised credentials, unsupported infrastructure, or third-party provider outages/changes.
- Legal advice, regulatory certification, translation review, or third-party licence clearance.

## 5. Buyer responsibilities

The buyer must provide the exact delivered version/commit, a concise reproduction, relevant timestamps and sanitized logs, and a safe contact route. The buyer must not send passwords, API keys, private keys, personal data, production database dumps, or other secrets through ordinary email. Support may be paused while a safe reproduction or necessary information is unavailable.

## 6. Change control and precedence

This policy is a seller-approved default for offer preparation. A signed buyer-specific Schedule may vary the period, contact address, scope, exclusions, or service levels. The signed Schedule controls for that transaction. No support obligation is created merely by this document before a buyer-specific transaction is executed.

## 7. Truth boundary

This policy does not claim that OpsCore is currently deployed, production-certified, continuously monitored, or covered by an external support organization. It does not grant a software licence or authorize distribution. Source delivery, licence grant, production acceptance, and support are separate gates.

