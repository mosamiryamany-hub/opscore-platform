# OpsCore Cross-Platform Feature Matrix

**Baseline SHA:** `2947c2fcefd222c966e23ebada4ba2846a713f0f`  
**Legend:** `SRC` source/contract present; `CI` automated evidence observed; `EXT` external provider/account required; `DEV` real device required; `OPEN` parity/acceptance not yet established. A source marker is not a certification.

| Capability | Web | Android | iOS | Backend/data plane | Evidence / open gate |
|---|---|---|---|---|---|
| Identity and login | SRC/CI | SRC/CI | SRC/OPEN | Shared auth and session authority | Mobile source contracts pass; provider-specific OIDC and full cross-platform session lifecycle still need acceptance. |
| Roles, memberships and tenant isolation | SRC | SRC | SRC | RLS + signed tenant context | PostgreSQL/tenant gates pass in CI; production target certification separate. |
| Executive command room | SRC | OPEN | OPEN | Shared domain aggregation | Mobile-native executive parity and field scope require explicit mapping. |
| Field operations and work orders | SRC | SRC | SRC | Shared work-order APIs | Offline device/network proof remains open. |
| Contact Center and case handoff | SRC | OPEN | OPEN | Tenant-scoped services and MCP tools | PR #1016 adds read-only MCP handoff queue; live channel adapters are EXT. |
| AI agents and governed tools | SRC | OPEN | OPEN | MCP/agent permissions and approvals | Tool-level tests exist; platform parity, credentials and failure-path acceptance open. |
| GIS and dispatcher maps | SRC | SRC (MapLibre) | SRC (MapLibre) | PostGIS/spatial APIs | CI spatial tests observed; live routing provider and physical GPS are EXT/DEV. |
| Digital Twin and scenarios | SRC | OPEN | OPEN | Persisted snapshots/events | Freshness and simulated-vs-observed boundaries documented; mobile parity not certified. |
| Supply chain / warehouses / marketplace | SRC | OPEN | OPEN | Migrations 090–092 and tenant-scoped APIs | Main web/backend paths exist; mobile capability parity not proven. |
| Finance / portfolio reporting | SRC | OPEN | OPEN | Tenant-scoped financial data | Operational report is not statutory accounting; mobile parity not proven. |
| Workflow automation / approvals | SRC | OPEN | OPEN | Versioned workflows and server mutations | End-to-end client parity not certified. |
| Notifications and communications | SRC | SRC/OPEN | SRC/OPEN | Provider adapters/outbox | EXT: sender/provider connection and delivery receipts. Device delivery behavior needs DEV. |
| Evidence capture and files | SRC | SRC | SRC | Upload/integrity/audit APIs | Camera/photo runtime prompts and device upload recovery require DEV. |
| Offline queue and conflict resolution | SRC | SRC | SRC | Idempotent sync and replay | Source and server replay tests pass; real device interruption tests remain DEV. |
| Security and audit | SRC | SRC | SRC | Backend is source of truth | CI gates pass; device and production deployment evidence remain open. |
| Backup, restore and DR | N/A | OPEN | OPEN | PostgreSQL/backup services | Main DR acceptance workflow passed; production restore/storage/KMS target evidence separate. |
| Observability | SRC | OPEN | OPEN | Logs/metrics/traces | Runtime destination and client telemetry parity not certified. |
| External identity/maps/payment/storage | SRC | EXT | EXT | Server-side adapters | Each provider requires owner configuration and a successful live/sandbox round trip. |

## Acceptance rule

No row is `CERTIFIED` solely because a file, screen, route, workflow or package exists. A capability is certified only when its tests pass on the exact release SHA and platform, with a durable run ID and artifact. Device-only work is classified in `DEVICE_REQUIRED_REGISTER.md`; provider/account work is classified as `EXTERNAL_DEPENDENCY`.
