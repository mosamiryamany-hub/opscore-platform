# Table / RLS Inventory (repository-derived)

Status: EVIDENCE - item 1 of the remediation backlog, first step only.
Generated: 2027-01-01
Source: SQL files in this repository at `e1a5d621e5c9` (158 files scanned)
Branch: `audit/backend-infrastructure-backlog-20270101`

## What this is and is not

This inventory is parsed from the repository's SQL definitions. It is NOT a live
database introspection. The live database may contain tables, policies or grants that
differ from these files. The live introspection (190 tables, 27 with RLS) must still be
taken from the database itself before any classification is treated as final.

Counting rule: a table counts as protected only when an `ALTER TABLE ... ENABLE ROW LEVEL
SECURITY` statement exists for it in these files.

## Totals

- Tables created in SQL: **192**
- With ENABLE ROW LEVEL SECURITY: **27**
- With FORCE ROW LEVEL SECURITY: **27**
- With at least one CREATE POLICY: **34**
- Without RLS: **165**

## By category

| Category | Tables | Without RLS |
|---|---|---|
| async-durability | 8 | 6 |
| audit-log | 27 | 19 |
| identity | 10 | 8 |
| observability | 2 | 1 |
| operational/config | 139 | 125 |
| tenant-scoped | 6 | 6 |

## Full inventory

