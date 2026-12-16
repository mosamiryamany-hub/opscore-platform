# OpsCore Enterprise — Warehouse, Store & Customer Portal Separation

**Decision record:** OPSC-ADR-2026-12-16-01  
**Status:** IMPLEMENTATION IN PROGRESS — FIRST UI/WORKFLOW SLICE IN PR #1102; NOT CERTIFIED  
**Baseline:** `main` at `26f19b68c24eecc6e156bb462949dca01b1fb9d5`  
**Scope:** Enterprise architecture and staged delivery for three independently governed product surfaces.

## 1. Executive decision

OpsCore shall expose three distinct products within one enterprise platform:

1. **Warehouse & Inventory Operations (WMS):** private employee-only operational system for all company-owned materials, raw materials, equipment, tools, spare parts, consumables, resale stock and internal-use stock.
2. **Commerce Store:** customer-facing digital commerce product with its own storefront, catalog presentation, pricing, promotions, cart, checkout, orders, delivery, returns and merchandising.
3. **Customer Experience Portal:** customer-owned service workspace for account administration, service requests, questions, cases, support conversations, appointments, contracts, work orders, documents, invoices, notifications and service history.

These are not merely tabs or role variants of one screen. They require separate application boundaries, authorization policies, data ownership, deployment/security boundaries and operational acceptance. Shared enterprise capabilities may be reused through explicitly versioned APIs and events; direct cross-domain database access is prohibited.

This decision does **not** assert that the separation is already implemented. It establishes the target architecture and acceptance conditions to be delivered in reviewed increments.

## 2. Baseline facts observed on main

The following are source observations, not target-state claims:

- `backend/web/supply-chain.html` currently presents inventory, warehouses, suppliers, procurement, sales orders and customer portal administration in one Supply Chain Command page.
- That same page's catalog form includes a “Publish to customer marketplace” flag.
- `backend/web/portal.html` currently combines the equipment/material catalog, basket, purchase requests and order history with work orders and appointments.
- `backend/src/server.js` routes customer portal exchange, overview, catalog, orders, order details, work orders and appointments through `/api/v1/portal/*`.
- `backend/src/enterprise-supply-chain.js` owns inventory ledger, reservations, warehouses, bins, stock balances, lots/serials and customer-order reservation/fulfillment operations.
- `backend/src/firewall.js` provides application-level request inspection/rate-limit controls. It is not proof of a dedicated private network, cloud firewall, WAF policy or isolated warehouse deployment.
- The repository documents a PostgreSQL runtime, tenant RLS controls and an `opscore_runtime` least-privilege role. Those controls do not, by themselves, prove the three product domains have independent data stores or independent network trust zones.

**Current measured conclusion:** the source has meaningful supply-chain, customer-commerce and portal capabilities, but the user-requested product, UI and security separation is not yet demonstrated. Existing shared code and combined UI are not to be relabelled as completed isolation.

## 3. Product boundary and ownership

### 3.1 Warehouse & Inventory Operations (WMS)

**Audience:** authorized employees, warehouse operators, procurement, inventory controllers, auditors and approved service accounts only.

**Owns:**
- Item master for materials, equipment, spare parts, tools, consumables and resale/internal-use classification.
- Warehouses, sites, zones, aisles, racks, bins and capacity.
- Receipts, put-away, picks, issues, transfers, returns, cycle counts and stock adjustments.
- Inventory ledger, lot/batch/serial identity, expiry, warranty and provenance.
- Available-to-promise calculation, reservations, replenishment and stock valuation inputs.
- Supplier operational records, approved supplier catalogues, purchase requisitions, purchase orders and goods receipt.
- Internal asset/equipment issue, custody, return, maintenance and disposal records.
- Exception queues, discrepancy resolution and immutable/auditable operator actions.

