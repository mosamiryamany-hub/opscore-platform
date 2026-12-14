# Branch Harvest Report 002 — acceptance/revalidate-docker-224-225-20261211

- Inspection date: 2026-12-14
- Branch head / PR #893 head SHA: `0b696e7f3becaf083e4a60442992715dc284e285`
- Main comparison SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Merge base: `58f515fa0d364509a286ca5eb00871608ef6fecc`
- Compare summary: 3 commits ahead / 145 behind; 2 changed paths; status `diverged`.
- PR: [#893](https://github.com/mosamiryamany-hub/opscore-platform/pull/893), merged 2026-12-11; merge commit `cf72706b370da4653b24e95abfdb1cc7d86998ea`.
- Whole-branch classification: `DUPLICATE` (trigger documents and tested source tree are already present identically on main).
- Deletion disposition: candidate only; do not delete until the batch-wide dependency/evidence gate is complete.

## 1. Changed files and exact main comparison

| Path | Branch change | Current main result |
|---|---|---|
| `docs/ops/RESTORE_FAULT_ACCEPTANCE_REVALIDATION_2026-12-11.md` | added, 16 lines | Present on main with identical blob SHA `a6850c9358cf17be3de491f038f078acec468c9b`. |
| `docs/self-hosted/DOCKER_RECREATE_ACCEPTANCE_REVALIDATION_2026-12-11.md` | added, 16 lines | Present on main with identical blob SHA `9e1f141b82e2bcc824266f9f62fb19298d9d0033`. |

No application code, SQL migration, backend/API, UI, mobile code, dependency manifest or production configuration is changed by this branch. The actual workflows and acceptance scripts are in main:
- `.github/workflows/disaster-recovery-operational-acceptance.yml`
- `.github/workflows/self-hosted-local-acceptance.yml`
- `tests/disaster-recovery-operational-acceptance.sh`
- `tests/self-hosted-local-acceptance.sh`

The PR's merge commit is an ancestor of current main; main is 144 commits ahead of merge commit `cf72706b370da4653b24e95abfdb1cc7d86998ea`.

## 2. Feature-by-feature results

### A. Item 225 — paired backup/restore fault injection
**Classification: `DUPLICATE` as branch content; acceptance evidence is retained on main.**

The documentation triggers the existing main workflow and requires paired PostgreSQL 18 plus attachment-bundle restore, interruption-boundary recovery, wrong-key/tamper rejection, cleanup and no residual staging state. The PR merge-ref run completed the operational acceptance job successfully:
- Run [48796554881](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48796554881), job `150023118362`.
- Real Docker and systemd prerequisites: success.
- Source-level recovery contracts: success.
- Docker volume, paired restore, rollback and real systemd acceptance: success.
- Optional Backblaze B2 install/upload/readback steps: **skipped** by design.
- Evidence artifact [16526634827](https://api.github.com/repos/mosamiryamany-hub/opscore-platform/actions/artifacts/16526634827), 3,963 bytes, SHA-256 `8eb9736c9afd1c9d698fad082190d05d7efeef93b341d232a2f5110495c934f6`, expires 2027-01-10.

This is local disposable acceptance only. It is not evidence of off-site B2 upload/readback, production database mutation, or customer-host recovery.

### B. Item 224 — Docker app-container recreation and attachment persistence
**Classification: `DUPLICATE` as branch content; acceptance evidence is retained on main.**

The PR merge-ref run completed successfully:
- Run [48796554850](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48796554850), job `150023116206`.
- Docker versions and real local runtime acceptance steps: success.
- The tested main workflow/script explicitly exercises app-container recreation and persistence; source paths are present on current main.

The run had no uploaded artifact in the queried Actions artifact list. Do not infer a separate production/customer-host proof from this CI result.

## 3. CI and PR evidence

The PR head SHA `0b696e7f3becaf083e4a60442992715dc284e285` had successful runs:
- Disaster Recovery Operational Acceptance #212 — success.
- Self-hosted Docker acceptance #484 — success.
- OpsCore CI #4991 — success.
- CodeQL #974 — success.
- Closure Security and Observability Gates #264 — success.
- Vercel deploy #4605 — success.

PR #893 is merged, not open. The two documentation blobs match current main byte-for-byte, and the executable workflow/script files are already on main.

## 4. Security, migrations and runtime

- No SQL migration or schema change.
- No new runtime dependency.
- Workflows have `contents: read` permissions.
- Test scope is disposable CI infrastructure; optional B2 write branch was skipped.
- The evidence does not certify B2 off-site retention, production PITR parity, production recovery or customer-host deployment.

## 5. Decision and deletion gate

- Both feature records: `DUPLICATE` relative to current main.
- Whole branch: `DUPLICATE`; its PR was merged and both trigger documents are present on main with identical blob hashes.
- No feature needs porting from this branch.
- Candidate for deletion after final dependency sweep confirms no open workflow dispatch, deployment, release, rollback or external process still references this branch. Keep the evidence artifact and its digest independently referenced in the report.
- No deletion was executed in this batch step. No ledger file/state/pointer was changed.

## 6. Evidence links

- Branch: https://github.com/mosamiryamany-hub/opscore-platform/tree/acceptance/revalidate-docker-224-225-20261211
- Compare: https://github.com/mosamiryamany-hub/opscore-platform/compare/main...acceptance/revalidate-docker-224-225-20261211
- PR #893: https://github.com/mosamiryamany-hub/opscore-platform/pull/893
- DR run: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48796554881
- Self-hosted run: https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48796554850
- Current main DR workflow: https://github.com/mosamiryamany-hub/opscore-platform/blob/7124c7992e77a95e8ee3d20df51f1be61e7bd766/.github/workflows/disaster-recovery-operational-acceptance.yml
- Current main self-hosted workflow: https://github.com/mosamiryamany-hub/opscore-platform/blob/7124c7992e77a95e8ee3d20df51f1be61e7bd766/.github/workflows/self-hosted-local-acceptance.yml
