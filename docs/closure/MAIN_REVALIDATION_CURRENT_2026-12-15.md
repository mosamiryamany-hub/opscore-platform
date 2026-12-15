# Current-main Revalidation and Closure Ledger Rebind — 2026-12-15

Repository: `mosamiryamany-hub/opscore-platform`  
Audited source branch: `main`  
Audited source SHA: `5b61bb29f8c55e7855110f4122c4d7388f756ab5`  
Purpose: metadata-only ledger pointer repair plus evidence reconciliation. This report does not change any of the 242 item status values.

## 1. Canonical ledger state

The authoritative JSON at the audited source SHA contains 242 rows:

| Status | Count |
|---|---:|
| CLOSED | 234 |
| PARTIAL | 0 |
| OPEN | 0 |
| BLOCKED | 8 |

The eight BLOCKED items are 118, 119, 125, 126, 127, 128, 129 and 130. They still require physical-device acceptance and/or owner-controlled commercial signing. This update does not waive those dependencies.

The old embedded main pointer was `048d5ffef6b5785bf83b94fac32dacaf3a16e088`. The pointer is rebound to the exact audited source SHA above. No item row, status, evidence string or count was modified.

## 2. Exact-main PostgreSQL 18 acceptance

**OpsCore CI run:** [49499480112](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49499480112)  
**PostgreSQL 18 acceptance job:** `152385988242`  
**Head SHA:** `5b61bb29f8c55e7855110f4122c4d7388f756ab5`  
**Job conclusion:** SUCCESS

The following item-specific evidence ran on that exact main SHA:

| Item | Step / test | Result | Scope |
|---:|---|---|---|
| 42 | Step 19 — `team1_item42_ownership_contract_realpg.test.js` | PASS | PostgreSQL 18 role ownership, pinned SECURITY DEFINER, HMAC key default-deny RLS |
| 46 | Step 14 — inject live migration failure and verify DDL plus ledger rollback | PASS | Disposable PostgreSQL 18 |
| 47 | Step 33 — `test/postgres-large-data-deadlock.test.js` | PASS | Opposite-order and bulk-range deadlock detection; atomic rollback |
| 48 | Step 25 — `test/postgres-restore-owner-acl.test.js` | PASS | Ownership, ACL, GRANT/REVOKE, RLS and tenant visibility after restore |
| 54 | Step 19 — `team1_item54_empty_database_dump_realpg.test.js` | PASS | Real zero-table PostgreSQL 18 custom archive/list/restore |

### Item 48 retained artifact

Artifact [16858789006 — postgres-restore-owner-acl-49499480112](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49499480112/artifacts/16858789006) was downloaded and inspected. Its result JSON reported:

- `skipped: false`, overall `status: PASS`.
- Six of six checks passed.
- The pre-dump and post-restore catalogue matched for schema owner, relation owners/ACLs, function owner/ACLs, RLS and policy.
- No PUBLIC grants were introduced.
- The reader role retained only its intended read access and saw only tenant A.
- The artifact explicitly records `productionCertification: false`.

This closes the in-repository PostgreSQL 18 restore ownership/ACL proof. It is not a Production recovery certification.

## 3. Revalidation of the five previously held Team-1 evidence rows

The earlier nested ledger warning named items 53, 54, 65, 72 and 73 as awaiting current-main revalidation. The following source checks reconcile that stale warning without claiming that an old workflow run was executed on the 2026-12-15 SHA.

| Item | Successful run | Current-main source comparison | Reconciliation |
|---:|---|---|---|
| 53 | [48989812886](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48989812886), job 150681523004 | Backup archive workflow blob is unchanged; executable non-comment lines of `tests/backup-archive-acceptance.sh` are identical. The only script difference is a new explanatory comment. | SOURCE_EQUIVALENT |
| 54 | [48989812886](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48989812886), job 150681523004, plus exact-main run 49499480112 step 19 | Same unchanged executable archive acceptance path; exact-main PostgreSQL 18 zero-table archive test also passed. | SOURCE_EQUIVALENT + EXACT_MAIN_TEST_PASS |
| 65 | [48989812875](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48989812875), job 150681522968, steps 5–6 | Current `tests/team1-concurrent-pg-dump-acceptance.sh` differs only by an explanatory comment; all non-comment executable lines are identical. The WAL/PITR workflow blob is unchanged. | SOURCE_EQUIVALENT |
| 72 | [48989812875](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48989812875), job 150681522968, step 4 | Both `tests/self-hosted-wal-pitr-acceptance.sh` and `.github/workflows/self-hosted-wal-pitr-acceptance.yml` are byte-identical to current main. | SOURCE_IDENTICAL |
| 73 | [48989812875](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48989812875), job 150681522968, step 7 | Same byte-identical test and workflow files; timestamp-targeted recovery evidence passed. | SOURCE_IDENTICAL |