**Mandatory inventory classification:** every stock-managed item must have an explicit disposition such as `RESALE`, `INTERNAL_USE`, `SERVICE_CONSUMPTION`, `CAPITAL_ASSET` or `QUARANTINE`. The classification must govern which downstream domain can request it. No public catalog query may expose internal-use, quarantined, supplier-confidential or restricted inventory.

**Security boundary:**
- Private ingress only; no public warehouse UI/API routes.
- Dedicated warehouse application identity and employee MFA; privileged operations require step-up authentication.
- Network segmentation and default-deny ingress/egress; only approved identity, API gateway, event broker, monitoring, backup and integration paths.
- WAF/API security at public edges; private service-to-service mTLS, workload identity and short-lived credentials.
- No browser-to-database connections and no Store/Portal credentials with WMS database grants.
- Least-privilege roles, tenant/org/site/warehouse scope, separation of duties for adjustments, write-offs and approvals.
- Tamper-evident audit trail for receiving, movement, reservation, issue, adjustment, master-data and privileged access events.
- Encryption in transit and at rest, managed key rotation, isolated backups, tested restore, alerting and incident response.
- Egress allow-listing and SSRF protections; no arbitrary webhook destination from the warehouse trust zone.

**Required operational modes:** the warehouse must continue receiving, picking, issuing, transferring and recording controlled local transactions during a Store or Customer Portal outage. Any offline mode must use signed/authorized device identity, bounded offline permissions, idempotent synchronization and conflict reconciliation; it must never silently overwrite ledger history.

### 3.2 Commerce Store

**Audience:** public visitors, registered buyers, business procurement customers and approved sales staff.

**Owns:**
- Public product catalogue projection, product content, categories, variants, images, technical specifications and merchandising.
- Search, filtering, comparison, recommendations and availability messaging.
- Customer-specific price lists and B2B quote requests where authorized.
- Promotions, coupons, campaign rules, carts, checkout and order lifecycle.
- Tax/shipping calculation, payment-provider orchestration, fulfilment status, returns, refunds and warranty purchase context.
- Storefront analytics, conversion, abandoned-cart and customer consent preferences.

**Must not own or expose:**
- Warehouse ledger, bin/rack locations, supplier cost, purchase orders, internal-use assets, staff actions or exact restricted stock.
- Direct database credentials or direct queries against WMS tables.
- Raw cardholder data. Payment details must be handled by a PCI-appropriate payment provider/hosted fields; OpsCore stores provider tokens and non-sensitive transaction references only.

**Inventory contract:** the Store consumes a sanitized availability projection. Checkout submits an idempotent reservation command to the private Inventory API. The WMS validates current policy and stock atomically and returns a reservation reference or a controlled rejection. The Store cannot decrement or edit stock balances itself. Events such as `CatalogItemPublished`, `AvailabilityChanged`, `ReservationAccepted`, `ReservationExpired`, `OrderPaid`, `FulfilmentDispatched` and `ReturnReceived` are versioned, authenticated and idempotent.

**Customer experience:** premium responsive storefront, accessibility, fast search, product detail richness, transparent delivery/returns, secure checkout, clear order tracking and localized currency/language only where configured and tested.

### 3.3 Customer Experience Portal

**Audience:** authenticated customer users and customer administrators, scoped to their own organization/account and authorized relationships.

**Owns:**
- Customer identity linkage, profile, organization membership, contacts, preferences and consent.
- Service request intake, questions, complaints, cases, support ticket history, SLA and escalation.
- Omnichannel conversation history (web chat, email, messaging/voice only when a provider is configured and verified).
- AI-assisted triage, knowledge retrieval, classification, suggested response and routing to the correct human team.
- Customer-specific service catalogue, appointments, work orders, assets, documents, contracts, invoices and service evidence.
- Notifications, status timeline, feedback, customer satisfaction and self-service knowledge base.
- Deep links to Store purchases and orders without duplicating commerce authority.

