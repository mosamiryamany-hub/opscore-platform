# OpsCore Enterprise — Unified Product Capability Inventory

**Audit snapshot:** 2026-12-14  
**Source baseline:** `main@2947c2fcefd222c966e23ebada4ba2846a713f0f`  
**Status:** INVENTORY_BASELINE / NOT_FINAL_CERTIFICATION

## Classification contract

- `UNIQUE_FEATURE`: proven unique implementation not yet in the unified release.
- `DUPLICATE`: same capability exists; record canonical implementation.
- `SUPERIOR_IMPLEMENTATION`: one implementation demonstrably improves security, correctness, performance or completeness.
- `INCOMPLETE`: code or evidence is partial.
- `INCOMPATIBLE`: incompatible contracts or behavior require a decision.
- `EXTERNAL_DEPENDENCY`: requires owner-controlled account, secret, service or provider acceptance.
- `DEVICE_REQUIRED`: final proof requires real hardware.
- `PRESENT_UNQUALIFIED`: source is present, but the required runtime/platform certificate is not yet established.

## Stable capability register

| ID | Capability | Main source anchors | Initial classification | Qualification boundary |
|---|---|---|---|---|
| CAP-IDENTITY-001 | Shared identity, web session and native login | `backend/docs/ARCHITECTURE.md`, `docs/release/INTEGRATION_CONTRACT.md`, `mobile/src` | PRESENT_UNQUALIFIED | Web uses HttpOnly session cookie; native uses mobile-login API and SecureStore. Provider-specific OIDC, revocation and cross-platform E2E must be certified per provider. |
| CAP-TENANT-002 | Tenant context, RBAC/ABAC and RLS | `backend/db/postgresql_hierarchy_rls.sql`, `backend/docs/verification/TENANT_ISOLATION_MATRIX.json`, signed tenant context routes | PRESENT_UNQUALIFIED | CI and isolated PostgreSQL evidence exist; production database and every external adapter require target-specific qualification. |
| CAP-WEB-003 | Web operations console and customer portal | `backend/web/`, `backend/src/server.js` | PRESENT_UNQUALIFIED | Production Vercel deployment is not on the current main SHA; see remediation register. |
| CAP-MOBILE-004 | Native Android/iOS application | `mobile/app.json`, `mobile/eas.json`, `mobile/package.json` | PRESENT_UNQUALIFIED | Expo native source exists; no owner-signed commercial APK/AAB or iOS Archive is certified by this snapshot. |
| CAP-OPS-005 | Executive/operations command surfaces | `docs/architecture/OPSCORE_ENTERPRISE_COMPLETION_BLUEPRINT_2026-12-12.md`, `backend/src` | PRESENT_UNQUALIFIED | Domain aggregation must preserve source freshness, independent failure states and authorization. |
| CAP-AGENT-006 | AI assistance, agent tools and governed MCP | `backend/src/mcp-server.js`, `backend/test/mcp-server.test.js`, `docs/architecture/MCP_CONTACT_CENTER_READONLY_TOOLS.md` | PRESENT_UNQUALIFIED | Tool scopes, tenant isolation, approval gates and provider/model credentials require separate tests; no autonomous safety-critical actuation is implied. |
| CAP-CONTACT-007 | Contact Center, handoffs and channel adapters | `backend/src`, `backend/test/ai_contact_center.test.js`, enterprise completion blueprint | PRESENT_UNQUALIFIED / EXTERNAL_DEPENDENCY | Adapter readiness must remain NOT_CONFIGURED / CONFIGURED_UNVERIFIED / CONNECTED / ACCEPTANCE_PASSED. Credentials alone do not prove a live channel. |
| CAP-GIS-008 | GIS, dispatch map, geofences and PostGIS | `backend/scripts/gis-spatial-concurrency-postgis-gate.js`, GIS acceptance workflows, mobile MapLibre dependency | PRESENT_UNQUALIFIED | PostGIS/CI evidence exists; live routing provider, real GPS and background location remain distinct qualifications. |
| CAP-TWIN-009 | Digital Twin snapshots, freshness and simulation | `docs/architecture/DIGITAL_TWIN_CORE_AR.md`, `docs/architecture/DIGITAL_TWIN_IMPLEMENTATION_STATUS_AR.md`, digital-twin workflows | PRESENT_UNQUALIFIED | Observed, inferred, forecast and simulated states must stay distinguishable; live IoT/SCADA/BMS feeds require external acceptance. |
| CAP-WORKFLOW-010 | Workflow automation, approvals and decision simulation | `backend/src`, workflow/decision simulation contracts and tests | PRESENT_UNQUALIFIED | Mutation requires tenant authorization, idempotency, approvals and audit trail; scenario-only output is not production actuation. |
| CAP-OFFLINE-011 | Offline queue, retry, sync and conflict handling | `mobile/scripts/sync-scope-isolation.test.mjs`, `backend/test/item119_offline_resend_idempotency.test.js` | PRESENT_UNQUALIFIED | Source and server replay tests pass; physical device interruption/recovery is still required for items 118/119. |
| CAP-EVIDENCE-012 | Evidence upload, integrity and audit chain | `backend/docs/verification`, mobile evidence chunk tests, release evidence workflows | PRESENT_UNQUALIFIED | Device capture, server acceptance, content hash, retention and tenant ownership must be checked end-to-end. |
| CAP-SUPPLY-013 | Warehouses, procurement, stock ledger, reservations and marketplace | `backend/src/enterprise-supply-chain.js`, PostgreSQL/SQLite migrations 090–092, `backend/web/supply-chain.*` | PRESENT_UNQUALIFIED; main implementation stronger than PR #1008 on inspected predicates | Main has all 43 paths changed by PR #1008. Migrations 090/092 and web supply-chain JS are byte-identical to that branch; main service and 091 migration differ with stronger tenant-scoped updates/trigger handling. Finish semantic review of all diffs. |
| CAP-FINANCE-014 | Financial portfolio and operational reporting | `backend/src`, PR #975 merged evidence | PRESENT_UNQUALIFIED | Operational reporting is not statutory accounting; completeness, currency, cost source and audit policy need validation. |
| CAP-NOTIFY-015 | Notifications, email/SMS/WhatsApp/SIP and delivery receipts | contact-center adapters and notification provider readiness contracts | EXTERNAL_DEPENDENCY / PRESENT_UNQUALIFIED | Provider credentials, sender validation, callbacks, delivery receipts and failure paths must be tested separately. |
| CAP-SECURITY-016 | Security, audit, vulnerability and supply-chain integrity | `.github/workflows/codeql.yml`, container scan, SBOM and security gates | PRESENT_UNQUALIFIED | Main CodeQL and security gates passed at the source SHA; live production configuration and unresolved device tests remain separate. |
| CAP-DR-017 | Backup, restore, PITR and disaster recovery | `backend/scripts/backup-postgres-encrypted.js`, DR workflow and restore tests | PRESENT_UNQUALIFIED | Current-main DR workflow passed; target storage, KMS and production restore remain independently scoped. |
| CAP-OBS-018 | Observability, metrics, logs and audit | `observability/`, `backend/scripts/observability-textfile-exporter.js`, observability workflow | PRESENT_UNQUALIFIED | Runtime dashboards and external telemetry destinations require live endpoint verification. |
| CAP-INTEGRATION-019 | External identity, maps, payments, storage, KMS and communications | `backend/INTEGRATION_DEPENDENCIES.md`, `docs/release/INTEGRATION_CONTRACT.md` | EXTERNAL_DEPENDENCY | Source adapters are not proof of live account linkage or successful provider transactions. |
| CAP-MANUS-020 | Manus workspace/agent integration | No verified repository-side source or deployment binding established in this snapshot | INCOMPLETE / EXTERNAL_DEPENDENCY | Must be evidenced by exact connected project/task, credentials scope and a successful authorized round trip; do not infer from a branch name. |

## Preserved branch-only architecture source

- PR #979 (`feat/three-enterprise-control-systems-blueprint-20261212`) contained the unique branch-only file `docs/architecture/THREE_ENTERPRISE_CONTROL_SYSTEMS.md`. Its Contact Center, Digital Twin and GIS acceptance contracts are preserved in this audit PR with historical and current source provenance; it is not treated as proof of implementation.

## Platform surface inventory

- Web source is under `backend/web/`; it is not a separate root `web/` directory.
- API/backend source is under `backend/src/`; OpenAPI inventory is `backend/docs/openapi.json`.
- Android/iOS source is the Expo project under `mobile/`; package version is `0.1.17`, React Native `0.88.1`, Expo `^58.0.26`.
- The mobile app declares native camera and foreground-location permissions, SecureStore, SQLite/SQLCipher and MapLibre. Declarations are not physical-device permission acceptance.
- The main tree has 1,852 paths; 988 paths under `backend/`, 83 under `mobile/`, 15 under `docs/architecture/`, and 13 under `docs/release/`. No `docs/testing/` files existed at this baseline.

## Explicit non-claims

This inventory is not a claim that every capability is available on all three platforms, that every external provider is connected, or that a production release is certified. Each row remains subject to the matrix and acceptance register.
