# Owner input requests — current PARTIAL items only

**Date:** 2026-12-12  
**Main reference:** 8e64ebef8848aedcb958f9404bd4b5c172676e8b  
**Source of status:** docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json

This document lists only PARTIAL items whose remaining acceptance depends on an owner, buyer, legal reviewer or independent party. It is not a request to change ledger statuses, and none of the inputs below is represented as received.

## 1. Current PARTIAL owner-input items

| Item | Exact input needed | Why external input is required | Already prepared |
|---:|---|---|---|
| 159 | Telegram bot token, bot username and public webhook base URL, supplied through the approved secret manager | Bot identity and token are controlled by the account owner; no token may be generated or guessed by the implementation team | Receiver-side signature/timestamp/replay checks and webhook foundation contracts are implemented and tested. Live inbound/outbound roundtrip remains unproven. |
| 163 | Customer-owned domain names, intended DNS records/CNAME targets, and TLS choice (per-domain or wildcard) | DNS zone control and domain authorization belong to the customer/owner | Multi-tenant host routing and certificate handling exist in the repository; live DNS issuance/renewal and HTTPS acceptance remain outstanding. |
| 194 | Written legal review by qualified counsel covering map/tile/font/OSM and other bundled third-party license obligations, including commercial distribution/resale/sublicensing | SBOM and license inventory are technical inventories, not legal grants or legal opinions | Source-linked inventory docs/commercial/MAP_AND_FONT_LICENSE_INVENTORY.md, corrected notices and recorded provider terms. |
| 198 | Written owner decision on the #559 attestation key: rotate or retain; identify the authorized approver and rotation window | Key custody and production signing authority belong to the owner | docs/ops/RELEASE_ATTESTATION_KEY_MIGRATION.md documents coordinated GitHub/Vercel rotation, metadata-only verification and staged acceptance. No secret is requested in chat. |
| 221 | Physical Android and iOS devices (or an explicit supported-platform decision) and a field-like throttled network | Store install/upgrade, biometrics, permissions, encrypted queue and field-network recovery cannot be established by Node/PWA CI alone | Mobile source/contract suites and PWA checks pass; device-only acceptance matrix and release preflight are prepared. |
| 231 | Independent external security reviewer/firm and a signed review report with scope, findings, severity, remediation and residual risk | An implementation agent or project contributor cannot certify its own work as independent review | In-repo red-team evidence, CodeQL/dependency scans and exception register are prepared; these do not replace independent review. |
| 233 | Buyer-controlled environment, named buyer operator, buyer-held verification material/key and agreed installation/upgrade/restore scenario | Receipt and acceptance must be demonstrated by the recipient in the target environment | Verification scripts, signed package/provenance and tamper tests are available; buyer-side execution and signed acceptance remain outstanding. |
| 234 | Buyer-approved core business scenarios, representative non-production data, test identities/roles and an authorized acceptance window | End-to-end workflows must be accepted in the buyer's actual operating context; repository fixtures alone cannot define customer success criteria | Core workflow/API/browser contracts and test harnesses exist; customer-specific scenarios and buyer acceptance remain outstanding. |

## 2. Do not request inputs for items already CLOSED

The prior version included IDs that are CLOSED on the referenced main and must not be requested as open work: **148, 162, 164, 199 and 241**. They have been removed from this list.

Items **41, 89, 91 and 92** are current PARTIAL but are engineering/revalidation work, not owner-input requests:
- 41 is assigned to Team 1 and tracked in PR #937; Production migration/rollback approval and representative Production workload remain separate gates.
- 89/91/92 are in the Team 4 evidence-revalidation scope proposed by PR #931, after that assignment is approved/merged.

The current PARTIAL set is exactly: **41, 89, 91, 92, 159, 163, 194, 198, 221, 231, 233, 234**.

## 3. Secure handling

- Never paste tokens, private keys, keystores, passwords, buyer data or signing material into chat, GitHub comments or repository files.
- Provide credentials only through the configured secret manager/secure-input process and only after confirming the environment and least-privilege scope.
- Do not treat a request as fulfilled until the owner input is actually received, the corresponding acceptance is executed, and raw evidence is retained.
- Do not change any ledger state from this document.

## 4. Exit criteria

Each owner-input row closes only when the exact external input is supplied, the required live acceptance is executed, the evidence is bound to the relevant current-main commit, and the independent/authorized signatory (where required) confirms the result. Until then the item remains PARTIAL; this document itself is not closure evidence.
