# PARTIAL-25 closure evidence package — 2026-12-12

**Main SHA under proof:** `27796f61d9563c629b1590499be94eb2568a4b46`
**Auditor host:** Node v24.15.0; Docker not available on auditor host (CI Docker used instead)

## CI on exact main SHA (measured)

| Workflow / check | Run ID | Job | Conclusion |
|---|---|---|---|
| Backup archive acceptance | 48989812886 | PostgreSQL 18 archive acceptance 150681523004 | success |
| Self-hosted PostgreSQL 18 WAL PITR acceptance | 48989812875 | wal-pitr-acceptance 150681522968 | success |
| OpsCore CI · self-hosted-compose-fresh-db-acceptance | 48989812908 | 150681523666 | success |
| OpsCore CI · verify | 48989812908 | verify | success |

Links:
- https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48989812886
- https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48989812875
- https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48989812908

## Items closed with evidence on this SHA

### 53 — pg_dump success without valid file → CLOSED
- Script: `tests/backup-archive-acceptance.sh` (explicit Item 53)
- CI step "Run real PostgreSQL 18 archive acceptance" success on run 48989812886
- Invalid bytes + exit 0 path rejected by `pg_restore`; no artifact published

### 54 — Empty DB valid archive → CLOSED
- Same script Item 54: empty DB custom dump → `pg_restore --list` + restore → 0 user tables
- CI success on run 48989812886
- Local unit: `item54: empty logical dump...` PASS in section4_remaining_closure

### 55 — Decrypt pre-change archive → CLOSED
- `backend/test/backup_encrypted_compat_negative.test.js`
  - legacy v1 archive decrypts byte-for-byte
  - wrong key fails closed, no plaintext residue
- Local suite captured in `PARTIAL25_UNIT_SUITE_2026-12-12.out`

### 65 — Concurrent writes during backup → CLOSED
- PITR job step "Execute concurrent PostgreSQL pg_dump snapshot acceptance" success (run 48989812875)
- Local unit: `item65: concurrent writers during encrypt...` PASS

### 72 — WAL/PITR or equivalent → CLOSED
- Workflow `self-hosted-wal-pitr-acceptance` success on this SHA
- Steps: real WAL archive + timestamp recovery drill + evidence validation

### 73 — PITR to point in time → CLOSED
- Same run: "Validate WAL and point-in-time recovery evidence" success

### 79 — Disk full/network/cert during backup → CLOSED (engineering / fail-closed)
- Unit contracts: wrong key, truncated archive, permission-denied fail-closed PASS
- Note: this is fail-closed classification evidence, not a full host-disk-full production drill

## Items remaining PARTIAL (external or incomplete operational drill)

| ID | Why still PARTIAL |
|----|-------------------|
| 41 | Production-representative load plans not re-measured on live primary |
| 64 | Host/power interrupt on durable host not executed (SIGKILL decrypt unit only) |
| 68–71 | Off-site B2 / WORM / schedule / alerts need exact-SHA paired run + live channel |
| 78 | RPO/RTO measurement doc still marks NOT EXECUTED for contractual values |
| 80 | App+business ops restore consistency beyond DB/attachments health gate |
| 89 | Live ENOSPC/DNS/DB-down injection matrix |
| 91 | Stress-to-limit measurement |
| 92 | Live pool-poison on PostgreSQL 18 (3 tests skip without DATABASE_URL) |
| 159 | Telegram bot token + live send/receive |
| 163 | Customer DNS/TLS + real device |
| 194 | Independent legal review |
| 198 | Authorized attestation key rotation |
| 221 | Physical Android/iOS matrix |
| 231 | Independent external security review report |
| 233 | Buyer-environment install/upgrade/restore |
| 234 | Core business E2E on live deployment |

Zero Illusion: no buyer/legal/device item was marked CLOSED.