**Must not own or expose:**
- Warehouse employee console, internal inventory ledger, supplier data, internal costs, private stock locations or other customers' records.
- Internal employee credentials or privileged WMS actions.
- Cross-customer search or AI retrieval without explicit authorization and tenant filters.

**AI and human service rules:**
- AI responses must be grounded in an approved tenant-scoped knowledge source and disclose uncertainty.
- High-risk, low-confidence, repeated-failure, policy-sensitive or customer-requested conversations must route to a human.
- The AI cannot approve refunds, change contracts, grant access, commit stock adjustments or make other privileged mutations without an explicit authorized workflow and human approval.
- Conversation and attachment access must be scoped, encrypted, audited and retention-governed.
- The customer can inspect case status, assigned team, next action, response history and escalation route.

## 4. Target system architecture

### 4.1 Separate applications and bounded contexts

Create independently deployable application surfaces and backend bounded contexts:

- `warehouse.ops.<approved-domain>` — private employee access, private ingress, WMS BFF/API.
- `store.<approved-domain>` — public commerce frontend and Store BFF/API.
- `portal.<approved-domain>` — authenticated customer workspace and Portal BFF/API.
- `api.<approved-domain>` — edge gateway and shared public API routing where appropriate.
- Private service network — Inventory/WMS services, event broker, audit, identity adapters and internal integrations.

The hostnames above are examples only; DNS, certificates, production projects and deployment permissions require owner approval. Do not publish or create production DNS from this decision record.

### 4.2 Data ownership and storage isolation

Preferred target: independently permissioned data stores for WMS, Commerce and Customer Portal, with separate database roles, credentials, encryption/key boundaries, backup policies and restore tests. A dedicated WMS database/private subnet is the strongest isolation target.

If the existing deployment constraints require a staged shared PostgreSQL cluster first, use separate schemas and database roles as a temporary transition only:
- WMS schema: private; no Store or Portal grants.
- Commerce schema: only Store-owned catalogue, pricing, carts and orders; no direct WMS table grants.
- Portal schema: only customer profiles, cases, conversations, preferences and references; no direct WMS table grants.
- Enforce RLS and FORCE RLS where supported, but do not treat RLS as a substitute for network/service isolation.
- A cross-schema read or write from a public-facing role is a release-blocking architecture violation.
- Record a dated migration plan to dedicated data stores; no indefinite “temporary” shared access.

Do not dual-write the same business fact from multiple domains. Each domain has one authoritative writer. Cross-domain projections are asynchronously updated from an outbox/event stream and carry event ID, schema version, source domain, aggregate ID, tenant ID, event time and trace/correlation ID.

### 4.3 Integration contracts

All cross-domain communication must pass through versioned contracts:
- Public Store/Portal -> Gateway -> Store/Portal service.
- Store -> private Inventory reservation API only via a narrowly scoped service identity.
- WMS -> sanitized availability events/projections; never expose internal ledger rows.
- Commerce -> Portal order-summary events or read API scoped to the authenticated customer.
- Portal -> service/work-order API using customer-scoped claims.
- Shared identity uses separate audiences/scopes for employee, service workload and customer sessions. A customer token must never be accepted by a warehouse endpoint.
- Service-to-service requests require workload identity, mTLS where available, explicit audience, scope, expiry and replay/idempotency protection.
- Every request propagates trace ID and records authorization outcome without logging secrets or unnecessary personal data.

### 4.4 Failure isolation

- Store outage must not interrupt receiving, internal issue, cycle count or warehouse transfers.
- Portal outage must not interrupt Store checkout or WMS operations.
- WMS outage must fail closed for new physical stock reservations/fulfilment; Store may display last-known availability with a clear timestamp and disable checkout when reservation cannot be confirmed.
- Event lag must be observable; stale projections are labelled and checkout uses authoritative reservation confirmation.
- Circuit breakers, bounded retries, dead-letter queues and operator replay tools must be idempotent and audited.

