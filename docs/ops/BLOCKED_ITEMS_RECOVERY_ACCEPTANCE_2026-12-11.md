# Blocked recovery acceptance runbook — 2026-12-11

Source baseline: `ef5eec5f529afb4096a5b95baf8b0e23f9560b2c` (main before this documentation-only acceptance trigger).

The companion campaign record is `docs/self-hosted/BLOCKED_ITEMS_ACCEPTANCE_CAMPAIGN_2026-12-11.md`.

## Safe PR acceptance boundary

The `disaster-recovery-operational-acceptance` workflow is intentionally split:
- Pull-request execution runs local Docker/systemd recovery acceptance and local contract tests.
- Backblaze B2 upload/readback is a separate workflow-dispatch branch requiring an explicit authorization string and configured credentials.
- The production scheduled backup and primary Neon restore workflows are separate production-environment workflows and are not invoked by this PR.

No production database, live backup destination, remote retention policy, signing key, or customer environment is to be modified by this campaign.

## Evidence-to-item mapping (candidate scope only)

| Items | Evidence sought from isolated acceptance |
|---|---|
| 47–48 | PostgreSQL 18 stress/restore and RLS/ACL preservation, only if the executed job actually exercises these properties |
| 50–58 | Backup input validation, encryption, empty/corrupt archive handling, temp cleanup and file permissions covered by executed tests |
| 59–67 | Paired database/attachment snapshot identity, atomic restore, rollback, interruption and integrity verification covered by executed Docker acceptance |
| 68–76 | Local backup schedule, retention logic, key separation and WAL configuration contracts; external B2/WORM and operator custody remain separate |
| 77–81 | Isolated restore drill, recovery measurements, failure handling, business-flow checks and evidence generation |
| 82–100 | Installer, Compose runtime, persistence, network and operational behavior from the companion self-hosted workflow |

The mapping is not a declaration that every item is tested by the workflow. Each item's exact executed assertion and output must be inspected before any status change.

## External/device items

Items 118–130, 179, 205–206, 222–226, 232, 235 and 242 are not automatically closed by this local DR workflow. They require their own evidence boundary: two real tenants/devices, real alert destination, authorized Neon preview/PITR, actual PostGIS/browser acceptance, buyer environment, measured hardware, and independent review respectively.

## Result recording

Record the run URL, run ID, job ID, exact tested commit SHA, conclusion, relevant log excerpts, artifact names and SHA-256. A skipped job is not a pass. A disposable test database is not production certification. No ledger item is promoted by this runbook alone.
