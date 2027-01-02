# Team 3 — Infrastructure, Operations and Delivery Closure

**Audit date:** 2027-01-02  
**Audited base:** `935de9564607edb07559d6491aa67bcf07193eef`  
**Working branch:** `team3/infrastructure-closure-20270102`  
**Safety:** no direct `main` writes, no merge, no deployment, no Production DB or resource mutation.

## Executive result

The audited base already contains a substantial self-hosted Compose runtime, paired encrypted database+attachment backup/restore, PostgreSQL WAL/PITR acceptance, webhook worker/outbox/DLQ, tenant-scoped branding, and an observability stack. Rebuilding these systems in parallel would increase risk and duplicate merged work.

This workstream found and fixed one concrete observability security/documentation defect:

1. The observability Compose stack published eight unauthenticated or weakly protected service ports on all host interfaces by default, while Loki has `auth_enabled: false`.
2. The observability README incorrectly stated that log aggregation was not included even though the Compose stack already contained Loki and Promtail.

The branch now defaults all eight host-published observability ports to `127.0.0.1`, documents private access requirements and the actual Loki/Promtail pipeline, and adds a fail-closed validator for the loopback default. Exact-head CI is required before this fix is called verified.

## Evidence from the audited base

The following GitHub Actions runs are attached to the exact audited base SHA:

| Area | Run / job | Result | Scope |
|---|---|---|---|
| Self-hosted Compose fresh DB | Run `53238048524`, job `164866584657` | PASS | Fresh Docker/Compose install, migrations and runtime checks on disposable CI host |
| Disaster recovery operational acceptance | Run `53238048579`, job `164866585247` | PASS | Paired DB/attachment restore, hash checks, rollback, systemd schedule/watchdog and alert-hook checks |
| Closure Security and Observability Gates | Run `53238048545`, job `164866584562` | PASS | Current-head security/observability closure gate; not a customer telemetry deployment |
| OpsCore CI | Run `53238048524`, verify job `164867244260` | PASS | Main CI verify |
| CodeQL | Run `53238048487` | PASS | Static security analysis |

DR log evidence includes:
- `DR_ACCEPTANCE_PASS clean restore matches database fixture and every attachment SHA-256`.
- `DR_ACCEPTANCE_PASS wrong-key and checksum/authentication failures preserve active pointer and prior generation`.
- Failure of the backup service invoked its matching alert unit and the isolated HTTPS receiver reported `ALERT_DELIVERY_PASS`.
- Watchdog missed-run detection invoked the matching alert unit and isolated HTTPS receiver.
- Final marker: `DISASTER_RECOVERY_OPERATIONAL_ACCEPTANCE=PASS`.

These are disposable CI host results. They are not a customer-host drill or Production certification.

## Item-by-item disposition

