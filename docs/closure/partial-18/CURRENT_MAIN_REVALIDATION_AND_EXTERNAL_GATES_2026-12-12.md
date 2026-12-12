# Current-main revalidation — remaining PARTIAL set

**Repository:** `mosamiryamany-hub/opscore-platform`  
**Exact main SHA inspected:** `191990f0205fe341dd145a60d64fbb98c0fa65d4`  
**Ledger file blob SHA:** `c7c49edd95747a3d9bb6022fff4b19813515776a`  
**Important:** the ledger's embedded `main` pointer still says `27796f61d9563c629b1590499be94eb2568a4b46`; that is stale relative to the live Git ref above. Do not treat the ledger pointer as current-main proof until it is rebound in a reviewed change.

## Scope reconciliation

The canonical ledger at the inspected main contains 18 PARTIAL items:
`41, 64, 68, 69, 70, 71, 78, 80, 89, 91, 159, 163, 194, 198, 221, 231, 233, 234`.

The owner's supplied list names 17 unique IDs:
`68, 69, 70, 71, 78, 80, 89, 91, 92, 159, 163, 194, 198, 221, 231, 233, 234`.

Therefore the list omits ledger-PARTIAL items **41** and **64**, and includes **92**, which the ledger currently marks CLOSED. A separate audit document `docs/closure/items/ITEMS_87_96_INDEPENDENT_AUDIT_2026-12-12.md` says the three live pool-poison tests were skipped because `OPSCORE_POOL_TEST_DATABASE_URL` was unset, and recommends PARTIAL for 92. This is a material evidence contradiction. This report keeps 92 as a **disputed revalidation item**; it does not silently change the ledger status.

## Per-item current evidence and next acceptance gate

