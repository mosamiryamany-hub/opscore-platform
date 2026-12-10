# Blockers and owner approvals — SHA `457d714`

Nothing below was inferred from the closure order. Each entry names exactly what is missing.

## 1. Backblaze B2 write probes (two separate approvals)

| Gate | Required input | Required credentials |
|---|---|---|
| Single-object B2 probe | workflow input **`I_AUTHORIZE_ONE_B2_PROBE_WRITE`** | `OPSC_BACKUP_B2_BUCKET_NAME`, `OPSC_BACKUP_B2_S3_ENDPOINT_URL`, `OPSC_BACKUP_B2_REGION`, `OPSC_BACKUP_B2_APPLICATION_KEY_ID`, `OPSC_BACKUP_B2_APPLICATION_KEY` |
| Paired DB+attachment bundle | workflow input **`I_AUTHORIZE_ONE_PAIRED_BUNDLE_WRITE`** | same five settings |

Without both, these stay unproven on this SHA: off-host upload, remote readback of a real backup, bucket versioning, Object Lock (GOVERNANCE/COMPLIANCE) and retention enforcement. The stored `b2-acceptance.json` is bound to an older SHA and is not reused as evidence.

## 2. Neon Preview / PITR

- `NEON_API_KEY`, `NEON_ORG_ID` and the project/branch/database identity values.
- Until provided: items 205 and 206 remain blocked; the local role/migration proof in `NEON_PREVIEW_REPORT.md` is not a Neon run.

## 3. Production / buyer-host evidence (not attempted by design)

- Any Production database, WAF, Vercel or buyer-hardware drill requires the owner's production approval gates (`I_AUTHORIZE_PRODUCTION_DEPLOYMENT`) and was out of scope for this sandbox run.
- Production RPO/RTO remains `NOT_CERTIFIED`.

## 4. Items deliberately left open

- Ledger 68/69 (off-site backup, WORM) — B2 gate above.
- Ledger 80 (business-flow recovery proof: login, tenant isolation, RLS, attachments, link integrity in one drill) — not executed.
- Ledger 84/86/97/99/100 (host reboot, DB container recreation, image upgrade+rollback, external-outage runtime, portability matrix) — not executed; see `SELF_HOSTED_INSTALL_UPGRADE_REPORT.md` §5.
- Ledger 79 — partial: disk-full, wrong key, truncation, permission denial and interrupted upload executed; network outage, certificate expiry and WAL-gap injection not executed.
