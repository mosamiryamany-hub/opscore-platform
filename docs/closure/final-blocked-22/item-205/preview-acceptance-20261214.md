# Item 205 — isolated Neon Preview acceptance evidence (2026-12-14)

## Scope and target

- Vercel project: `prj_55IixPihXfnI6YSlkmTC0Vh0sV3J`, Development environment.
- Neon project: `summer-leaf-18448271`.
- Neon acceptance branch: `br-late-tooth-bct8gj8h` (`opscore-preview-acceptance-final-20261214`), child of primary `br-proud-salad-bcshhdap`; branch is non-primary, non-default, unprotected, and ready.
- Database: `opscore_acceptance`, created fresh on the isolated branch. The prior inherited database contents were preserved separately as `opscore_acceptance_seed_backup_20261214`; its 194 user rows were not deleted or modified.
- The Vercel Development migration, runtime, and bootstrap connection variables now point to this exact branch/database and use `sslmode=verify-full` plus `channel_binding=require`.

## Candidate-head acceptance

- Candidate commit: `3f63981829ecfcdd446764ec87368088aac07f8d`.
- GitHub Actions run: [49230765899](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49230765899) — **success**.
- Migration dry-run: PASS.
- Migration apply: PASS.
- Exact migration hash verification for 057, 065, and 070: PASS.
- PostgreSQL HTTP commercial acceptance: **3 passed, 0 failed**.
- Ephemeral HMAC key cleanup: PASS.
- Final gate: `PREVIEW_ACCEPTANCE=PASS`.

The new database began with zero public tables. After the run, read-only SQL confirmed 92 applied migrations, zero users, zero organizations, and zero remaining `ci-acceptance-*` HMAC keys. The HTTP test cleaned up its synthetic fixtures.

## Final-head requirement

The workflow now includes an exact isolated-branch run on PR #1025 and is configured to repeat the migration and HTTP/RLS acceptance gates on pushes to `main`. Item 205 remains **not CLOSED** until the resulting merge commit on `main` completes that final-head run successfully. No production database was targeted or modified.
