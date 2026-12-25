# OpsCore v0.11.62 — Release Scope and Verification Boundary

## Release identity and validity

The exact release identity is generated for each successful exact-head GitHub Actions Secure Release run. Use the same run's source commit, workflow run ID, artifact ID, archive filename, byte count, SHA-256, SBOM, Cosign bundle, and independent verification result as one indivisible evidence set. This source document intentionally carries no fixed commit, pipeline, deployment, or digest values. Any source change invalidates previous candidate evidence.

A PR or integration-branch artifact is a technical candidate only. The final commercial release must be generated from the approved exact `main` commit or an approved version tag.

Buyer-environment certification remains **NOT_ESTABLISHED** until independently verified against the buyer's own production environment; seller-side or CI evidence is not transferable certification.

## Seller offer and commercial rights

**NO LICENSE GRANT — ALL RIGHTS RESERVED.** No buyer may install, run, modify, copy, host, distribute, resell, sublicense or receive the licensed deliverable until the rights holder and the named buyer execute a transaction-specific written License Schedule that pins the exact source commit/package SHA-256 and records the granted tier, rights and conditions. Package metadata remains `UNLICENSED`; the authoritative notice is `NO_LICENSE_GRANT_NOTICE.txt`. No first-party `LICENSE` or `LICENCE` file may be packaged while no grant exists. Technical evidence does not create or imply rights.

## Included source and seller-owned scope

- Node.js backend/API, web operations console, source contracts, integration adapters and database migrations.
- Email/password authentication, sessions, tenant authorization, RLS policies and automated tests.
- Contact-center module, locale resources, selector/loader/RTL rendering and machine-translation disclosure.
- Expo Android/iOS application source, lockfiles and build handoff. Native store binaries and store publication remain outside the current mobile-release scope.
- Installation, recovery, security and buyer-facing operational documentation.

## Authentication policy

Interactive sign-in is **email address + password only**. OTP login and Google or any other external OAuth/OIDC/SSO identity-provider login are disabled. The presence of legacy routes, migrations or historical deployment documents is not permission to enable those methods. Resend remains available for independent notification/email integrations and is not used to send login codes.

## Explicit buyer residuals and exclusions

- Signed Android/iOS store binaries, buyer-specific EAS accounts/projects, signing credentials, native builds, physical-device QA, developer accounts, app-store submission and publication are not included.
- Native-speaker/domain review of machine-assisted translations is outstanding; no linguistic qualification is claimed.
- Licensed maps/road-routing and required attribution, API keys, quota and provider contracts are not included.
- External provider accounts, credentials, setup, billing, quotas and live acceptance for email notifications, SMS/WhatsApp/PSTN/SIP, external call-center/telephony, payments, webhooks, object storage, KMS/HSM and cloud remain environment-specific. No external identity provider is required or supported by the current login policy.

## Verification boundary

A successful client-delivery acceptance run is not, by itself, proof of Production certification, tenant-isolation certification or off-host disaster-recovery completion. Production evidence must be rebound to the exact active application commit, deployment ID and Production database identity. The earlier client-delivery acceptance record did not configure off-host B2 restore, so it cannot be used as proof of B2/Off-host restore completion.

Do not claim complete Production isolation, PITR/RPO/RTO or all-business-flow acceptance from CI-only, Preview-only, stale or differently bound evidence. Each claim requires its own exact-source and exact-environment evidence.

## Release gate

An archive can be considered a verified technical candidate only when the exact-head workflow succeeds, the no-license package gate passes, the package round-trip and manifests verify, and the archive digest matches the same-run external release statement. A successful technical candidate may be marketed by the rights holder, but buyer use or delivery remains unauthorized until a transaction-specific License Schedule is executed.
