# OpsCore Enterprise — Multi-Sector Product & Operating Model

**Status:** TARGET ARCHITECTURE / IMPLEMENTATION REQUIRED — NOT CERTIFIED  
**Applies to:** Warehouse Operations (WMS), Global Commerce Store, Customer Experience Portal  
**Branch:** `architecture/three-surface-separation-20261216`  
**Decision:** Multi-sector is a first-class domain dimension, not a storefront filter or a hard-coded industry mode.

## 1. Executive rule

OpsCore is a **multi-sector, multi-organization, multi-site enterprise platform**. It must support multiple business sectors within one enterprise tenant and multiple tenants operating in different sectors, without mixing their records, policies, catalogues, inventory, customers, or analytics.

The platform must not assume that every sector sells physical products, uses warehouses, charges tax the same way, or follows the same service lifecycle. Each sector activates a versioned capability pack and policy configuration over shared platform primitives. Sector packs extend workflows; they do not fork the security, identity, audit, tenancy, or data-governance foundations.

A sector label on a product or a dropdown in the UI is **not** proof of multi-sector capability.

## 2. Sector model

### 2.1 Required hierarchy

Use explicit, stable identifiers and relationships:

- **Platform** — shared technical control plane and platform-level governance.
- **Tenant / legal organization** — the data ownership and authorization boundary.
- **Business unit** — an operating division within a tenant.
- **Sector** — the business domain classification and policy/capability pack selected by a tenant/business unit.
- **Site / branch / facility** — physical or logical operating location.
- **Department / team** — responsibility and workflow assignment.
- **User / service identity** — actor whose grants are scoped to tenant, business unit, sector, site and resource.
- **Customer / supplier / partner** — external party with tenant-scoped relationships and explicit access grants.

A tenant may operate in multiple sectors. A user may be authorized for several sectors or sites, but only through explicit grants. No implicit access is granted because two sectors share a tenant.

### 2.2 Sector registry

Maintain a centrally governed, versioned sector registry. Each sector entry must include:

- immutable `sector_id`, stable `sector_code`, localized display names and lifecycle state;
- capability-pack identifier and semantic version;
- supported item/service types and lifecycle templates;
- inventory, procurement, fulfilment, returns and asset policies where applicable;
- pricing, quotation, tax and currency policy references (configuration, not hard-coded tax advice);
- required data fields, validation rules and retention classifications;
- compliance/control profile references and jurisdiction applicability;
- enabled integrations and permitted event subscriptions;
- migration compatibility and deprecation metadata.

Sector registry changes require schema validation, compatibility review, audit and a migration plan. Do not let arbitrary users create sector codes or redefine platform-wide policy.

### 2.3 Initial sector coverage model

The platform must be extensible for, but not hard-coded to, these representative domains:

| Sector family | Typical operating model | WMS capabilities | Store capabilities | Portal capabilities |
|---|---|---|---|---|
| Retail & distribution | SKU, variants, stock, fulfilment, returns | receiving, put-away, picking, replenishment, lot/serial as needed | catalogue, promotions, checkout, shipment and returns | orders, returns, warranty, support |
| Manufacturing & industrial | raw materials, BOM, work-in-progress, finished goods, MRO | lots, quality holds, BOM consumption, production issue/receipt, traceability | B2B catalogue, RFQ, contract pricing, spare parts | service cases, equipment, maintenance, documents |
| Construction & contracting | projects, sites, equipment, materials | project/site stock, equipment custody, transfers, consumption | project quotation and approved material orders | project milestones, submittals, claims, work orders |
| Healthcare & laboratory | controlled supplies, batches, expiry, equipment | FEFO, quarantine, cold-chain evidence where required, serial/lot traceability | restricted catalogue and approval-based ordering where lawful | service requests, equipment maintenance, authorized documents |
| Logistics & transport | depots, fleets, consumables, shipment units | depot stock, fleet parts, custody and movement | service/parts ordering if enabled | shipment/service visibility and incident cases |
| Professional & field services | service catalogue, people, appointments, deliverables | optional consumables/tools/assets | service packages, quote and booking where applicable | cases, appointments, contracts, deliverables and SLA |
| Hospitality & facilities | locations, consumables, equipment, recurring services | site replenishment, expiry, asset maintenance | optional B2B procurement catalogue | facilities requests, recurring work, SLA and feedback |
| Education & training | institutions, campuses, training programmes and enrolment | campus stock, controlled assets, approvals | approved procurement catalogue if enabled | learner/institution cases, training services, documents and approvals |
| Public sector & government | agencies, departments, public facilities and regulated procurement | public-facility stock, controlled assets, approvals and traceability | approved procurement catalogue where legally enabled | citizen/institution services, records, cases, documents and audit |

