# Blocked-item acceptance campaign — 2026-12-11

Baseline: `main` at `ef5eec5f529afb4096a5b95baf8b0e23f9560b2c`.
Purpose: run the repository's existing isolated acceptance harnesses against this exact source without changing application behavior, production data, provider configuration, or ledger states.

## Scope

This campaign targets the BLOCKED rows in the 242-item closure ledger. It does not assert that any item is closed merely because a workflow starts or a source-level test passes.

### Self-hosted runtime acceptance

The pull-request path for `docs/self-hosted/**` invokes `.github/workflows/self-hosted-local-acceptance.yml`. The workflow executes `tests/self-hosted-local-acceptance.sh` on a disposable Docker Compose project. It is intended to produce fresh evidence for:

- 82–100: clean installation, health gate, container and database lifecycle, attachment persistence, runtime network boundaries, configuration and operational limits covered by that script.
- Relevant portions of 47–67 and 77–81: local encrypted backup, paired database/attachment restore, integrity checks and recovery behavior exercised by the script.

Only assertions actually present in the run log may be used to update item evidence. The test's isolated Docker environment is not a buyer-host or production environment.

### Disaster-recovery operational acceptance

The pull-request path for `docs/ops/**` invokes `.github/workflows/disaster-recovery-operational-acceptance.yml`. On pull requests this workflow runs the local Docker/systemd acceptance path and recovery contract suites. It does not enter the explicit B2 upload branch, which requires a separate workflow-dispatch confirmation.

This can support isolated engineering evidence for backup scheduling, paired bundle restore, attachment continuity, rollback and local service recovery. It cannot prove off-site retention, production PITR, key custody by a named operator, or customer RPO/RTO.

## Explicitly out of scope without separate authorization or external evidence

- Any production backup, production restore, Neon primary restore, Neon PITR, or database migration.
- Any write to Backblaze B2 or other external object storage.
- Any use or inspection of secret values.
- Any Android/iOS commercial signing, real-device test, physical accessibility test, or field-network test.
- Any customer/buyer environment acceptance or independent human review.

## Ledger governance

The 69 BLOCKED statuses remain unchanged until each item has a precise, current-main evidence record and its acceptance boundary is met. Test skips, unavailable external credentials, simulated devices, and source-only checks are not PASS results.

## Expected artifacts

- Workflow run IDs and exact source SHA.
- Full job conclusions and logs for the two acceptance workflows.
- Any uploaded test artifacts and their hashes.
- An item-by-item evidence reconciliation after the runs finish.