Supporting blob identities:

- Item 53/54 workflow `.github/workflows/backup-archive-acceptance.yml`: `3923aa65f902f7e39c655ff0d701411d6a8fb02c` on both the earlier successful main and current main.
- Item 53/54 script blob: prior `d78e64ed3524695a4fc7261040a34705ac4bbb0f`; current `19d5a15eac1b4c53696cae9cdef97b94bd3fc641`; the non-comment executable lines compare identical.
- Item 65 script blob: prior `ba121a2c1a36c170ccd4e0cf3d21a335b5ebb982`; current `1ea872ce0d671da3e0ef589195cc589bab029f73`; the non-comment executable lines compare identical.
- Item 65/72/73 WAL/PITR workflow blob: `b87366594fdfa009c05ac6c4974cca37dd497bc3` on both refs.
- Item 72/73 test script blob: `390f4c4edd2710ebb4830b2340500711e4908b46` on both refs.

The run logs contained `ITEM53_PASS` and `ITEM54_PASS`. The concurrent pg_dump evidence reported 100,000 source rows restored, 300 concurrent rows excluded from the acquired snapshot, and zero orphan work-order/audit rows. WAL/PITR evidence recorded a 16 MiB archived WAL segment, successful timestamp recovery, 413 ms simulated RPO and 1,414 ms lab restore RTO. These are isolated self-hosted CI measurements; the original run explicitly reports `productionRpoRto: NOT_CERTIFIED`.

**Qualification:** SOURCE_EQUIVALENT means that the successful run exercised the same executable acceptance logic and unchanged workflow that are present on current main. It is not a new workflow run on the exact 2026-12-15 SHA. Exact-main execution is separately stated only for items 42, 46, 47, 48 and 54.

## 4. Current-main workflow context

On audited main SHA `5b61bb29f8c55e7855110f4122c4d7388f756ab5`:

- OpsCore CI run 49499480112: SUCCESS.
- Closure Security and Observability run 49499480045: SUCCESS.
- CodeQL run 49499480050: SUCCESS.
- The Vercel verification workflow succeeded, but its Production deploy job was SKIPPED.
- Neon Preview migration/HTTP acceptance and Production Neon PITR probes were SKIPPED.

A SKIPPED gate is not a PASS. No Production release or Neon mutation is claimed.

## 5. Remaining release and project blockers

The ledger's eight BLOCKED rows remain:

- **118, 119:** real-device two-tenant offline sync and physical network interruption during send.
- **125:** TalkBack/VoiceOver and real keyboard accessibility acceptance.
- **126, 127:** owner-signed Android commercial artifact and real-device install/upgrade.
- **128:** Apple distribution signing and physical iPhone install.
- **129:** runtime permission grant/deny/revoke on devices.
- **130:** low-end device and weak-network measured performance.

Additional release constraints remain outside those eight ledger rows: Production Vercel is still on CLI deployment SHA `c8ac94786b8b4d94bb814f976a42c14ba0d0146b`, 13 commits behind the audited main; the Neon production database observed on Neon main has migration 087 while Preview has migration 093; the runtime database binding remains unproven because its identity values are secret/encrypted; buyer-host, external-provider and independent legal/security acceptance are not established. No Production deployment, Vercel setting/secret change, Neon migration, buyer operation, signing action, branch deletion or ledger status change occurred in this revalidation.

## 6. Disposition

- Ledger pointer rebind: **PREPARED** on branch `closure/main-evidence-rebind-20261215`, based on audited source SHA `5b61bb29f8c55e7855110f4122c4d7388f756ab5`.
- Item statuses changed: **0**.
- Promoted items: **0**.
- Canonical row counts remain **234 CLOSED / 0 PARTIAL / 0 OPEN / 8 BLOCKED**.
- Project / final release: **NOT CLOSED / NOT CERTIFIED** while device, signing, Production, buyer and external acceptance constraints remain.

The audited SHA in this report is the code/evidence baseline for the metadata-only pointer rebind. The documentation PR that carries the rebind does not claim a new product release SHA.