This table is a coverage model, not a claim that all sector workflows or regulatory controls are already implemented. New sectors must be added through reviewed capability packs, not custom conditionals scattered across the application.

## 3. Three products, each sector-aware

### 3.1 Warehouse Operations (private WMS)

WMS is the authoritative owner of physical inventory, warehouse locations, stock movements, reservations, asset custody and procurement receiving. It must support:

- multiple tenants, business units, sectors, sites, warehouses, zones and bins;
- item classes including raw material, consumable, spare part, tool, equipment, capital asset, resale product, service part, work-in-progress and quarantine;
- sector-specific item attributes and validation without weakening common controls;
- lot/batch, serial, expiry, warranty, quality status and provenance where applicable;
- FIFO/FEFO or other explicitly configured picking strategies;
- project/job/work-order reservations and consumption for sectors that require them;
- procurement, supplier quality, receiving, inspection, returns, cycle count and approved adjustments;
- asset assignment, custody, maintenance, calibration and disposal where applicable;
- per-sector/site dashboards, valuation rules, replenishment and exception reporting.

Every inventory record and movement must be bound to tenant, sector, site and warehouse context. A movement across sectors is not a normal transfer: it requires an explicit authorized inter-sector transfer workflow, compatible item classification, approvals, accounting/reference data and a complete audit trail.

WMS remains private employee-only infrastructure. Sector diversity must never cause a public Store or customer token to gain WMS access.

### 3.2 Global Commerce Store

Store is the authority for public/customer-facing merchandising, offers, carts, checkout, commercial orders, payment orchestration and customer-visible returns. It must support:

- multiple storefronts, markets, locales, currencies and sector catalogues;
- physical products, configurable/variant products, spare parts, digital deliverables and service offerings where enabled;
- sector-specific attributes, filters, comparison and technical specifications;
- B2C, B2B, RFQ, negotiated price lists and contract pricing as permitted by the sector pack;
- tax/shipping/payment rules selected by market and legal configuration;
- sector-aware promotions and eligibility rules with deterministic precedence;
- sanitized availability projections from WMS; never raw stock ledger, supplier cost or bin location;
- sector-specific order lifecycles, fulfilment, returns, refunds and warranty workflows;
- customer-visible terms and approval steps for restricted or regulated catalogues.

A product may be associated with more than one sector only through explicit catalogue governance. The system must not infer eligibility from a free-text category. Search, recommendations, feeds, analytics and exports must all apply the same tenant/sector/market visibility policy.

### 3.3 Customer Experience Portal

Portal is the customer-facing authority for service relationships, cases, conversations, appointments, work orders, documents, customer notifications and satisfaction. It must support:

- multiple customer organizations and multiple authorized contacts per organization;
- sector-specific service catalogues, intake forms, required evidence and case categories;
- configurable SLA calendars, severity, assignment, escalation and approval matrices;
- project, asset, equipment, shipment, subscription, order and contract references as applicable;
- omnichannel conversations with consent, channel provenance and auditable handoff;
- knowledge bases partitioned by tenant, sector, customer entitlement and locale;
- AI-assisted triage and knowledge retrieval constrained by the same authorization rules as human users;
- human escalation for uncertainty, sensitive decisions, customer request or policy thresholds;
- sector-specific customer-visible timelines and documents without exposing internal WMS data or another customer's records.

