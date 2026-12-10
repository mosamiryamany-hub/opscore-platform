# Sections 4, 5 and 13 — execution reconciliation (2026-12-10)

**Source head:** `457d714a71c29e1f3e50d48996affae0dd207865`
**Evidence package:** `docs/ops/evidence/DR_CLOSURE_457d714_2026-12-10/` (README, reports, raw artifacts, `SHA256SUMS.txt`)
**Environment class:** `SANDBOX-LOCAL` disposable Docker. Not Preview, not Production, not buyer hardware.
**Ledger handling:** `UNIFIED_CLOSURE_LEDGER_242.json` is authoritative and its own header requires regeneration rather than hand-edited rows. This file records the per-item verdicts and their evidence; the ledger should be regenerated from it by the closure owner.

Verdict vocabulary: **EXECUTED-PASS** = the item's own scenario ran and passed; **PARTIAL** = some named scenarios ran; **NOT-EXECUTED** = no run in this pass; **BLOCKED-EXTERNAL** = needs owner credentials/approval.

## Section 4 — Backup, restore, DR

| # | Verdict | Evidence |
|---|---|---|
| 50 | NOT-EXECUTED | Input `d71b1235` remains unresolvable in this repository; nothing new to review. |
| 51 | NOT-EXECUTED | #497 overlap not re-reviewed in this pass. |
| 52 | EXECUTED-PASS | Empty/truncated archive fail-closed — `section4_remaining_closure.test.js` (136-test backup/DR suite, all pass). |
| 53 | NOT-EXECUTED | `pg_dump` success without a valid file not re-run. |
| 54 | EXECUTED-PASS | Empty logical archive encrypt/decrypt — `section4_remaining_closure.test.js`. |
| 55 | NOT-EXECUTED | Golden pre-change archive decrypt not re-run. |
| 56 | EXECUTED-PASS | Wrong key / checksum / tamper refused, active pointer preserved — DR acceptance. |
| 57 | EXECUTED-PASS | Disk-full `ENOSPC` leaves no valid artifact; scratch-dir tests pass. |
| 58 | EXECUTED-PASS | `0600`/`0700` write-mode contract tests pass. |
| 59 | EXECUTED-PASS | One AES-256-GCM bundle carries DB dump + attachment tree with per-part SHA-256. |
| 60 | EXECUTED-PASS | Manifest binds `databaseSha256`, attachment hashes, sizes, schema version, encryption state. |
| 61 | EXECUTED-PASS | Staged restore: authenticate → stage → rename → switch generation → health gate. |
| 62 | EXECUTED-PASS | Attachment-swap failure rollback resumed at three injected boundaries. |
| 63 | EXECUTED-PASS | DB-swap failure before attachment switch restored the previous DB and generation. |
| 64 | EXECUTED-PASS | Simulated process death during restore → `--recover-restore` → `NO_RESTORE_PENDING`. |
| 65 | EXECUTED-PASS | Concurrent writes: in-flight transaction excluded entirely, committed batch complete. |
| 66 | EXECUTED-PASS | Previous DB (`opscore_before_*`) and attachment generation retained until verified. |
| 67 | EXECUTED-PASS | Post-restore DB and attachment SHA-256 identical to pre-backup values. |
| 68 | BLOCKED-EXTERNAL | B2 off-host write/readback needs `I_AUTHORIZE_ONE_*` tokens + `OPSC_BACKUP_B2_*` secrets. |
| 69 | BLOCKED-EXTERNAL | Object Lock / WORM needs the same B2 gate. |
| 70 | EXECUTED-PASS | Checkpoint retention exercised in the systemd DR acceptance. |
| 71 | EXECUTED-PASS | systemd service/timer, `flock` concurrency, watchdog missed-run alert delivery. |
| 72 | EXECUTED-PASS | Native WAL archiving: 16 MiB segment archived, base backup, `restore_command`. |
| 73 | EXECUTED-PASS | Timestamp-targeted PITR: pre-target marker present, post-target excluded. |
| 74 | EXECUTED-PASS | Key supplied only via environment; archives contain ciphertext+nonce+tag only. |
| 75 | PARTIAL | Custody document exists; owner custodian/escrow designation is an organizational act. |
| 76 | NOT-EXECUTED | Decrypt-old-archive-after-rotation golden test not re-run. |
| 77 | EXECUTED-PASS | Full app + DB + attachments + health recovery drill passed. |
| 78 | EXECUTED-PASS (local) | PITR RPO 452 ms / RTO 1 570 ms; application restore RTO 26 424 ms. Production `NOT_CERTIFIED`. |
| 79 | PARTIAL | Executed: disk-full, wrong key, truncation, permission denial, interrupted upload. Missing: network outage, certificate expiry, WAL gap. |
| 80 | NOT-EXECUTED | Business-flow recovery (login, tenant isolation, RLS, attachments, link integrity) in one drill not run. |
| 81 | EXECUTED-PASS | This package: reports, raw artifacts, SHA-256 sums, SHA-bound. |

