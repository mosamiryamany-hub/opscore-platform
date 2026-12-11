# Backup/restore fault-injection acceptance revalidation — 2026-12-11

This document intentionally triggers `.github/workflows/disaster-recovery-operational-acceptance.yml` on the current OpsCore source tree.

## Required evidence

The workflow must execute `tests/disaster-recovery-operational-acceptance.sh` and its recovery contract suites on the pull-request merge ref, recording:

- exact tested source SHA and workflow run/job IDs;
- real Docker daemon and systemd prerequisites;
- paired PostgreSQL 18 dump plus attachment bundle creation and authenticated restore;
- each injected restore interruption boundary and successful recovery of the prior database and attachment generation;
- no partial writes, no stale restore journal, and no staging/backup database residue;
- wrong-key/tamper rejection and cleanup results.

This run must not enter the optional B2 workflow-dispatch branch and must not write to production databases or remote backup media. Do not change the ledger status in this trigger commit.