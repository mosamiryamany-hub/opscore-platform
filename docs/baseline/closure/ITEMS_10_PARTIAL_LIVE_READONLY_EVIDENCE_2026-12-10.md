# Live read-only evidence review — remaining PARTIAL items

**Date:** 2026-12-10  
**Repository main at review:** `5a74138c7637252bf7611a05dda978a5954d3a8b`  
**Neon project inspected:** `opscore-production` (`summer-leaf-18448271`), default branch `br-proud-salad-bcshhdap`, PostgreSQL 18.7.  
**Important database boundary:** this project exposes three databases: `neondb`, `opscore_acceptance`, and `opscore_http_acceptance`. The application schema inspected below is in the database explicitly named `opscore_acceptance`; this review does not relabel it as production customer data. All SQL below was read-only SELECT / catalog inspection. No writes, migrations, role changes, or production mutations were performed.

## Database observations

On `opscore_acceptance`:
- 79 migrations recorded; latest applied timestamp `2026-12-04T06:46:14.618Z`; latest spatial migration found: `074_tenant_scoped_postgis_spatial_features.sql`.
- PostgreSQL 18.7; PostGIS 3.6.4; pgvector 0.8.6; pgcrypto 1.4.
- RLS is both enabled and forced on `technician_location_trail`, `geofences`, `sync_events`, `sync_conflicts`, `idempotency_records`, `sessions`, `organizations`, and `work_orders`.
- Each of the first five tables above has two tenant policies. `technician_location_trail` has a permissive runtime policy plus a restrictive tenant guard requiring `organization_id = opscore_current_tenant()`.
- `sessions` has six policies including user + tenant restrictions.
- The inspected application dataset has 194 organizations, but the relevant operational tables returned zero rows for location trails, geofences, sync events, sync conflicts, async idempotency reservations and sessions. `idempotency_records` contained four rows. Only two organizations had membership rows.
- The RLS context functions derive tenant/user/access mode from `opscore_security.verified_rls_context()`; an arbitrary caller-supplied tenant string is not equivalent to a verified signed context. No forged context or production identity was attempted.

## Vercel observations

- Project `opscore-platform` exists but reports `live=false`.
- Its latest deployment is READY but has `target=null` and points to branch `recovery/section2-tests-and-branch-matrix-20261206`, commit `e99614a2f415c23d3df9d81016f410cbe31acf00`.
- Latest production-target deployment in the inspected history points to commit `1e39edc00411b932975e737a6e41ce6205475ca7` (PR #749), not current main.
- A query for production deployments at current main `5a74138c7637252bf7611a05dda978a5954d3a8b` returned zero deployments.
- Production runtime error-log query for the 30-minute window ending `2026-12-10T18:30:23Z` returned no matching error/fatal records. This is not proof of uptime or successful deployment.

## Item-by-item disposition — all remain PARTIAL

| Item | New read-only evidence | Why not CLOSED |
|---|---|---|
| 111 | Forced RLS and tenant guard confirmed for location trail and geofences; zero location/geofence rows in inspected acceptance DB. | No live authenticated two-tenant request proving coordinate non-disclosure, cache headers, analytics/log redaction, and access audit. |
| 116 | Forced RLS on sync events/conflicts; unique event/conflict constraints exist. Both tables had zero rows. | No two-organization live server conflict/replay exercise. |
| 117 | Unique idempotency key constraint exists; four idempotency rows; zero async reservations. | No live duplicate resend/lost-response replay proving same response and no duplicate side effect. |
| 120 | Session table RLS forced with six policies; zero sessions in inspected acceptance DB. | No physical device/offline-queue session-expiry and recovery run. |
| 124 | Tenant isolation is present in database RLS; Vercel deployment evidence does not show a current-main production deployment. | No live two-tenant cache isolation test across authenticated requests and shared cache. |
| 196 | CodeQL on PR #834 completed successfully for JS/TS, Python and Actions; PR #825 CodeQL check failed. | No authoritative clean code-scanning disposition for #825, and no independent DAST/SAST attestation. |
| 231 | Repository red-team tests remain internal evidence. | Independent external security review and signed report absent. |
| 233 | Self-hosted Compose acceptance passed in CI. Vercel project is `live=false`; no production deployment for current main. | No buyer-hosted install, upgrade and restore acceptance signed by a customer/operator. |
| 234 | CI contract/E2E boundaries passed; production Vercel deployment at current main absent. | No full customer/device business-flow acceptance on the deployed release. |
| 241 | In-repo buyer package verifier and tamper tests exist. | No buyer-held key, receipt, signature verification and independent delivery-chain evidence. |

## PR and workflow context

- PR #834 is merged and closes item 189 only; its Grafana proof is isolated CI runtime evidence, not customer production telemetry.
- PR #833 remains open. Its `migrate-isolated-demo` workflow reported success, but `apply-preview-only` and production-bound Neon probes were skipped; this is not an applied migration or production acceptance.
- PR #825 remains open and its CodeQL check is failed. It must not be represented as an approved security disposition.
- PR #835 is the metadata-only main-pointer rebind after #834. It does not change any item status.

## Conclusion

No status among the ten remaining PARTIAL items is promoted by this review. The database inspection confirms meaningful RLS and idempotency structure, but the inspected acceptance data does not contain the events required for live behavioral proof. Vercel currently provides no production deployment for the current main SHA. The outstanding items requiring an external reviewer, buyer device, buyer key, or customer-host operation cannot be truthfully completed by repository-only actions.