## Section 5 — Self-hosted runtime

| # | Verdict | Evidence |
|---|---|---|
| 82 | EXECUTED-PASS | Clean-machine Compose install built from `457d714` source. |
| 83 | EXECUTED-PASS | `install.sh` → migrations → HTTPS health gate, version 0.11.62. |
| 84 | NOT-EXECUTED | Host reboot persistence not exercised. |
| 85 | EXECUTED-PASS | Attachment files + SHA-256 survive named-volume container recreation. |
| 86 | PARTIAL | App container recreation proven; DB container recreation procedure not run. |
| 87 | PARTIAL | Compose binds PostgreSQL to `127.0.0.1` + internal network; not re-measured at runtime. |
| 88 | PARTIAL | Generated CA/server cert, `ssl=on`, HTTPS health gate; chain not independently validated. |
| 89 | PARTIAL | Disk-full on the backup path fail-closed; app-path disk/DNS/DB-down not run. |
| 90 | EXECUTED-PASS | Compose healthchecks and restart policies; health gate passed on the real stack. |
| 91 | PARTIAL | CPU/memory/connection limits declared; no stress measurement. |
| 92 | NOT-EXECUTED | Pooling + RLS + transaction-context runtime test not run in this pass. |
| 93 | PARTIAL | Log driver size/rotation declared; rotation not exercised. |
| 94 | EXECUTED-PASS | Install ran with no Neon or Vercel credentials present. |
| 95 | EXECUTED-PASS | Hosted and self-hosted evidence kept in separate documents (this package + `HOSTED_VS_SELF_HOSTED_EVIDENCE.md`). |
| 96 | EXECUTED-PASS | `install.sh` validation ran on the success path and `tests/self-hosted-installer.test.sh` passed, including the A1 negative control that rejects an `env_file:` regression. |
| 97 | PARTIAL | DB upgrade 079→084 and restore-after-failed-upgrade executed; image upgrade/rollback not run. |
| 98 | PARTIAL | Caddy pinned by digest; application images built from source at `457d714`, no registry digest. |
| 99 | NOT-EXECUTED | Runtime during a non-critical external outage not exercised. |
| 100 | NOT-EXECUTED | Portability matrix across hosts not exercised. |

## Section 13 — Hosted / Neon

| # | Verdict | Evidence |
|---|---|---|
| 205 | BLOCKED-EXTERNAL | Live Neon Preview acceptance needs `NEON_API_KEY`, `NEON_ORG_ID`, project/branch/database identity. |
| 206 | BLOCKED-EXTERNAL | Neon PITR needs the same credentials plus a hosted-plan window. |
| 207–219 | NOT-RE-VERIFIED | In-repo controls unchanged this pass; no live Vercel/GitHub/Neon re-read performed. |

## Defects found and fixed in this pass

1. `backend/scripts/postgres-upgrade-path-acceptance.js` — `ReferenceError: prior is not defined` made the upgrade acceptance report impossible to emit. Fixed.
2. `.github/workflows/apply-preview-migrations.yml` — the #810 discover-or-create step created `neondb_owner` with `NOBYPASSRLS`/`NOCREATEDB`/`NOCREATEROLE` and then failed its own privilege verification on exactly the fresh-branch case it targets. Fixed to `LOGIN NOSUPERUSER BYPASSRLS CREATEDB CREATEROLE`; guard test updated and passing (6/6).