## 5. Security baseline and verification

Security targets are design requirements, not certifications. Align implementation and independent review with:
- OWASP ASVS for web application controls.
- OWASP API Security Top 10 for API authorization and abuse controls.
- Zero Trust principles, least privilege, MFA and separation of duties.
- Secure SDLC, dependency and secret scanning, signed build provenance and tamper-evident audit.
- Applicable privacy, consumer protection, tax, payment and data residency obligations for the actual markets and customer data.

Required controls:
1. Separate employee/customer identities and token audiences.
2. MFA for all privileged WMS and admin access; phishing-resistant MFA for highly privileged roles where supported.
3. Network policy: default deny; explicit service-to-service allow list; no public WMS ingress.
4. Database: distinct roles/credentials, least privilege, RLS/FORCE RLS tests and explicit denial tests.
5. API: object-level authorization, tenant binding, scope enforcement, rate limits, request validation, idempotency and replay resistance.
6. Browser: CSRF protection, secure HttpOnly SameSite cookies, CSP, strict CORS, session rotation and secure headers.
7. Secrets: managed secret store, no repository/chat secrets, rotation evidence and least-privilege provider scopes.
8. Audit: actor, tenant, action, resource, decision, timestamp, correlation ID and integrity verification.
9. Data protection: encryption, retention/deletion policy, export controls, backup isolation and restore exercises.
10. Monitoring: authentication anomalies, privilege changes, unusual inventory movements, reservation abuse, data exfiltration indicators and event backlog alerts.

## 6. Functional scope matrix

| Capability | WMS | Store | Customer Portal |
|---|---|---|---|
| Item master / internal-use classification | Authoritative | Sanitized projection | Service-relevant projection |
| Warehouses, bins, stock ledger | Authoritative | Never exposed | Never exposed |
| Supplier and purchase orders | Authoritative | Not exposed | Not exposed |
| Product content and merchandising | Supplies eligible facts | Authoritative | Links/preview |
| Pricing and promotions | Cost inputs only | Authoritative | Customer-visible summary |
| Cart and checkout | Reservation command only | Authoritative | Store link/order view |
| Reservation / physical fulfilment | Authoritative stock execution | Requests and tracks | Customer status only |
| Customer cases and support | No customer-facing authority | Order-support reference | Authoritative |
| AI customer service | No public agent surface | Optional shopping assistant via scoped API | Authoritative service assistant |
| Employee approvals and audit | Authoritative | Store operations only | Customer-visible case timeline only |

## 7. Delivery sequence

No production database, firewall, DNS, payment provider or customer identity changes are authorized by this document.

1. **Inventory and boundary audit:** map current source routes, pages, entities, permissions, tests and migrations for the three domains. Do not re-inventory historical branches.
2. **Authorization contract:** define employee, service and customer token audiences; WMS-only roles; Store scopes; Portal customer scopes; deny-by-default tests.
3. **WMS private boundary:** isolate warehouse UI/API from public routes; introduce dedicated service identity and private ingress policy in a non-production environment first.
4. **Commerce Store:** create a distinct Store surface/BFF and catalogue/order ownership; remove warehouse administration from Store; implement sanitized inventory projection and reservation API contract.
5. **Customer Portal:** create a service-first Portal surface/BFF; remove warehouse functions and direct commerce authority; integrate case management, knowledge, routing and order references.
6. **Data separation:** move to independently permissioned schemas/stores through reviewed migrations, export/restore rehearsal and reversible cutover plan. Production requires explicit owner authorization.
7. **Event integration:** add transactional outbox, schema-versioned events, idempotent consumers, dead-letter handling and replay evidence.
8. **Adversarial acceptance:** verify network, token, role, tenant, object-level, database and AI retrieval boundaries.
9. **Operational acceptance:** load, resilience, recovery, monitoring, accessibility, browser E2E and real customer/warehouse workflow tests.
10. **Release:** merge reviewed increments to `main`, deploy only through protected production workflow and update evidence manifest/ledger from actual results.

