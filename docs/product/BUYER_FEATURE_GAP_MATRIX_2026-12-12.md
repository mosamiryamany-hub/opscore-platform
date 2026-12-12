# OpsCore Buyer-Value Feature Gap Matrix

**Audit date:** 2026-12-12  
**Audited source:** `main` at `a79ece461d48fb8a826a882cc700975bc14d99a6`  
**Purpose:** Distinguish shipped code from partial foundations, target architecture, and buyer-environment dependencies before funding additional product work.

> This is a source-and-test review, not a production acceptance certificate. A code path or local test does not prove that a buyer's external provider, physical device, production deployment, or operating process is live.

## Status key

- **Implemented foundation:** source code and focused automated tests demonstrate the bounded capability described.
- **Partial / integration-gated:** meaningful code exists, but one or more material enterprise capabilities or buyer-side integrations remain absent or unverified.
- **Architecture only / not evidenced:** the target is described, but the reviewed package does not demonstrate the required production capability.
- **Not demonstrated:** no sufficient cost/profitability implementation or acceptance evidence was found in the reviewed scope.

## Executive matrix

| # | Proposed capability | Current evidence in repository | Assessment | Material gap before enterprise claim |
|---|---|---|---|---|
| 1 | Enterprise Command Center | Operations cockpit/control tower, handoff and decision engine; deterministic operational intelligence fabric; incident replay, anomaly signals, governed proposals and approval-gated recovery. | **Implemented foundation; partial enterprise command center.** | One live cross-system view with freshness/health contracts, buyer integrations, role-specific KPIs, measured alert quality and production load/SLO evidence. |
| 2 | Physical Digital Twin + predictive maintenance | Tenant-scoped operational twin aggregates, persisted snapshots, SHA-256 consistency checks and event-chain verification. Twin core includes telemetry evaluation primitives. | **Partial operational twin; physical twin and predictive maintenance not demonstrated.** | Real sensor/IoT/SCADA ingestion, source synchronization and stale-state handling, asset identity/provenance, BIM/IFC federation, calibrated models and prospective predictive-accuracy evaluation. |
| 3 | Enterprise workflow orchestration | Governed Work Order transitions, versioned completion policies, appointments, SLA risk, work packs, outbox and approval controls. | **Partial; Work Order-centric governance exists.** | Cross-department configurable workflow designer/runtime, durable timers, escalation, retries/compensation, integration failure recovery, version migration and end-to-end process analytics. |
| 4 | Omnichannel Contact Center | AI contact-center module: consented conversation handling, encrypted transcript storage, policy-based human handoff, queue/claim lifecycle, CRM customer linking, browser voice bootstrap and security tests. | **Partial; candidate foundation, not a connected production contact center.** | Real PSTN/SIP carrier or provider, media/queue/recording operations, WhatsApp/email/SMS adapters, inbound/outbound/transfer/hold/conference/callback acceptance, consent/retention review and native-speaker language tests. |
| 5 | GIS intelligence and field routing | GIS-ready customer/site/assets, dispatcher map, geofencing, technician check-ins, location trail and straight-line Haversine candidate ranking; optional buyer-operated OSRM adapter documented. | **Partial GIS and dispatch; no universal road-routing service.** | Buyer-approved map/tile/geocoding provider, production PostGIS runtime acceptance, licensed road routing/traffic ETA, route matrix/optimization, topology/network analysis, large-data/device performance and privacy acceptance. |
| 6 | Operational cost and profitability | Estimates/quotes, invoices, payment recording, parts/inventory and work-order operations. | **Commercial billing foundation; operational profitability not demonstrated.** | Actual labor/technician cost, parts cost basis, travel/overhead allocation, downtime cost, budget-vs-actual, contract/customer/site/branch margin, forecast and reconciliation to finance/ERP. |
| 7 | Evidence, governance and compliance | Work-order evidence packages with attachment re-hashing and canonical SHA-256 digest; audit/provenance records; evidence graph/center; tenant isolation and governed approval boundaries. | **Strong technical foundation; legal immutability/compliance certification not demonstrated.** | Independent signing/anchoring or WORM storage, external key custody, retention/legal-hold/deletion workflows, jurisdictional policy mapping, auditor acceptance and production control evidence. |
| 8 | Decision and scenario simulation | Deterministic capacity what-if scenario; fault/incident scenario simulation; causal evidence graph; replay package; recommendations require human approval. | **Bounded operational simulation implemented; enterprise simulation partial.** | Financial scenario model, resource/capacity constraints calibrated against history, uncertainty/confidence, reproducibility across versions, buyer-specific assumptions and physical/engineering simulation where relevant. |

## Evidence references inspected

