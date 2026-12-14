# Branch 252 — test/item53-54-postgres18-archive-acceptance-20261212

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `85a10ff70918d15dd116dad34f9ffc96f906616c` · Ahead/behind: **2 / 101** · 2 added files / 116 lines.
- Classification: **UNIQUE_PARTIAL (ARCHIVE ACCEPTANCE HARNESS)**.
- Added `.github/workflows/backup-archive-acceptance.yml` and `tests/backup-archive-acceptance.sh`. The script validates PostgreSQL 18 archive behavior including a populated dump artifact and an empty-database archive path.
- Exact-head general runs: #48976234373 CodeQL SUCCESS; #48976234448 OpsCore CI SUCCESS; #48976234438 Vercel SUCCESS. These do not show a dedicated archive-acceptance workflow execution; no archive-specific run was confirmed.
- Current main does not contain the two added paths in the inspected compare result. The workflow/script remain a potentially useful standalone acceptance harness, but execution and secret/environment dependencies are unverified.
- Action: preserve for targeted workflow execution on an isolated PostgreSQL 18 target; verify empty-db behavior, artifact integrity and cleanup before considering selective port.
- Dependencies: PostgreSQL 18, pg_dump/pg_restore, disposable DB credentials, workflow secrets and artifact retention.
- No changes to main, PR state, deployment, or closure ledger.