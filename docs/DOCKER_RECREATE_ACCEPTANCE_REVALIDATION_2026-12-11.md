# Docker recreate persistence acceptance revalidation — 2026-12-11

This document intentionally triggers `.github/workflows/self-hosted-local-acceptance.yml` on the current OpsCore source tree.

## Required evidence

The workflow must execute `tests/self-hosted-local-acceptance.sh` against the pull-request merge ref and record:

- exact tested source SHA and workflow run/job IDs;
- successful clean install and health gate;
- actual `docker compose up -d --force-recreate --no-deps app` execution;
- attachment sentinel surviving the app-container recreation;
- matching attachment content/integrity after recreation;
- paired backup/restore and cleanup outcomes.

A skipped job, historical run, Compose configuration inspection, or a database-container recreation alone is not acceptance for item 224. Do not change the ledger status in this trigger commit.