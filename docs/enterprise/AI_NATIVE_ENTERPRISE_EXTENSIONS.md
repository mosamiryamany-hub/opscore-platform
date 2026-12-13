# OpsCore Enterprise AI-native extensions — implementation boundary

This note describes the additions in PR #993 and deliberately separates code presence from production qualification.

## 1. Enterprise MCP

- Endpoint: authenticated `POST /api/mcp` using JSON-RPC and MCP protocol version `2025-03-26`.
- Authentication and tenant identity are resolved by the existing `requireCtx` path. Tool scope checks use the existing OpsCore read/write authorization.
- Tools reuse existing store methods for work orders, asset health, dispatch candidates, Digital Twin overview/chain verification, invoice listing, subscription status, dispatcher GIS map and geofences. The dispatch planner composes those same tenant-scoped methods; it does not duplicate their data model. Invoice/subscription tools require admin scope; the dispatcher map also enforces the existing manager/owner/admin role.
- Autopilot proposal generation is exposed as a write-scoped tool, but proposal execution, assignment changes, payment operations and external notifications are not exposed.
- This is a stateless POST implementation. A real HTTP acceptance client now exercises initialize/initialized, tools/list and tenant-isolated tools/call against the isolated PostgreSQL runtime. OAuth onboarding, GET/SSE subscriptions, acceptance with an independently maintained MCP SDK client and formal protocol conformance tests remain outstanding.

## 2. Field dispatch planning

The new plan composes `getWorkOrder`, `dispatchCandidates` and `listWorkOrderParts`. Existing dispatch candidate ranking already uses the work-order skill requirement, persisted appointment conflicts and straight-line distance when coordinates exist.

The plan is advisory: no appointment is changed, no route is executed and no customer is notified. The current inventory schema does not establish per-technician van stock or a complete bill of materials, so stock sufficiency remains explicitly unknown. Production autonomy requires those mappings, route ETA/traffic evidence, customer communication consent and a persisted approval/policy engine.

## 3. Predictive maintenance

- Endpoint: `GET /api/v1/assets/{assetId}/predictive-maintenance`.
- The current assessment is an explainable 180-day event-history heuristic. It reports unknown when the history is insufficient; it is not a calibrated probability of failure.
- Optional retrieval uses the existing tenant-scoped pgvector knowledge service when signed tenant context is available.
- Existing knowledge indexing includes work orders, assets, asset events, procedure runs and closure sheets. It does not prove complete OEM/manual coverage.
- No maintenance ticket, machine command or dispatch mutation is created by the assessment.

A validated predictive model requires representative labelled failure/maintenance data, back-testing, calibration, drift monitoring and an approved operating threshold before automatic ticket creation.

## 4. Hybrid compliance receipt library

`backend/src/cryptographic-compliance-receipts.js` defines a fail-closed adapter boundary for Ed25519 plus an ML-DSA-65/ML-DSA-87 signer and verifier. It separates the shareable signed receipt from the plaintext disclosure package and supports salted SHA-256 claim commitments.

Important limits:
- The repository does not bundle or configure a production ML-DSA implementation. The adapter tests use a deterministic test double and are not PQ cryptographic validation.
- Salted hash commitments support selective disclosure checks; they are not zero-knowledge proofs.
- Do not use these receipts for production/legal claims until an audited ML-DSA provider, trusted key registry, rotation/revocation policy and independent verification suite are integrated.

## 5. Contact-center outbound adapters

The adapter module implements provider-specific outbound request code for:
- WhatsApp Cloud template messages (Meta Graph API)
- Plain-text email (Resend)
- SIP calls (Twilio Calls API to allowlisted SIP domains)

Every send requires caller-injected persisted approval/consent verification and audit callbacks. Provider destinations are fixed, redirects are rejected, and SIP/TwiML hosts are allowlisted. The adapters are not yet wired to a public/customer-facing send route; signed inbound webhooks, delivery reconciliation and live provider tests remain required. Capability status reports configuration separately from verified delivery.

## Explicitly excluded

Self-hosted/Vercel/Neon decoupling is excluded from this PR and remains assigned to the other team.
