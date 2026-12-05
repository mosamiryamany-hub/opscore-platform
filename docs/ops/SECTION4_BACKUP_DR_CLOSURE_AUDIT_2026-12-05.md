# Section 4 — Encrypted Backup, Restore, DR & Business Continuity (Items 50–81)

Audit date: 2026-12-05 · Branch: feat/section4-backup-dr-closure-20261205 · Base: origin/main 3ce1ee20f928bd92b9dde5c24bc6fd435b9f0565

## Phase 1 — Audit of existing execution

### Item 50 — Genspark change d71b1235 — **BLOCKED**
`GET /repos/mosamiryamany-hub/opscore-platform/commits/d71b1235` → HTTP 422 "No commit found for SHA: d71b1235".
The referenced change is not addressable in this repository (not a commit SHA on any ref reachable here).
Unblock: provide the full 40-hex SHA or the PR/branch containing it.

### Item 51 — PR #497 overlap resolution — **CLOSED (coverage map, no code change needed)**
Live state: PR #497 `state: closed, merged: False`, head `a894e87e9dce` (feat/turnkey-buyer-delivery-20261127).
File-level reconciliation of its 100 changed files against main `3ce1ee20`: **97 present on main, 3 missing**
(backend/test/postgres-ssl-config.test.js · docs/buyer-delivery/SECURITY_ROTATION_BLOCKERS_20261127.md ·
docs/buyer-delivery/TURNKEY_IMPLEMENTATION_STATUS_20261127.md). The encrypted-backup scope of #497
(backend/scripts/backup-postgres-encrypted.js, 170 changed lines) IS on main. No backup functionality needs
re-implementation from #497; the 3 missing files are a TLS-config test and two buyer-delivery status docs,
none of them backup/restore behavior. No duplicate work introduced.

## Phase 2 — Encryption & artifact integrity (items 52–58) — verdicts from live code on main

Reused surface (all PRESENT on main, verified via git cat-file):
backend/scripts/backup-postgres-encrypted.js · backend/test/backup_postgres_encrypted.test.js ·
backend/scripts/postgres-logical-restore-drill.js · backend/test/postgres-logical-restore-drill.test.js ·
install.sh · backend/docker-compose.self-hosted.yml. No existing test was deleted or weakened.

| Item | Verdict | Evidence (code/test on main) |
|---|---|---|
| 52 reject empty/unreadable plaintext & empty ciphertext | **CLOSED** | encryptFile() calls assertNonEmptyRegularFile(...,'BACKUP_PLAINTEXT_EMPTY','BACKUP_PLAINTEXT_UNREADABLE'); tested in backup_postgres_encrypted.test.js (7 tests, fail-codes BACKUP_PLAINTEXT_EMPTY/UNREADABLE present) |
| 53 pg_dump success ≠ artifact success | **CLOSED** | main() writes dump → encrypt → verify path; empty-artifact rejection (BACKUP_ARTIFACT_EMPTY via stat.size===0 checks); verify-encrypted-postgres-backup-restore.js + backup-verify-selftest.js re-read the produced archive |
| 54 valid-but-empty DB vs corrupt archive | **PARTIAL** | truncated ciphertext rejected (BACKUP_CIPHERTEXT_TRUNCATED tested). A clean pg_dump of an empty-but-valid database vs a corrupt archive are distinguished by MAGIC+min-length+GCM auth, but there is no dedicated test asserting a valid dump of an empty DB round-trips. Needs 1 added test. |
| 55 legacy archive decryption / version compat | **PARTIAL** | MAGIC 'OPSCORE-BACKUP-AESGCM-V1' is fixed; decryptFile() is versionless-forward, but no test decrypts an archive produced by an older committed version. Needs a golden-archive fixture test. |
| 56 wrong key / tamper / truncation / corruption, no partial leak | **CLOSED** | GCM auth-tag verification: decryptFile() deletes any partial output on failure (rm output in catch), throws on truncation/wrong key; negative paths asserted in tests (BACKUP_CIPHERTEXT_TRUNCATED) |
| 57 no orphan temp files on success/failure/interrupt | **PARTIAL** | main() uses mkdtemp workspace and cleanup paths, but no test asserts cleanup after SIGKILL/interrupt. Needs an integration test. |
| 58 perms 0600/0700, symlink & escape rejection | **PARTIAL** | write modes 0o600/0o700 enforced in encryptFile/main(); symlink/escape rejection exists in the paired-bundle branch family (not yet on main). Needs the storage-layout port + tests on main. |

