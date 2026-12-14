# OpsCore — Three Enterprise Control Systems

**Status:** architecture and acceptance baseline; not a production certification.  
**Historical source baseline:** `83a6f7ebb6d891ff407ab483554add30eecc4fee` (PR #979 head `bf0e0031ffcf2142f63c673f553d8107d43866f4`).  
**Current audit baseline:** `main@2947c2fcefd222c966e23ebada4ba2846a713f0f`.  
**Provenance:** Preserved from the unique branch-only file in closed-unmerged PR #979; this document is a target architecture, not a claim of implementation or certification.  
**Rule:** `main` remains the only release source. Each implementation slice must arrive through an isolated PR, pass its own tests, and be verified on the resulting main SHA.

## Product objective

Evolve the existing Contact Center, Operational Digital Twin, and Dispatcher GIS into three interoperable enterprise control systems. They share identity, tenant boundaries, event provenance, operational work objects, policy enforcement, and evidence conventions; they do not share mutable tenant state across organizations.

## System A — Contact Center Command

### Target capabilities
- Unified interaction timeline across web chat, browser voice, email, SMS, WhatsApp, and PSTN/SIP adapters, with each channel independently marked `NOT_CONFIGURED`, `CONFIGURED_UNVERIFIED`, `CONNECTED`, or `ACCEPTANCE_PASSED`.
- Case lifecycle with ownership, SLA clock, priority, queues, skills, customer/site context, linked work orders, escalation and auditable handoff.
- Agent workbench: customer context, approved knowledge retrieval, response drafting, disposition codes, next-best-action suggestions, and supervisor takeover.
- Quality and workforce operations: configurable scorecards, consent-aware recording references, sampling, coaching actions, queue load and staffing forecasts.
- Resilience: idempotent inbound webhooks, signature verification, replay protection, delivery outbox, retries, dead-letter handling and provider health.
- AI governance: confidence thresholds, PII minimization, prompt-injection boundaries, policy checks, human approval for consequential actions, and complete decision provenance.

### Non-negotiable controls
- No channel is advertised as live from credentials alone. Require provider handshake, verified sender, signed webhook, inbound/outbound round-trip, delivery receipt and failure-path acceptance.
- Recording is off unless lawful basis, consent, retention, access policy and jurisdiction are configured.
- Every conversation, message, case, customer and work-order lookup is tenant-scoped and authorization-checked.
- AI may recommend or draft; external actions remain approval-gated unless a separately reviewed policy explicitly allows them.

### Acceptance gates
1. Cross-tenant access tests for conversations, attachments, search, transcripts and cases.
2. Webhook signature, timestamp skew, replay, duplicate delivery and idempotency tests.
3. Queue/SLA lifecycle tests including reassignment, escalation, after-hours and dead-letter recovery.
4. PII redaction, encryption/key rotation, retention and deletion tests.
5. Human handoff under low confidence/high risk and a complete audit trail.
6. Real provider sandbox/live acceptance per channel before status advances beyond configured-unverified.

## System B — Operational Digital Twin

### Target capabilities
- Canonical entity graph for organizations, sites, facilities, assets, technicians, work orders, appointments, inventory and service dependencies.
- Time-stamped state projections with source identity, observation time, ingestion time, freshness, confidence, schema version and quality flags.
- Event-sourced change history with deterministic snapshot hashes, chain verification, replay and explicit correction events.
- Scenario studio for staffing, asset failure, service demand, maintenance windows, capacity, cost and SLA impact; compare baseline vs scenario and explain assumptions.
- Rules-based early-warning signals with explainable thresholds and evidence links; predictive models only after representative labeled data and validation.
- Physical-world connectors for IoT/SCADA/BMS/telematics, BIM/CAD and external asset registries behind versioned adapters.

### Non-negotiable controls
- Never label stale, simulated, estimated or missing data as live. Expose freshness and provenance at field level.
- Separate observed state, inferred state, scenario state and forecast state in APIs and UI.
- Hash chains in the same mutable database are integrity checks, not WORM or independent tamper-proof evidence.
- No autonomous safety-critical control of physical equipment. Human authorization and interlocks are mandatory.

### Acceptance gates
1. Tenant isolation and row-level security across snapshots, events, scenarios and connector credentials.
2. Deterministic replay: same baseline, rules and inputs produce the same result hash.
3. Concurrent writers, ordering, duplicate events, out-of-order ingestion and correction-event tests.
4. Freshness SLA and stale-data degradation tests, including sensor silence and clock skew.
5. Scenario validation against known fixtures with documented error bounds.
6. Real gateway/device acceptance, signed payloads, key rotation and network-loss recovery before claiming connected telemetry.

## System C — GIS & Field Operations Command

### Target capabilities
- Tenant-scoped spatial registry for sites, assets, service territories, hazards, geofences, work zones and field resources.
- Live field presence from explicitly consented foreground/background tracking modes, with device identity, permission state, accuracy, timestamp, retention and revocation semantics.
- Dispatch board with skills/certifications, capacity, shift, priority, SLA, territory and travel constraints.
- Routing adapter interface for route matrix, traffic-aware ETA, restrictions, service windows and route alternatives; provider-neutral contract and cached-response policy.
- Geofence events with hysteresis, debounce, replay protection and auditable entry/exit transitions.
- Offline-first field workflows with signed/synchronized updates, conflict resolution, idempotency and visible sync state.

### Non-negotiable controls
- Current implementation's persisted foreground GPS trails must remain explicitly distinct from continuous/background tracking.
- Do not display road-network ETA, traffic, route optimization or live vehicle status until a real provider/feed is configured and accepted.
- Minimize precise location access; enforce role, purpose, retention, consent and employee notice policies.
- Spatial queries must be tenant-scoped, bounded by viewport/feature limits and protected against geometry abuse.

### Acceptance gates
1. PostGIS geometry validity, SRID, spatial-index and tenant RLS tests.
2. Viewport pagination, query budget, antimeridian, invalid geometry and oversized payload tests.
3. GPS permission denial, stale fix, poor accuracy, spoof/replay and revocation tests.
4. Geofence boundary jitter, duplicate events, dwell time and timezone tests.
5. Offline queue, retry, idempotency and concurrent edit conflict tests.
6. Real routing provider contract and representative route/traffic acceptance before ETA or optimization claims.

## Shared enterprise fabric

- **Identity:** signed tenant context, RBAC/ABAC, least privilege, service identities and explicit connector scopes.
- **Event contracts:** versioned schemas, correlation/causation IDs, idempotency keys, timestamps and bounded payloads.
- **Reliability:** transactional outbox/inbox, retry budgets, dead-letter queues, backpressure and graceful degradation.
- **Observability:** traces, metrics, structured logs, SLOs, queue lag, freshness and provider health without leaking PII.
- **Evidence:** immutable release references, test artifacts, source SHA, environment, provider identity, test window and outcome.
- **Security:** threat models, secret isolation, encryption, key rotation, audit access, dependency and CodeQL gates.
- **Accessibility and localization:** keyboard-complete workflows, screen-reader labels, RTL correctness, locale-aware dates/numbers and tested translations.

## Delivery sequence

1. **Foundation:** inspect existing contracts and migrations; establish shared event, provider-readiness and evidence conventions. Do not duplicate existing capabilities.
2. **Contact Center:** case/queue/SLA and adapter reliability; then provider-by-provider live acceptance.
3. **GIS & Field Operations:** strengthen spatial query/dispatch contracts; then routing and tracking providers.
4. **Digital Twin:** canonical provenance/freshness model and deterministic scenarios; then real telemetry/BIM connectors.
5. **Cross-system workflows:** interaction-to-case-to-work-order-to-dispatch-to-twin feedback loop with correlation IDs and audit evidence.
6. **Production qualification:** representative load, resilience, security, privacy, accessibility, restore and customer acceptance.

## Release discipline

- Each system is implemented in a separate branch/PR with non-overlapping ownership and migration ranges.
- No direct edits to `main`; no merge while required checks are pending, failed or bypassed.
- Skipped checks are not successes. Document why each skip is non-applicable or provide the missing environment and rerun.
- Preview/local evidence is not Production evidence.
- External integrations stay `NOT_CONNECTED` until a real provider, scoped credentials, verified callback and end-to-end acceptance are evidenced.
- This document is a target architecture, not a claim that these capabilities have already been implemented or certified.