## 8. Mandatory acceptance tests

### WMS
- Public internet cannot reach WMS UI/API or database.
- Customer and Store credentials receive 401/403 for every WMS endpoint, including guessed IDs and alternate HTTP methods.
- Warehouse operator can perform only assigned site/warehouse tasks; supervisor-only actions require separate authorization.
- Tenant A cannot read, mutate, reserve, transfer or infer Tenant B stock.
- Internal-use and quarantine stock never appears in public catalog/availability.
- Concurrent reservation tests cannot oversell; idempotent retry cannot duplicate movements.
- Ledger tampering is detected; actor and approval evidence are present.
- Store and Portal outage does not block core warehouse work.
- Backup restore, recovery point and recovery time are measured in a non-production drill.

### Store
- Anonymous visitors see only published, eligible catalogue projections.
- Internal supplier cost, warehouse location, staff data, stock ledger and private item classes are absent from payloads and search indexes.
- Checkout cannot complete without a confirmed WMS reservation.
- Duplicate checkout/retry cannot create duplicate payment capture or reservation.
- Payment provider failure, timeout, webhook replay and refund paths are tested.
- Customer A cannot access Customer B cart, order, invoice, address or shipment.
- Store outage does not interrupt WMS or Portal case handling.

### Customer Portal
- Customer A cannot access Customer B profile, cases, conversations, work orders, documents or order references.
- Portal tokens are not accepted by employee or WMS APIs.
- Customer can submit a case, see status/history, receive routing/response and request escalation.
- AI retrieval is tenant- and permission-filtered; adversarial cross-tenant prompt tests return no protected facts.
- Human handoff works for customer request, low confidence, high risk and repeated failure.
- Attachments are malware/content-type/size checked and authorization is enforced on every download.
- Consent, retention, export and deletion workflows are tested.
- Portal outage does not block WMS or Store checkout.

### Cross-domain
- No public-facing database role has WMS table grants.
- No cross-domain direct SQL access is used by application services.
- All events are authenticated, versioned, idempotent and traceable.
- Stale availability is visibly timestamped; inability to reserve fails closed.
- Security tests include horizontal/vertical privilege escalation and tenant-ID substitution.
- E2E evidence records environment, deployed SHA, run ID, test account role (not secrets), result and artifact digest.

## 9. Definition of done

A surface is not “separate” merely because it has a distinct URL or menu item. Acceptance requires:
- independent product UX and navigation;
- independent backend authorization boundary and service identity;
- no forbidden cross-domain database grants;
- verified data ownership and API/event contracts;
- explicit network/deployment isolation appropriate to its threat model;
- passing positive and negative behavioural tests;
- operational monitoring, backup/recovery and support runbooks;
- evidence tied to the tested SHA and environment.

Until all required tests pass, status remains **OPEN / PARTIAL / OWNER_REQUIRED / NOT TESTED** as appropriate. No ISO, SOC 2, PCI or other external certification is implied by adopting these design targets.

## 10. Current gaps to carry into implementation

- The existing Supply Chain page combines warehouse, procurement, sales and customer invite administration.
- The existing Customer Portal combines storefront catalogue/cart/orders with service work orders and appointments.
- Existing `sc_*` supply-chain operations and portal endpoints share the current backend runtime/database path; independent database and network isolation are not established by the inspected source.
- The present application firewall is not a cloud network firewall or evidence of a private WMS subnet.
- No new production isolation, independent store, DNS, WAF, firewall or payment-provider configuration is claimed in this change.

**Review requirement:** each implementation PR must name the domain boundary changed, the API/data contract, threat model, positive tests, negative tests, migration/rollback plan (if any), and the exact main SHA against which it was validated.


## 11. First implementation slice in branch `architecture/three-surface-separation-20261216`

