# Item 205 — Neon Preview final-commit acceptance

- **Current main before this PR:** `e3caf0e514c12d0fbc8d517254129f66be93e48b`
- **Candidate PR:** [#1025](https://github.com/mosamiryamany-hub/opscore-platform/pull/1025)
- **Candidate branch head tested:** `71053ba87faba902f1cc0b88217abba62c5b7fb2`
- **Current status:** `CLOSED` — exact post-merge acceptance passed on `main`.

## Correct isolated Neon target

The stale `sweet-union-58466913` / old endpoint references were replaced with the currently configured Vercel Development target:

- Vercel project: `prj_55IixPihXfnI6YSlkmTC0Vh0sV3J`.
- Neon project: `summer-leaf-18448271`.
- Acceptance branch: `br-late-tooth-bct8gj8h`, child of primary `br-proud-salad-bcshhdap`; non-primary, non-default, unprotected and ready.
- Database: fresh `opscore_acceptance`, created on that isolated branch.
- The inherited database with 194 user rows was preserved as `opscore_acceptance_seed_backup_20261214`; no inherited rows were deleted or modified.
- Migration/runtime/bootstrap Vercel Development URLs point to the same exact branch/database and require `sslmode=verify-full` and `channel_binding=require`.

## Candidate acceptance evidence

The initial candidate run [49230765899](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49230765899) passed migration dry-run/apply, exact hashes for migrations 057/065/070, PostgreSQL HTTP acceptance (3 passed, 0 failed), and HMAC cleanup.

The evidence-producing run [49232230279](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49232230279) also completed successfully on the PR merge ref for candidate head `71053ba87faba902f1cc0b88217abba62c5b7fb2`:

- Migration dry-run: PASS.
- Migration apply: PASS.
- Exact migration hashes 057, 065, and 070: PASS.
- PostgreSQL 18.7 HTTP acceptance: **33 PASS, 0 FAIL**.
- Runtime identity: `opscore_runtime`, non-superuser, no RLS bypass.
- Two-tenant HTTP session binding, mobile offline sync replay/idempotency, PostGIS tenant isolation and 1,000-feature viewport cap: PASS.
- Exact-target cleanup: PASS (3 tracked users, 2 organizations, 3 synthetic throttle keys).
- Ephemeral HMAC cleanup: PASS.
- Final gate: `PREVIEW_ACCEPTANCE=PASS`.

The result is retained as artifact [opscore-preview-acceptance-49232230279](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49232230279/artifacts/16725089048). The JSON explicitly records `productionCertification: false`; this is isolated Preview evidence, not production certification.

Post-run read-only SQL confirmed 92 migrations, zero users, zero organizations, and zero remaining `ci-acceptance-*` HMAC keys. The old 194-user backup database remains untouched.

## Final closure gate

PR #1025 configures this same isolated acceptance workflow to run on pushes to `main`. Merge the PR only after its required checks pass, then require the post-merge run on the resulting exact `main` head to pass and upload its evidence artifact. Only then update the ledger item to CLOSED. No production database was targeted or modified.


## Post-merge exact-main acceptance — CLOSED

- **Tested main commit:** `6afeed77dd8dfc044d4570d57cd7f96b7400ea4d`.
- **Workflow run:** [49236343712](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49236343712) — completed **success** on the exact main commit.
- **Evidence artifact:** [16727228599](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49236343712/artifacts/16727228599).
- **Artifact file:** `POSTGRES_HTTP_ACCEPTANCE_RESULT.json`.
- **SHA-256:** `0776de7decc2645f2a2bb3c3373031f9215ccba76e294b0d80e559e36858fd2b`.
- **Acceptance:** PostgreSQL 18.7, 33/33 HTTP checks PASS, 0 failed; exact migration hashes 057/065/070 verified; migration dry-run and apply pass; `opscore_runtime` is non-superuser and has no RLS bypass; tenant A/B HTTP and RLS isolation, mobile offline-sync replay/idempotency/conflict handling, PostGIS tenant viewport isolation and 1,000-feature bound, Digital Twin snapshot/history/hash-chain and concurrent writer checks all pass.
- **Cleanup:** PASS; 3 synthetic users, 2 organizations and 3 throttle-key fixtures handled by exact-target cleanup; ephemeral HMAC key revoked and verified absent.
- **Boundary:** the artifact records `productionCertification: false`. This closes the isolated Neon Preview acceptance item only; it does not claim production certification. Dispatcher Map browser E2E and 40k/250k/1m PostGIS scale checks were skipped in this specific Preview run and are covered by separate CI gates.

No production database was targeted or modified. The inherited 194-user backup database remained preserved.