## 4. Shared platform primitives and sector capability packs

Shared primitives should include identity, tenant isolation, authorization, audit, files, notifications, workflow orchestration, search infrastructure, event transport, observability, integration management and policy evaluation.

Sector capability packs may add or configure:
- domain entities and typed attributes;
- workflow state machines and approval matrices;
- forms, validations and document templates;
- inventory strategies and quality controls;
- commercial catalogue/quote/order rules;
- service case taxonomies and SLA policies;
- reports, metrics and operational dashboards;
- integrations and jurisdiction-specific control references.

A capability pack must declare its dependencies, migrations, API/event versions, permissions, data classification, operational ownership, tests and rollback behavior. Feature flags are not authorization. Disabled UI controls must also be denied by the backend.

## 5. Cross-sector workflows

The platform must explicitly model cross-sector work rather than silently sharing records:

1. **Shared customer, separate sector relationship:** a customer organization may buy from Retail and request Industrial maintenance. Its identity may be shared, but cases, entitlements, pricing, contracts and data access remain sector-scoped.
2. **Inter-sector stock movement:** requires an approved transfer record, source/destination sector and site, stock classification compatibility, cost/accounting reference where applicable, and dual-sided ledger entries.
3. **Project procurement:** Portal service/project request may create an approved procurement demand; WMS owns the requisition/receipt and Store may provide a supplier-facing catalogue/quote flow only through a bounded contract.
4. **Order-to-service:** Store order may create a Portal service entitlement or warranty record through a signed event; Portal cannot mutate the commercial order.
5. **Shared enterprise analytics:** aggregate metrics are available only to explicitly authorized enterprise roles and must preserve tenant, sector and data-classification controls. Drill-down access is checked independently.

## 6. Authorization and isolation matrix

Every request and persisted business record must carry a server-validated tenant context and, where relevant, business unit, sector and site context.

- Tenant boundary is mandatory and non-overridable.
- Sector boundary is mandatory by default; cross-sector access requires an explicit permission and purpose.
- Site/warehouse boundary is mandatory for operational roles.
- Customer users are additionally scoped to customer organization, relationship, case/order and document entitlement.
- Service identities are limited to exact API audiences, actions and resource classes.
- Platform administrators do not automatically receive business-data access; privileged support access must be time-bound, approved, reason-coded and audited.
- Database row-level security is defense in depth, not the sole boundary.
- Search indexes, caches, exports, analytics, background jobs, notifications and AI retrieval must enforce identical scope rules.

Required negative tests include tenant substitution, sector substitution, site substitution, guessed object IDs, cross-sector event replay, stale entitlement, cache-key collision, export leakage and AI prompt injection attempting to retrieve another sector's or tenant's data.

## 7. Data and API contract requirements

Minimum context fields (where applicable):

- `tenant_id`
- `business_unit_id`
- `sector_id`
- `site_id`
- `actor_id` and actor type
- `resource_id` and resource type
- `authorization_decision_id`
- `correlation_id` / trace ID
- event ID, schema version and occurred-at timestamp for events

The server derives and validates context from authenticated claims and authoritative relationships. It must never trust tenant/sector IDs supplied only by browser input.

Cross-domain APIs and events must be versioned, authenticated, idempotent and explicitly allow-listed. The Store can request a stock reservation but cannot write inventory. Portal can request a customer-visible service action but cannot mutate WMS or commercial order authority. WMS publishes sanitized inventory and fulfilment events only.

## 8. Migration and implementation plan