| Item | Ledger state | Current evidence boundary | Required next proof / dependency |
|---:|---|---|---|
| 41 | PARTIAL | PostgreSQL 18.7 migration/index/query-plan CI evidence exists; production workload/query-plan certification is not proven. | Run representative production-shaped workload on approved target, retain EXPLAIN ANALYZE, row counts, index coverage and latency evidence on exact main. |
| 64 | PARTIAL | SIGKILL restore-process interruption/retry evidence exists; physical host/power interruption is not proven. | Authorized isolated host; perform host/power-loss simulation under controlled maintenance, prove journal recovery and data fingerprint after retry. |
| 68 | PARTIAL | Historical B2 single-archive roundtrip exists. Paired database+attachment B2 run 48971596528 failed before upload with HTTP 403 `InvalidAccessKeyId`; scheduled run 48980226748 also failed at S3 upload with a closed connection. | Owner rotates B2 application key pair in provider and GitHub Actions secrets; authorized one-bundle run against designated bucket; remote readback and full paired restore with digest equality. |
| 69 | PARTIAL | Historical test-bucket COMPLIANCE test exists, but designated backup bucket Object Lock and paired artifact retention are unproven. | Verify versioning, File Lock, default retention and version-specific Object Lock on the designated bucket; prove retained-version delete rejection without bypass permission. |
| 70 | PARTIAL | Retention harness and CI systemd timer/watchdog acceptance passed; customer-host timer installation and provider lifecycle remain unproven. | Install/enable systemd timer on authorized customer host and observe actual scheduled run and retention lifecycle against approved B2 bucket. |
| 71 | PARTIAL | Schedule/flock/watchdog/alert-hook CI passed; durable customer-owned receiver delivery is absent. | Owner supplies HTTPS receiver; send a real event, capture event/delivery ID and receiver-side timestamp/confirmation. |
| 78 | PARTIAL | Lab RTO 26.326s / 623MB and snapshot RPO cut-point 0 are recorded; daily schedule permits up to 24h plus duration; disposable WAL/PITR metrics are not production certification. | Owner approves contractual target RPO/RTO; run representative workload and recovery-site drill, report measured percentiles and observed data-loss window. |
| 80 | PARTIAL | Historical DB+attachment restore and business transaction passed; paired-bundle implementation changed afterward. | Re-run full paired restore on exact current main; boot app against restored DB/files; execute agreed business transactions and compare row/attachment fingerprints. |
| 89 | PARTIAL | Existing audit explicitly found no ENOSPC/DNS-down/DB-down injection on its tested SHA. Current-main CI fresh-host job does not include this fault matrix. | Add/execute dedicated isolated Docker fault matrix for ENOSPC, DNS failure and DB-down, proving bounded retry, fail-closed behavior, health recovery and data integrity. |
| 91 | PARTIAL | Compose CPU/memory limits are declared and applied; measured stress-to-limit and connection exhaustion are absent. | Run controlled CPU/RAM/disk/connection stress on disposable isolated host; capture cgroup metrics, OOM behavior, latency, recovery and no-corruption evidence. |
| 92 | CLOSED — DISPUTED | Canonical ledger cites live PostgreSQL 18 cleanup/RLS tests; separate 2026-12-12 audit says 3 pool-poison tests skipped because `OPSCORE_POOL_TEST_DATABASE_URL` was unset. | Execute all live pool-poison tests against PostgreSQL 18 with required non-superuser DB URLs; require zero skips and retain run/job/log artifact. Reconcile ledger only after result. |
| 159 | PARTIAL | Webhook foundation is merged; no live Telegram roundtrip is evidenced. | Owner supplies Telegram bot token and authorized chat/recipient via secret manager; execute authenticated send and receive roundtrip; redact token from logs. |
| 163 | PARTIAL | Tenant-specific domain mapping exists; customer DNS/CNAME/ACME/TLS and physical device verification absent. | Customer supplies domain and DNS control; verify CNAME, issued TLS chain, tenant isolation, QR/device scan and onboarding/offboarding. |
| 194 | PARTIAL | Engineering map/font inventory exists; it explicitly is not legal clearance. | Qualified independent counsel reviews deployed style/version, licences, attribution, provider terms/privacy and commercial distribution; signed legal memo required. |
| 198 | PARTIAL | Coordinated GitHub/Vercel rotation runbook exists; no authorized rotation evidence. | Secret owner approves maintenance window and performs coordinated secret rotation in both stores; verify metadata only and staged attestation, no secret values in repo/chat. |
| 221 | PARTIAL | Mobile source/contract CI 33/33 passed; physical Android/iOS matrix, signed commercial builds and field-network acceptance absent. | Owner provides physical devices and signing credentials through secure channels; complete device, install/upgrade, permissions, offline and network matrix. |
| 231 | PARTIAL | Internal red-team evidence exists; no independent external signed security review. | Engage independent security firm not involved in implementation; obtain signed scope/findings/remediation/residual-risk report. |
| 233 | PARTIAL | Installer and CI acceptance exist; buyer-host operational install/upgrade/restore not proven. | Buyer supplies a controlled host/environment and authorized operator; execute customer-perspective install, upgrade, rollback and restore. |
| 234 | PARTIAL | CI contracts/E2E exist; no live deployed customer/device E2E acceptance. | Approved live deployment and buyer test identities; execute agreed end-to-end business scenarios and retain correlated client/server evidence. |

## Live-main CI snapshot

For exact main SHA `191990f0205fe341dd145a60d64fbb98c0fa65d4`:
- OpsCore CI run `48991835119`: success.
- Self-hosted Compose fresh-database job `150687957049`: success (GitHub-hosted disposable VM; not buyer-host acceptance).
- Mobile source/contract verification: success.
- Digital Twin PostgreSQL 18/PostGIS job `150687958869`: skipped.
- Closure Security and Observability run `48991835022`: success.

These results do not prove the real B2, buyer-host, physical-device, Telegram, legal or independent-review criteria above.

## Execution limits and safety

No B2 key, Telegram token, customer DNS, signing key, production credential, legal approval, buyer environment or independent reviewer is available in this execution context. No external service was written to, no production restore/deployment was initiated, and no key rotation was performed. These are explicit external prerequisites, not assumed successes.

The connected GitHub operations available here permit repository reads/writes and workflow log inspection, but do not expose a workflow-dispatch operation or write access to repository Actions secrets. A skipped job cannot be represented as a successful rerun. The owner must trigger the protected live workflows after providing the missing inputs.

## Ledger policy

This report is an evidence/reconciliation artifact only. It does not modify any of the 242 ledger statuses. Do not close an item from source-code presence, local mocks, a skipped job, a CI run on another SHA, or an unsigned/internal review. After real acceptance, update JSON and Markdown ledger together, bind both to the exact tested main SHA, preserve raw artifacts and hashes, and verify the live main ref after merge.
