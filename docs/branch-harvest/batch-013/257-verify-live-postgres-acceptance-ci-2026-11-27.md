# Branch 257 — verify/live-postgres-acceptance-ci-2026-11-27

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `df6fed1070001fcaa43c165b8ee509464589758b` · Ahead/behind: **28 / 573** · 14 changed paths / 959 line changes.
- Classification: **INCOMPLETE / MAIN_STRONGER / HISTORICAL CI CANDIDATE**.
- Exact-head runs: #46439905156 Combined GIS/Contact Center PostgreSQL 18 Acceptance SUCCESS; #46439904888 Vercel SUCCESS; #46439904895 OpsCore CI FAILURE.
- Delta spans `digital-twin-postgres-live.yml`, `opscore-ci.yml`, server code, release-test runner, acceptance target validation, seed-key helper, spatial-schema verifier and related tests. It is a broad older CI/acceptance integration, not one isolated feature.
- The branch's `scripts/ci_neon_postgres_acceptance.py` references legacy Neon project/branch identities (including old project/branch names identified during source review). These references must not be reused as current environment configuration. Its OpsCore CI run failed; successful GIS acceptance/Vercel runs do not erase that failure.
- Main contains newer acceptance-target safety, signed-tenant and spatial acceptance evolution. Exact selective test-only candidates may remain, but no full branch transplant is justified.
- Action: retain as historical CI provenance; do not reuse stale Neon identifiers or workflows. Any test idea must be extracted only after per-file comparison and re-execution on a disposable current Neon branch.
- Dependencies: Neon project/branch, database URL secrets, acceptance target guard, spatial schema, signed tenant context and release runner.
- No changes to main, PR state, deployment, or closure ledger.