| Table | Category | RLS | FORCE | Policy |
|---|---|---|---|---|
| `activity_log` | audit-log | **NO** | NO | NO |
| `agent_memories` | operational/config | **NO** | NO | NO |
| `ai_agent_runs` | operational/config | **NO** | NO | NO |
| `ai_contact_conversations` | operational/config | **NO** | NO | NO |
| `ai_contact_handoffs` | operational/config | **NO** | NO | NO |
| `ai_contact_messages` | operational/config | **NO** | NO | NO |
| `api_keys` | operational/config | **NO** | NO | NO |
| `appointments` | operational/config | **NO** | NO | YES |
| `approval_requests` | operational/config | **NO** | NO | NO |
| `asset_events` | audit-log | **NO** | NO | NO |
| `asset_health_snapshots` | observability | **NO** | NO | NO |
| `asset_warranties` | operational/config | **NO** | NO | NO |
| `assets` | operational/config | **NO** | NO | NO |
| `async_idempotency_reservations` | async-durability | **NO** | NO | NO |
| `attachment_legal_holds` | operational/config | YES | YES | YES |
| `attachments` | operational/config | **NO** | NO | NO |
| `audit_log` | audit-log | **NO** | NO | YES |
| `authorization_decisions` | identity | **NO** | NO | YES |
| `autopilot_proposals` | operational/config | **NO** | NO | NO |
| `billing_provider_registry` | operational/config | **NO** | NO | NO |
| `business_calendar_exceptions` | operational/config | **NO** | NO | NO |
| `business_calendars` | operational/config | **NO** | NO | NO |
| `capacity_plans` | operational/config | **NO** | NO | NO |
| `closure_sheets` | operational/config | **NO** | NO | NO |
| `comments` | operational/config | **NO** | NO | NO |
| `completion_policies` | operational/config | **NO** | NO | NO |
| `completion_policy_versions` | operational/config | **NO** | NO | NO |
| `configuration_change_log` | audit-log | **NO** | NO | NO |
| `contracts` | operational/config | **NO** | NO | NO |
| `control_plane_runs` | operational/config | YES | YES | YES |
| `custom_field_values` | operational/config | **NO** | NO | NO |
| `custom_fields` | operational/config | **NO** | NO | NO |
| `customer_service_lines` | operational/config | **NO** | NO | NO |
| `customer_signoffs` | operational/config | **NO** | NO | NO |
| `customers` | operational/config | **NO** | NO | NO |
| `decision_memory` | operational/config | **NO** | NO | NO |
| `decision_replays` | operational/config | **NO** | NO | NO |
| `deleted_records` | operational/config | **NO** | NO | NO |
| `deployment_release_evidence` | audit-log | YES | YES | YES |
| `dynamic_geofence_events` | audit-log | **NO** | NO | NO |
| `email_login_otp_rate` | audit-log | YES | YES | YES |
| `email_login_otps` | audit-log | YES | YES | YES |
| `entitlements` | operational/config | **NO** | NO | NO |
| `escalation_rules` | operational/config | **NO** | NO | NO |
| `escalations` | operational/config | **NO** | NO | NO |
| `estimate_lines` | operational/config | **NO** | NO | NO |
| `estimates` | operational/config | **NO** | NO | NO |
| `evidence_upload_chunks` | audit-log | YES | YES | YES |
| `evidence_uploads` | audit-log | **NO** | NO | NO |
| `feature_flags` | operational/config | YES | YES | YES |
| `field_signoff_assurance` | operational/config | **NO** | NO | NO |
| `field_signoff_challenges` | operational/config | **NO** | NO | NO |
| `firewall_rate_buckets` | operational/config | **NO** | NO | NO |
| `first_time_right_checks` | operational/config | **NO** | NO | NO |
| `gateway_circuit_events` | audit-log | **NO** | NO | NO |
| `gateway_circuit_states` | operational/config | **NO** | NO | NO |
| `geofence_transition_events` | audit-log | **NO** | NO | NO |
| `geofence_transition_states` | operational/config | **NO** | NO | NO |
| `geofences` | operational/config | **NO** | NO | NO |
| `idempotency_records` | async-durability | **NO** | NO | NO |
| `incident_replays` | operational/config | **NO** | NO | NO |
| `integration_inbox` | operational/config | YES | YES | YES |
| `integration_outbox` | async-durability | **NO** | NO | NO |
| `inventory_ledger` | audit-log | **NO** | NO | NO |
| `inventory_locations` | operational/config | **NO** | NO | NO |
| `inventory_stock` | operational/config | **NO** | NO | NO |
| `invitations` | operational/config | **NO** | NO | NO |
| `invoice_lines` | operational/config | **NO** | NO | NO |
| `invoice_payments` | operational/config | **NO** | NO | NO |
| `invoice_payments__system_actor` | operational/config | **NO** | NO | NO |
| `invoices` | operational/config | **NO** | NO | NO |
| `legacy_inventory_quarantine` | operational/config | **NO** | NO | NO |
| `legacy_location_wms_warehouse_mappings` | operational/config | **NO** | NO | NO |
| `legacy_part_wms_item_mappings` | operational/config | **NO** | NO | NO |
| `line_migration_jobs` | async-durability | **NO** | NO | NO |
| `locations` | operational/config | **NO** | NO | NO |
| `login_approval_requests` | audit-log | YES | YES | YES |
| `login_throttle` | audit-log | YES | YES | YES |
| `maintenance_plans` | operational/config | **NO** | NO | NO |
| `maintenance_runs` | operational/config | **NO** | NO | NO |
| `membership_sector_site_grants` | identity | **NO** | NO | NO |
| `memberships` | identity | **NO** | NO | NO |
| `notifications` | operational/config | **NO** | NO | NO |
| `oidc_identities` | operational/config | **NO** | NO | YES |
| `operation_envelopes` | operational/config | **NO** | NO | NO |
| `operational_configs` | operational/config | **NO** | NO | NO |
| `operational_dependencies` | operational/config | **NO** | NO | NO |
| `operational_event_receipts` | audit-log | **NO** | NO | NO |
| `operational_financial_settings` | operational/config | **NO** | NO | NO |
| `operational_jobs` | async-durability | **NO** | NO | NO |
| `operational_twin_chain_events` | audit-log | YES | YES | YES |
| `operational_twin_snapshots` | observability | YES | YES | YES |
| `opscore_knowledge_chunks` | operational/config | **NO** | NO | NO |
| `opscore_security.context_hmac_keys` | operational/config | YES | YES | NO |
| `org_units` | operational/config | **NO** | NO | NO |
| `organization_governance` | tenant-scoped | **NO** | NO | NO |
| `organization_sector_assignments` | tenant-scoped | **NO** | NO | NO |
| `organization_sector_site_assignments` | tenant-scoped | **NO** | NO | NO |
| `organizations` | tenant-scoped | **NO** | NO | YES |
| `parity_heartbeat_runs` | operational/config | **NO** | NO | NO |
| `parts` | operational/config | **NO** | NO | NO |
| `password_reset_tokens` | identity | **NO** | NO | YES |
| `payment_reconciliation_runs` | operational/config | **NO** | NO | NO |
| `payment_reconciliation_runs__system_actor` | operational/config | **NO** | NO | NO |
| `pdf_signatures` | operational/config | **NO** | NO | NO |
| `portal_access_tokens` | identity | **NO** | NO | NO |
| `privacy_purge_runs` | operational/config | **NO** | NO | NO |
| `procedure_definitions` | operational/config | **NO** | NO | NO |
| `procedure_runs` | operational/config | **NO** | NO | NO |
| `rate_limit_buckets` | operational/config | **NO** | NO | NO |
| `safe_mode_states` | operational/config | YES | YES | YES |
| `safety_acknowledgements` | operational/config | **NO** | NO | NO |
| `safety_checklists` | operational/config | **NO** | NO | NO |
| `saved_views` | operational/config | **NO** | NO | NO |
| `sc_bins` | operational/config | **NO** | NO | NO |
| `sc_customer_case_messages` | operational/config | **NO** | NO | NO |
| `sc_customer_cases` | operational/config | **NO** | NO | NO |
| `sc_customer_order_cancellation_requests` | operational/config | YES | YES | YES |
| `sc_customer_order_events` | audit-log | **NO** | NO | NO |
| `sc_customer_order_lines` | operational/config | **NO** | NO | NO |
| `sc_customer_order_package_lines` | operational/config | **NO** | NO | NO |
| `sc_customer_order_packages` | operational/config | **NO** | NO | NO |
| `sc_customer_order_pick_batches` | operational/config | **NO** | NO | NO |
| `sc_customer_order_picks` | operational/config | **NO** | NO | NO |
| `sc_customer_orders` | operational/config | **NO** | NO | NO |
| `sc_customer_portal_documents` | operational/config | YES | YES | YES |
| `sc_customer_portal_notifications` | operational/config | YES | YES | YES |
| `sc_customer_portal_preferences` | operational/config | YES | YES | YES |
| `sc_cycle_count_lines` | operational/config | **NO** | NO | NO |
| `sc_cycle_counts` | operational/config | **NO** | NO | NO |
| `sc_delivery_agents` | operational/config | **NO** | NO | NO |
| `sc_delivery_assignments` | operational/config | **NO** | NO | NO |
| `sc_delivery_events` | audit-log | **NO** | NO | NO |
| `sc_delivery_vehicles` | operational/config | **NO** | NO | NO |
| `sc_fleet_telemetry_devices` | operational/config | YES | YES | YES |
| `sc_fleet_telemetry_events` | audit-log | YES | YES | YES |
| `sc_goods_receipt_lines` | operational/config | **NO** | NO | NO |
| `sc_goods_receipts` | operational/config | **NO** | NO | NO |
| `sc_inventory_ledger` | audit-log | **NO** | NO | NO |
| `sc_item_lots` | operational/config | **NO** | NO | NO |
| `sc_items` | operational/config | **NO** | NO | NO |
| `sc_purchase_order_lines` | operational/config | **NO** | NO | NO |
| `sc_purchase_orders` | operational/config | **NO** | NO | NO |
| `sc_shipments` | operational/config | **NO** | NO | NO |
| `sc_stock_balances` | operational/config | **NO** | NO | NO |
| `sc_stock_movements` | operational/config | **NO** | NO | NO |
| `sc_stock_reservations` | operational/config | **NO** | NO | NO |
| `sc_stock_transfers` | operational/config | **NO** | NO | NO |
| `sc_supplier_items` | operational/config | **NO** | NO | NO |
| `sc_suppliers` | operational/config | **NO** | NO | NO |
| `sc_warehouses` | operational/config | **NO** | NO | NO |
| `scenario_runs` | operational/config | **NO** | NO | NO |
| `schema_migrations` | operational/config | YES | YES | YES |
| `self_schedule_bookings` | operational/config | **NO** | NO | NO |
| `self_schedule_links` | operational/config | **NO** | NO | NO |
| `service_lines` | operational/config | **NO** | NO | NO |
| `sessions` | identity | YES | YES | YES |
| `signature_chain_events` | audit-log | **NO** | NO | NO |
| `signature_chain_seals` | operational/config | **NO** | NO | NO |
| `sites` | operational/config | **NO** | NO | NO |
| `skill_certifications` | operational/config | **NO** | NO | NO |
| `sla_policies` | operational/config | **NO** | NO | NO |
| `spatial_features` | operational/config | YES | YES | YES |
| `stripe_billing` | operational/config | **NO** | NO | NO |
| `stripe_events` | audit-log | **NO** | NO | NO |
| `sync_blocks` | operational/config | **NO** | NO | NO |
| `sync_conflicts` | operational/config | **NO** | NO | NO |
| `sync_events` | audit-log | **NO** | NO | NO |
| `technician_geofences` | operational/config | **NO** | NO | NO |
| `technician_location_trail` | operational/config | YES | YES | YES |
| `technician_profiles` | identity | **NO** | NO | NO |
| `technician_skills` | operational/config | **NO** | NO | NO |
| `technician_tracking_sessions` | identity | YES | YES | YES |
| `tenant_crypto_profiles` | tenant-scoped | **NO** | NO | NO |
| `tenant_domains` | tenant-scoped | **NO** | NO | NO |
| `time_entries` | operational/config | **NO** | NO | NO |
| `unit_memberships` | identity | **NO** | NO | NO |
| `usage_counters` | operational/config | **NO** | NO | NO |
| `users` | identity | **NO** | NO | YES |
| `webhook_deliveries` | async-durability | YES | YES | YES |
| `webhook_endpoints` | async-durability | YES | YES | YES |
| `work_order_bulk_jobs` | async-durability | **NO** | NO | NO |
| `work_order_financials` | operational/config | **NO** | NO | NO |
| `work_order_part_wms_reservation_refs` | operational/config | **NO** | NO | NO |
| `work_order_parts` | operational/config | **NO** | NO | NO |
| `work_order_sla` | operational/config | **NO** | NO | NO |
| `work_orders` | operational/config | **NO** | NO | YES |
| `worker_guard_events` | audit-log | **NO** | NO | NO |
| `worker_guard_system_events` | audit-log | **NO** | NO | NO |
| `workflow_definitions` | operational/config | **NO** | NO | NO |
| `workflow_transition_log` | audit-log | **NO** | NO | NO |
| `workflow_versions` | operational/config | **NO** | NO | NO |

## Next step for item 1

For every row marked **NO**, decide on the live database: RLS required, FORCE required, or
deliberately exempt with a written reason. Then build Tenant A / Tenant B read, write and
delete tests per protected table. No RLS is added by this document.
