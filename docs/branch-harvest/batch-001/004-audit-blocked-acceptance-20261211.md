# Branch Harvest Report 004 — audit/blocked-acceptance-20261211

- Branch head / PR #874 head: `152bf84a247ba0946835ba939085f5620dd4a2e0`
- Main comparison SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Merge base: `ef5eec5f529afb4096a5b95baf8b0e23f9560b2c`
- Compare: 4 ahead / 158 behind; 3 changed paths.
- PR #874: closed, **not merged**.
- Whole-branch result: `DUPLICATE`; deletion candidate after dependency sweep.

## Changed files and exact main comparison

| Path | Branch diff | Current main blob |
|---|---:|---|
| `docs/baseline/closure/BLOCKED_ACCEPTANCE_EVIDENCE_2026-12-11.md` | added, 117 lines | identical: `fddeadc2b0edecce5c1ab9208157265d87e1fd41` |
| `docs/ops/BLOCKED_ITEMS_RECOVERY_ACCEPTANCE_2026-12-11.md` | added, 35 lines | identical: `a54f4e3727c2f5f8b2e690cb884f79f6e8295568` |
| `docs/self-hosted/BLOCKED_ITEMS_ACCEPTANCE_CAMPAIGN_2026-12-11.md` | added, 42 lines | identical: `81c507569e39878ca87c66e2515cc2733b8ea163` |

The branch changes documentation only. It does not change application code, APIs, UI, SQL migrations, mobile code, dependencies or production configuration. The three documents are already byte-identical on current main via the later accepted campaign.

## CI evidence

PR-head runs:
- DR acceptance [48776903610](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48776903610), job `149954998773`: success; real Docker/systemd, local paired restore/fault acceptance and recovery contracts. B2 install/upload/readback steps were skipped.
- DR artifact [16518497324](https://api.github.com/repos/mosamiryamany-hub/opscore-platform/actions/artifacts/16518497324), 3,952 bytes, SHA-256 `3c3d0653c20b280296dcf9682a21ee025bcee34e33fb45302424307858f4f9af`, expires 2027-01-10.
- Self-hosted Docker acceptance [48776903818](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48776903818), job `149955000191`: success.
- OpsCore CI, CodeQL and Closure Security/Observability gates: success.
- Vercel deploy run `48776903688`: failure; unrelated to the Docker/DR acceptance conclusions.

The PR body explicitly limits the run to disposable hosted Linux/Docker/systemd acceptance, excludes B2 and production/customer certification, and says candidate mappings are not blanket closure claims.

## Comparison with branch 003

Branch 003 (`audit/blocked-acceptance-20261211-r2`) contains the same three exact documentation blobs and has the later merged PR #876 with fresh revalidation runs. Branch 004 therefore has no distinct source or evidence payload not represented by main and report 003. PR #874 was closed without merge.

## Decision

- Feature classification: `DUPLICATE`.
- Unique feature: none identified.
- Main equivalent: all three documentation blobs match byte-for-byte; existing acceptance workflows/scripts are on main.
- Port/merge required: none.
- Deletion: candidate after checking that no workflow, external automation, deployment or recovery procedure references this branch. Preserve its older CI run/artifact references in this report.
- No deletion, ledger edit, closure-state change or pointer rebind was performed.

## Evidence

- [Branch](https://github.com/mosamiryamany-hub/opscore-platform/tree/audit/blocked-acceptance-20261211)
- [Compare](https://github.com/mosamiryamany-hub/opscore-platform/compare/main...audit/blocked-acceptance-20261211)
- [PR #874](https://github.com/mosamiryamany-hub/opscore-platform/pull/874)
- [DR run](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48776903610)
- [Self-hosted run](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48776903818)