### Product boundary and declared exclusions
- `backend/PRODUCT_SCOPE.md`: explicitly includes cockpit, work orders, SLA risk, technician dispatch candidates, commercial estimates/invoices/payments, operational autopilot and evidence controls; explicitly excludes AI runtime/predictive failure models, production PostGIS certification, live road routing/traffic ETA absent buyer integration, real hosted email/SMS/WhatsApp, and production DR certification.
- `backend/docs/ARCHITECTURE.md`: confirms Haversine straight-line routing only; maps/road routing, telephony, external identity and provider services require buyer accounts, licenses and live acceptance.
- `backend/INTEGRATION_DEPENDENCIES.md`: external provider accounts, licenses, credentials and live acceptance remain buyer dependencies.
- `docs/architecture/ENTERPRISE_SYSTEMS_BLUEPRINT_V2_2026-11-27.md` and `docs/architecture/DIGITAL_TWIN_AND_GIS_EXPANSION_2026-11-27.md`: target architecture and acceptance gates; both explicitly distinguish target architecture from production implementation.

### Focused implementation and test references
- Command center / intelligence: `backend/src/operational-autopilot.js`, `backend/src/operational-intelligence-fabric.js`, `backend/src/platform-intelligence-layer.js`; tests `backend/test/operational_intelligence_fabric.test.js`, `backend/test/platform_intelligence_layer.test.js`.
- Digital twin: `backend/src/digital-twin-core.js`, `backend/src/digital-twin-seal.js`; tests `backend/test/digital-twin-core.test.js`, `backend/test/platform_intelligence_layer.test.js`.
- Contact center: `backend/src/ai-contact-center.js`; tests `backend/test/ai_contact_center.test.js`, `backend/test/contact-center-workbench.test.js`.
- GIS: `backend/src/geofencing.js`, dispatcher-map routes in `backend/src/server.js`; tests `backend/test/geomap.test.js`, `backend/test/dispatcher-map-geojson.test.js`, `backend/test/osrm-https-production.test.js`.
- Commercial: `backend/src/commercial.js`; tests `backend/test/commercial.test.js`, `backend/test/commercial-acceptance-http.test.js`.
- Evidence and integrity: `backend/src/integrity-graph.js`, `backend/src/operational-autopilot.js`, `backend/src/authorization-evidence.js`; tests `backend/test/buyer_evidence_package.test.js`, `backend/test/operational_intelligence_fabric.test.js`, `backend/test/tenant-isolation-matrix.test.js`.

## Recommended investment sequence

The order below optimizes for provable buyer ROI and avoids expensive provider/hardware dependencies before a target customer is selected.

1. **Operational profitability (new capability):** build cost ledger and contribution-margin views from work orders, labor, parts, travel and downtime. This is the clearest missing financial decision layer.
2. **Command Center (extend existing foundation):** unify current cockpit, health, SLA, incidents, outbox and field operations with explicit freshness and accountable next action.
3. **Cross-department workflow (extend existing Work Order governance):** connect request → approval → dispatch/procurement → execution → customer acceptance → financial closeout.
4. **GIS dispatch optimization (extend existing map):** first add licensed road routing/route matrix and measurable travel-time reduction; postpone advanced network analytics until buyer data exists.
5. **Contact Center (vertical investment):** select a real provider and target sector, then complete real call/channel acceptance; do not sell the current candidate as full telephony.
6. **Digital twin / predictive maintenance (buyer-led investment):** begin only with a committed asset owner, sensor/SCADA access and labeled failure history.
7. **Evidence and compliance (harden existing foundation):** prioritize independent key custody/anchoring and buyer-specific retention/legal review rather than adding more evidence screens.
8. **Scenario simulation (extend current deterministic core):** add cost/SLA/resource scenarios after cost data and historical baselines are trustworthy.

## Proposed acceptance metrics

| Capability | Buyer outcome metric | Minimum evidence before sales claim |
|---|---|---|
| Command Center | Detection-to-owner time; incident resolution time; stale-data rate | Live integration probes, timestamps/freshness, representative workload and alert precision review |
| Digital Twin | Unplanned downtime; sensor freshness; prediction precision/recall | Real source telemetry, labeled holdout set, prospective evaluation and drift report |
| Workflow | End-to-end cycle time; manual touches; SLA attainment | Cross-system process test including retries, duplicate events, failure recovery and audit |
| Contact Center | Answer speed; abandon rate; first-contact resolution | Provider-backed inbound/outbound tests, queue/media tests and channel-specific acceptance |
| GIS | Dispatch-to-arrival time; travel distance; on-time arrival | Licensed routing source, real field routes and baseline comparison |
| Profitability | Gross margin per work order/customer/site; cost variance | Reconciled labor/parts/travel/overhead ledger against finance source |
| Evidence | Audit preparation time; evidence completeness; integrity failures | Independent verification, retention/deletion drill and auditor/customer review |
| Simulation | Forecast error; scenario decision quality | Versioned assumptions, reproducible runs and backtest against observed outcomes |

## Product strategy guardrails

- Do not describe architecture documents, API placeholders, local simulations or candidate modules as live enterprise integrations.
- Do not label predictive maintenance, production telephony, legal WORM, road ETA or PostGIS production certification as complete without their stated acceptance evidence.
- Keep the core sector-neutral; sell domain packs only after a named buyer workflow and data source justify them.
- Every funded feature must identify buyer, costly problem, baseline metric, target outcome, external dependency owner, acceptance test and rollback plan.
- This matrix does not change the 242-item closure ledger or close any release/production acceptance item.