The following source changes are included in this branch, subject to PR review and CI:

- Added `backend/web/store.html` and `backend/web/store.js` as a dedicated customer commerce surface for catalogue discovery, basket, purchase requests and order tracking.
- Refactored `backend/web/portal.html` and `backend/web/portal.js` into a service-first customer workspace for work orders, appointments and service evidence; commerce widgets were removed from this surface.
- Renamed the employee supply-chain screen to Warehouse Operations and removed its catalogue price/publish controls and customer invitation form.
- Moved employee customer-invitation administration to a separate `customer-admin.html` / `customer-admin.js` surface, with a client-side owner/admin visibility check and a server-side `requireScope(c, 'admin')` gate on invitation issuance.
- Added distinct homepage navigation entries for Warehouse Operations, Commerce Store and Customer Service Portal.
- Added structural and JavaScript-parse tests in `backend/test/three-surface-separation.test.js`.

**Important limitation:** this is the first *presentation and workflow separation* slice, not completed security or data-plane isolation. The Store currently calls the existing scoped `/api/v1/portal/catalog` and `/api/v1/portal/orders` contracts, The direct WMS-to-marketplace order read and transition UI/API dependency has been removed from the warehouse browser client. Warehouse order picking/dispatch is intentionally withheld until a narrow private inventory fulfilment command/event contract is implemented. The current runtime and database remain shared. Customer-service cases, full omnichannel routing and dedicated support workflows also remain unimplemented or unverified.

Accordingly, after this PR the UI surfaces may be described as **separated in source**, but the systems must remain **OPEN — backend/API/data/network isolation NOT YET ACCEPTED** until the remaining sections and adversarial tests are delivered. No production firewall, DNS, database, role grant or deployment change is made here.

- The Customer Access Administration page uses a client-side owner/admin visibility check and the invitation endpoint now enforces the server-side admin scope through the existing RBAC policy. The added regression test asserts that this endpoint requires admin rather than generic write scope. A full negative-role HTTP test with a non-admin principal is still required before this admin surface is security-certified.
- The Store UI uses the existing customer-scoped portal session and legacy portal commerce routes as a migration bridge. A distinct Store token audience and Store BFF/API are still required.



## 12. Follow-up security hardening in the same implementation PR

- Customer invitation issuance at `POST /api/v1/portal/access` now requires the server-side `admin` scope rather than generic `write` scope.
- `backend/test/portal-http.test.js` includes a regression assertion for the route's server-side admin gate; full non-admin principal HTTP denial remains a follow-up acceptance test.
- `backend/scripts/verify.js` now accepts whitespace formatting around the portal client's `credentials: 'include'` option. The previous verifier check failed on formatting despite the cookie exchange being implemented; this is a verifier correction, not a relaxation of the cookie requirement.
- The first UI browser/accessibility audit passed after the new Store and Customer Access Administration pages were added to the audit page set. The current head is undergoing a fresh complete CI/acceptance cycle.

- Removed the warehouse browser client's direct `GET /api/v1/marketplace/orders` and `POST /api/v1/marketplace/orders/:id/transition` calls and removed the customer sales-order console from the WMS UI. This avoids giving the warehouse browser surface direct commerce-order authority; the private fulfilment command/event contract is still pending.


## 13. Multi-sector operating model

The companion decision record [`MULTI_SECTOR_ENTERPRISE_PRODUCT_MODEL.md`](./MULTI_SECTOR_ENTERPRISE_PRODUCT_MODEL.md) is normative for sector-aware delivery across WMS, Store and Customer Portal. It defines the tenant/business-unit/sector/site hierarchy, governed sector registry, capability packs, representative sector families, cross-sector workflows, authorization boundaries, data/event context and acceptance criteria. A sector selector or `sector_code` display is not multi-sector certification. Every implementation increment must validate tenant, sector and site scope server-side and prove isolation in negative tests.