| Requested area | Repository implementation / evidence | Disposition and exact residual |
|---|---|---|
| 1. Self-hosted backend + Docker Compose | `backend/docker-compose.self-hosted.yml`, `install.sh`, PostgreSQL 18/PostGIS image, migration service, app, Caddy, named DB/file volumes, health checks and separate worker/maintenance profiles. Exact-base Compose acceptance passed in run `53238048524` job `164866584657`. | **CLOSED-IN-REPO / CI.** Buyer host DNS/TLS, secrets, storage, host hardening and buyer acceptance remain external. |
| 2. Object Storage | Local persistent attachment volume and authenticated paired backup bundle exist. Paired S3 protocol acceptance exists; S3 transport verifies versioning/object-lock metadata, remote readback and hashes. | **PARTIAL.** The designated real provider's paired DB+attachment upload/readback/restore is not proven. Historical live B2 paired probe failed before upload with HTTP 403 `InvalidAccessKeyId` (run `48971596528`). No current remote write was attempted. Requires corrected owner-controlled provider credentials, designated bucket and explicit one-object write authorization. |
| 3. Backup / Restore / RPO / RTO | Exact-base DR workflow passed. Database and every attachment hash matched; wrong-key/tamper paths preserved active generation. Earlier isolated PostgreSQL 18.7 WAL/PITR evidence recorded simulated RPO gap 361 ms and restore duration 1,271 ms (run `48982950461`, artifact `16620002531`). | **CLOSED-IN-REPO / CI; buyer RPO/RTO NOT CERTIFIED.** The 361 ms / 1,271 ms values are disposable test measurements, not service objectives or customer measurements. Customer-host timer execution, off-site WAL custody and recovery-site drill remain external. |
| 4. Observability | Collector, Prometheus, Alertmanager, Grafana, Loki and Promtail are present. Promtail has pre-shipping redaction stages. Distributed tracing and OTLP export exist. Existing observability gate validates collector/SLO/tracing, log redaction, Loki config, dashboards, Prometheus rules and Compose syntax. | **PARTIAL until branch CI.** This branch hardens all host-published ports to loopback by default and updates the stale README. Real customer data ingestion, secure private networking, dashboard live panel data and delivery to a customer-owned alert channel still need buyer-host evidence. |
| 5. Buyer Demo | Seed/reseed and wipe guards exist; demo seeding is synthetic and idempotency-tested. `clean-demo-data.js` refuses Production and is confirmation-gated. | **PARTIAL.** CI fixtures are not a buyer-ready multi-organization demo. A buyer-host demo with the requested actual org/user/work-order dataset and verified wipe/reseed is not evidenced. Do not run destructive reset against any shared or Production target. |
| 6. White Label | Tenant branding is derived from authenticated organization context through `GET /api/v1/me`; validated mapping fails closed; client uses same-origin credentials/no-store. | **PARTIAL.** Live concurrent Tenant A/B acceptance through the deployed CDN/cache, customer DNS/TLS, customer asset origin and real QR/device acceptance remain external. |
| 7. CRM / Contact Center / Webhooks | CRM/contact-center PostgreSQL acceptance and migration 076 exist. Webhook worker, signed tenant context, transactional outbox, bounded exponential retry+jitter, DLQ, replay authorization, idempotency key, SSRF controls and signature/anti-replay contracts exist. | **CLOSED-IN-REPO / contract scope.** Real buyer CRM credentials, live telephony, provider delivery, multi-tenant production load and customer-owned notification channels remain external. No external delivery is claimed from local receiver tests. |
| 8. Installation / operation / upgrade / rollback / recovery docs | Self-hosted runtime Compose runbook, buyer installation qualification guide, paired off-host backup/restore runbook, systemd schedule docs and release verification docs exist. | **PARTIAL.** The docs still require buyer-specific values and evidence: exact release identity, host/DNS/TLS, key custodians, installed timers, remote bucket and restore drill. |
| 9. Operational/commercial closure evidence | Exact-head CI run IDs and job IDs are recorded above; the central closure ledger remains unchanged. | **OPEN for buyer/commercial closure.** CI evidence does not grant a license, certify a buyer host, or prove provider credentials, customer RPO/RTO or delivery. |

## Branch changes

- `observability/docker-compose.observability.yml`: every host-published service port now uses `OPSC_OBSERVABILITY_BIND_ADDRESS`, defaulting to `127.0.0.1`.
- `observability/scripts/validate-log-pipeline.js`: now fails if any of the eight published ports is not loopback-bound by default, if Prometheus environment expansion is disabled, or if the direct runtime scrape target is not configurable; it also checks Loki, Promtail, datasource and redaction contracts.
- `observability/prometheus/prometheus.yml` and the Compose service: enabled Prometheus `--config.expand-env` (required for the existing `${OPSC_PUBLIC_BASE_URL}` / environment-backed target expressions) and made the direct runtime metrics target configurable. The self-hosted app is `app:3000`, not the old hard-coded `backend:8080`; separate Compose projects still need an explicitly shared private network.
- `docs/OFFHOST_S3_BACKUP_RUNBOOK.md` and its `docs/ops/` mirror: removed obsolete claims that the paired bundle was not integrated; documented the current `self-hosted-offhost-backup.js` → `uploadEncryptedBackup` path and retained the real-provider qualification blocker.
- `observability/README.md`: now documents Loki/Promtail, metrics, tracing, alerting, retention, loopback access, Docker socket implications and the boundary between the separate app and observability Compose projects.

## Verification status for this branch

- Base-head evidence above is confirmed from GitHub Actions logs.
- New branch changes are **implemented but not yet verified** until the branch's exact-head observability gate and OpsCore CI complete.
- No test result is inferred from a commit or from Compose source inspection.
- No central ledger item status is changed by this branch.

## External blockers requiring owner/customer inputs

1. Valid owner-controlled B2/S3 credentials and an approved dedicated bucket/prefix; prior paired B2 probe returned `InvalidAccessKeyId`.
2. Explicit authorization for one paired-bundle write to the designated external bucket; the manual workflow is intentionally gated.
3. Customer host and network perimeter for deployment, DNS/TLS, private observability access and live data ingestion.
4. Customer-owned alert receiver and a witnessed real delivery receipt.
5. Named independent backup-key custodian and witnessed recovery exercise.
6. Buyer-approved demo tenant dataset and buyer-host wipe/reseed acceptance.
7. Customer DNS/domain/TLS, concurrent authenticated A/B branding/cache test and physical QR scan.
8. Real CRM/contact-center/telephony provider accounts and live end-to-end acceptance.
9. Customer workload and service objectives for measured RPO/RTO; CI values must not be substituted.

**No Production change was made.**