1. **Baseline model audit:** inspect current entities, migrations, routes, UI and tests for tenant, sector, site, item classification, customer and workflow fields. Record actual implementation versus gaps; do not repeat historical branch inventory.
2. **Canonical sector registry:** define stable sector IDs/codes, capability-pack schema, lifecycle and governance. Map existing sector values without destructive renaming.
3. **Context propagation:** implement server-derived tenant/sector/site context and deny-by-default authorization helpers. Add adversarial HTTP and database tests before expanding UI.
4. **WMS:** complete private employee boundary, sector-aware item/asset/warehouse workflows and cross-sector transfer controls.
5. **Store:** introduce Store-owned API/BFF, sector/market catalogue projection, pricing/quote and checkout lifecycle; remove legacy Portal commerce routes after verified migration.
6. **Portal:** introduce Portal-owned API/BFF, sector-aware case taxonomy, SLA, conversations, knowledge and service workflows.
7. **Events and projections:** transactional outbox, versioned event schemas, replay protection, dead-letter handling and observable projection lag.
8. **Data isolation:** separate database roles/schemas or stores with tested grants, RLS and rollback; production changes require explicit owner approval and recovery plan.
9. **Sector acceptance packs:** test representative end-to-end workflows for every enabled sector pack. A sector is not marked enabled until its required workflows and controls pass.
10. **Operational certification:** load, failure isolation, restore, accessibility, mobile, security and business acceptance tied to exact commit and environment.

No production DB, network, DNS, identity provider, payment provider or deployment change is authorized by this document.

## 9. Definition of done

Multi-sector capability is accepted only when:

- at least two distinct sector packs can be enabled for one tenant without data or workflow collision;
- two tenants can use the same sector without cross-tenant access;
- sector-specific fields and workflows validate server-side;
- user/service permissions are tested across tenant, sector and site boundaries;
- WMS, Store and Portal each retain their own domain authority;
- cross-sector workflows are explicit, approved and auditable;
- search, reports, cache, exports, notifications and AI obey the same scope policy;
- migration, rollback, backup and restore are rehearsed;
- representative E2E workflows pass for each enabled sector;
- evidence names the exact tested SHA, environment, run and artifact digest.

Until then, report sector coverage as **NOT IMPLEMENTED**, **PARTIAL**, **TESTED**, or **OWNER_REQUIRED** per capability. Do not claim global/multi-sector readiness based on a sector selector or successful build.

## 10. Known current limitation in PR #1102

The current Store frontend contains a sector filter and renders `sector_code` on product cards. This is only a presentation-level indication that the existing catalogue response contains a sector value. It does not prove a governed sector registry, tenant/business-unit/sector authorization, sector-specific workflows, cross-sector transfer controls, or isolation across database, search, cache and AI. The WMS and Portal sector capabilities must be measured from backend contracts and adversarial tests before being described as implemented.

**Release status remains OPEN — NOT CERTIFIED.**


## 11. First code foundation in PR #1102

The branch now includes:
- `backend/config/sectors/registry.json`: a versioned registry with a general-operations baseline plus nine separately governed business-sector packs, including distinct Education & Training and Public Sector & Government entries.
- `backend/src/sector-registry.js`: registry validation, active-sector lookup and an explicit assignment guard that rejects a sector absent from the caller-supplied enabled-sector set.
- `backend/test/sector-registry.test.js`: regression coverage for unique identifiers, multiple sector packs, explicit assignment denial and malformed pack versions.
- `backend/scripts/sector-neutrality-gate.js`: the source-neutrality gate requires at least ten unique registry entries, including distinct Education & Training and Public Sector & Government packs, with capability-pack metadata.

**Scope limitation:** the registry is a governed catalogue foundation. PR #1104 adds persisted tenant-sector/site assignments, membership grants, server-side WMS authorization, legacy-record quarantine and PostgreSQL RLS migrations; those controls remain pending merge and successful acceptance on `main`. The current branch does not yet establish independent Store and Customer Portal data-plane/session boundaries or sector-specific end-to-end workflows. No sector should be described as fully operational for a tenant until the relevant persistence, route enforcement, negative tests and sector workflow acceptance are verified on `main`.