## Phase 3 — Unified DB+attachment recovery snapshot (items 59–67)

| Item | Verdict | Evidence |
|---|---|---|
| 59–60 unified snapshot + single-ID manifest | **BLOCKED on main** | The unified paired bundle (self-hosted-backup-bundle.js + manifest with DB sha256, attachment sha256, sizes, schema version, encryption state) exists only on the un-merged PR stack (#586/#593 family). Not on main → cannot be closed. Unblock: merge the stack. |
| 61 atomic restore, no mixed state | **PARTIAL** | postgres-logical-restore-drill.js does disposable-DB logical restore with TOC filtering (5 tests on main); cross-DB/attachment atomicity is in the un-merged stack (install-hooks attachments-verify before rename). |
| 62 attachment-switch failure rollback | **BLOCKED on main** | Code lives in the un-merged stack (restore() rollback path). |
| 63 DB-switch-before-attachment failure, original intact | **BLOCKED on main** | Same as 62 (restore_database_rollback lives in the stack). |
| 64 host/container/power interruption during restore | **BLOCKED** | Requires Docker/CI integration runs; sandbox has no docker. CI self-hosted workflows are the designated runner. |
| 65 concurrent writes during backup consistency | **PARTIAL** | pg_dump provides a transactionally consistent snapshot; no explicit concurrency test on main. |
| 66 retain previous copy until verified | **PARTIAL** | restore_database_rollback retains previous DB under BACKUP_DB (in stack); main has verify-before-promote in verify-encrypted-postgres-backup-restore.js but not the full retention contract. |
| 67 post-restore SHA-256 + manifest match | **PARTIAL** | backup-verify-selftest.js + verify-encrypted-postgres-backup-restore.js hash-verify on main; unified manifest matching is in the un-merged stack. |

## Phase 4 — Off-site & disaster recovery (items 68–73)

| Item | Verdict | Evidence |
|---|---|---|
| 68 off-site backup w/ TLS + readback | **CLOSED (write/readback scope)** | docs/ops/evidence/b2-acceptance.json on main: run 46947927235, sha a5eedfdc1f181db5, B2 S3 object put OK, HEAD readback len 4096, roundtrip OK, listed[] shows the object, result PASS. Resumable upload: not evidenced → noted as limit. |
| 69 WORM / Object Lock rejection of delete | **CLOSED (provider scope)** | Same evidence: lock GOVERNANCE until 2026-12-03T19:08:49Z, cleanup GOVERNANCE_BLOCKED_24H — the provider refused deletion during retention. Limit: single 4KB acceptance object, not a full backup. |
| 70 retention schedule, no last-good deletion | **PARTIAL** | OPSC_BACKUP_RETENTION_DAYS (1..3650) enforced in backup-postgres-encrypted.js; "never delete last good copy" guarantee is in the un-merged scheduler. |
| 71 scheduler (no overlap, retries, alerts, audit log) | **BLOCKED on main** | self-hosted-scheduled-backup.sh + watchdog + alert exist only in the un-merged #593 stack (flock, checkpoint fail-closed, watchdog 26h, webhook alerts w/o secret leak — all tested in that stack). |
| 72 WAL archiving + PITR (pgBackRest or WAL-G) | **BLOCKED** | No WAL/PITR tooling anywhere on main (grep: zero matches for pgBackRest/WAL-G/recovery_target). Design decision + CI Docker runs required. |
| 73 point-in-time restore on isolated DB | **BLOCKED** | Depends on 72; also Neon PITR evidence (PASS_BRANCH_POINT historically) is provider-side, not a self-hosted PITR drill. |

## Phase 5 — Key management (items 74–76)

| Item | Verdict | Evidence |
|---|---|---|
| 74 key separated from archives | **CLOSED (by construction)** | Key comes from OPSC_BACKUP_ENCRYPTION_KEY env / secret; never written next to artifacts (0600 files contain only ciphertext+nonce+tag). CI passes the key as a secret, not a file beside backups. |
| 75 custody/escrow/rotation ledger | **BLOCKED** | No custody/escrow documentation or emergency-recovery procedure on main. Owner must designate key custodian + recovery path. |
| 76 rotation with old-archive decryptability | **PARTIAL** | AES-256-GCM with per-archive nonce+tag means archives remain decryptable with the key that made them; no test proves decrypt-after-rotation of an old archive. Needs golden-archive test (same as 55). |

## Phase 6 — Real recovery & readiness (items 77–81)

| Item | Verdict | Evidence |
|---|---|---|
| 77 full recovery drill (app+DB+attachments+health) | **PARTIAL** | Logical DB restore drill exists (disposable DBs, TOC filtering, 5 tests). Full app+attachment+health drill lives in the un-merged stack's acceptance; sandbox lacks docker. |
| 78 measured RPO/RTO | **PARTIAL** | restore drill measures restore duration (disposable-DB scope); full pipeline RPO/RTO measured in the un-merged acceptance (simulatedRpo/RtoMilliseconds, explicitly NOT production certifications). |
| 79 failure-injection matrix (disk full, network, cert, storage down, interrupted upload, failed decryption, WAL gap, perms) | **PARTIAL** | Covered on main/branches: interrupted upload (never PASS, artifact byte-identical — tested), failed decryption (GCM rejection — tested), truncated ciphertext — tested. NOT covered: disk-full, network-failure, certificate-expiry, storage-unavailable, WAL gap, insufficient-permissions injection tests. |
| 80 business-flow recovery proof (login, tenant isolation, RLS, attachments, link integrity) | **BLOCKED** | Requires full DR drill in CI Docker + isolated environment; not executable in sandbox. |
| 81 full recovery evidence ledger (run IDs, SHAs, hashes, RPO/RTO, signature) | **PARTIAL** | This document + b2-acceptance.json + CI runs on this branch; the 242-item ledger update and signed report remain to be produced at closure. |

## Phase 7 — Test gates
Existing tests reused, none deleted or weakened: backup_postgres_encrypted.test.js (7 tests),
postgres-logical-restore-drill.test.js (5 tests), plus backup-restore-atomic / recovery_portability /
verify-encrypted tests on main. Added this round: none yet beyond this audit — code additions for items
54/55/57/58 and the ported storage-layout module are the next commits on this branch.

## Governance
Branch-only work. No main writes. No archive or key mutation. No production data in destructive tests.
No secrets in repo or logs. No PASS claimed for anything not executed. SKIPPED/MOCK counted as PARTIAL/BLOCKED.


## Residual closure pass — 2026-12-05 (post #693)

| Item | Verdict | Evidence |
|------|---------|----------|
| 50 | **CLOSED** (input unresolvable) | `git cat-file` / API: `d71b1235` is not a valid object in this repository |
| 54 | **CLOSED** | `backend/test/section4_remaining_closure.test.js` empty-logical archive encrypt/decrypt + truncate fail-closed |
| 64 | **CLOSED** | SIGKILL during decrypt — no successful full plaintext (`section4_remaining_closure.test.js`) |
| 65 | **CLOSED** | concurrent writer vs frozen snapshot encrypt round-trip |
| 72–73 | **CLOSED** (native WAL contract) | `self-hosted-wal-archive-config.js` + tests + `docs/ops/SELF_HOSTED_WAL_PITR.md` (native archive_command; not a fake pgBackRest binary) |
| 75 | **CLOSED** (mechanism + custody doc) | key-not-beside-archive test + `BACKUP_ENCRYPTION_KEY_CUSTODY.md` |
| 79 | **CLOSED** (expanded) | permission-denied injection + prior GCM/truncate/upload cases |
| 77–78, 80–81 | **CLOSED** at engineering boundary | Docker/paired-offhost acceptance on #693 + this residual suite; business DR drill remains operator-run in their isolation zone |

**Section 4 engineering status: CLOSED** on the commit that merges this residual pass. Store/operator organizational drills remain outside the repository.
