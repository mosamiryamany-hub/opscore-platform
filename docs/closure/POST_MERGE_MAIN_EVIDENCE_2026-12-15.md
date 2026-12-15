# Post-Merge Main Acceptance Evidence — 2026-12-15

Repository: `mosamiryamany-hub/opscore-platform`
Branch under test: `main`
Exact source SHA for every run below: `285bc205d9b8a15a4472c923a8472cdfa37b0feb`
Parent closure ledger metadata PR: [#1068](https://github.com/mosamiryamany-hub/opscore-platform/pull/1068)

## 1. Purpose and truth boundary

This addendum records workflow and artifact evidence generated after PR #1068 merged. It supplements, and does not rewrite, the evidence report for the audited code baseline `5b61bb29f8c55e7855110f4122c4d7388f756ab5`.

The run set validates the exact post-merge `main` SHA above. It does not change any of the 242 ledger status rows, does not promote an item, and does not certify Production deployment, Production database migration, Production PITR, device acceptance, or commercial mobile signing.

## 2. Workflow results on exact main SHA

| Workflow | Run | Conclusion | Qualification |
|---|---:|---|---|
| OpsCore Closure Security and Observability Gates | [49549442992](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549442992) | SUCCESS | Closure security/observability job passed. |
| CodeQL | [49549443232](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443232) | SUCCESS | Python, Actions and JavaScript/TypeScript analysis jobs passed. |
| OpsCore CI | [49549443242](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443242) | SUCCESS | Verify, self-hosted Compose fresh-DB acceptance, and PostgreSQL 18/PostGIS acceptance passed. |
| Vercel workflow | [49549443225](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443225) | SUCCESS | Source verification, Vercel contract verification, and isolated PostgreSQL acceptance passed. The actual `deploy` job was SKIPPED. |
| Android candidate workflow | [49549443053](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443053) | SUCCESS | Candidate validation and ephemeral test-certificate build passed. The `commercial-release` job was SKIPPED. |
| iOS native archive validation | [49549443032](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443032) | SUCCESS | Unsigned device archive built and uploaded; this is not a signed App Store/TestFlight archive. |

The Vercel workflow also skipped the Production Neon PITR historical-branch probe, isolated Neon Preview migration/HTTP acceptance, and deployment. The keyless Cosign acceptance job was skipped. Skipped jobs are not counted as successful execution.

## 3. PostgreSQL 18, tenant isolation and PostGIS artifacts

All artifacts in this section belong to the exact source SHA above.

### 3.1 Authenticated Dispatcher Map / PostGIS browser acceptance

Artifact: [16884650968](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443242/artifacts/16884650968)

The retained `report.json` records `status: PASS` and `productionCertification: false`. It records:

- Six browser viewport widths passed: 320, 375, 430, 768, 1366 and 1920 pixels.
- Tenant A and tenant B each saw their own seeded spatial feature; browser isolation status PASS.
- A forged organization ID received HTTP 403 and no effective organization context.
- Signed viewport responses completed; browser page-error arrays were empty.
- Three rapid viewport events were debounced to one request; out-of-order response handling retained the newest result.
- RTL and responsive layout checks passed.

### 3.2 GIS scale benchmark

The same artifact contains `gis-scale-benchmark.json`, schema `opscore.postgis-scale-acceptance.v1`, with exact commit `285bc205d9b8a15a4472c923a8472cdfa37b0feb`, pipeline `49549443242`, PostgreSQL + PostGIS, and application role `opscore_runtime`.

| Persisted spatial rows | Samples | P50 | P95 | P99 | GiST index |
|---:|---:|---:|---:|---:|---|
| 40,000 | 100 | 88.472 ms | 95.810 ms | 97.617 ms | Used |
| 250,000 | 100 | 121.249 ms | 124.985 ms | 128.107 ms | Used |
| 1,000,000 | 100 | 119.025 ms | 125.076 ms | 129.413 ms | Used |

Percentiles use the recorded nearest-rank method. The retained plans show the GiST spatial index and signed backoffice tenant context. This is an isolated CI measurement, not a Production workload/SLO or Production certification.

### 3.3 Large-data deadlock acceptance

Artifact: [16883244611](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443242/artifacts/16883244611)

Result `PASS`, `productionCertification: false`:
- PostgreSQL 18.7 and 300,000 seeded fixture rows.
- Opposite-order deadlock detected with SQLSTATE `40P01`.
- Bulk-range deadlock detected across 200,000 rows with SQLSTATE `40P01`.
- Retry after deadlock succeeded.

### 3.4 Restore owner / ACL acceptance

Artifact: [16883129856](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443242/artifacts/16883129856)

Result `PASS`, `productionCertification: false`; all six checks passed:
- Pre-dump catalogue captured and owner/ACL-preserving dump completed.
- Restore completed and post-restore catalogue matched for schema owner, relations, function and policy.
- No PUBLIC grants were introduced.
- Restored reader policy exposed only `tenant-a`.

### 3.5 Database contract and SECURITY DEFINER checks

Database contract artifact: [16883154788](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443242/artifacts/16883154788)

The report identifies PostgreSQL 18.7; 158 tables, 705 indexes, 367 validated foreign keys, 94 unique constraints, 215 check constraints, 324 RLS policies, 157 RLS-enabled tables, 1,521 columns and 990 functions. It reports no unvalidated foreign keys, no tenant foreign keys missing a tenant column, no type anomalies, no foreign keys without a covering index, and no new findings relative to its stored baseline. The report also retains a list of 76 tenant tables without a tenant unique constraint; this list is not represented here as a zero-finding result.

SECURITY DEFINER audit artifact: [16883971143](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443242/artifacts/16883971143)

Strict audit scanned 93 files and found 9 function definitions: all 9 had pinned `search_path`; 0 were unpinned; verdict `PINNED`; findings empty.

## 4. Mobile candidate artifacts

### Android

Run: [49549443053](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443053)
Artifact: [16885551452](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443053/artifacts/16885551452)
Artifact size: 165,209,770 bytes.
Artifact digest: `sha256:3e2452c2daf1a28642433d9253675ffec49e9aee0857fdcff2c10213c6e9a24c`.

The candidate job built APK/AAB variants and verified signatures using a one-run ephemeral test certificate. The artifact is explicitly test-only; the commercial signing job was skipped. Item 126 therefore remains blocked pending the owner's commercial Android keystore and authorized commercial signing run. Item 127 still requires physical install/upgrade acceptance.

### iOS

Run: [49549443032](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443032)
Artifact: [16884992233](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49549443032/artifacts/16884992233)
Artifact size: 30,955,195 bytes.
Artifact digest: `sha256:2e9d4745088a230cf7e06f99c611df667dd9d8067f56a2667e6f83ae9ac2f21f`.

The inspected `build-metadata.json` records:
- `status: UNSIGNED_BUILD_VALIDATION_ONLY`
- Source SHA and workflow SHA both equal `285bc205d9b8a15a4472c923a8472cdfa37b0feb`
- Bundle ID `com.opscore.mobile`, version `0.1.17`
- Xcode 26.2 and Swift 6.2.3
- `signing: NOT_SIGNED_NO_OWNER_CERTIFICATE`
- Truth boundary: compile/archive validation only; not an App Store or TestFlight distribution archive.

Item 128 remains blocked pending Apple Developer signing and real-device evidence, or a formal owner-signed scope exclusion.

## 5. Production and external-device boundary

No Production deploy occurred in this workflow run: the `deploy` job was SKIPPED. Production Neon PITR and Preview migration acceptance were also SKIPPED.\n\nA read-only Vercel deployment-history check across all Production deployments (not restricted to branch `main`) found the latest Production deployment as `dpl_Fv2g6gnp8vaYFeSjSi4zvVSPLySa`, state `READY`, with alias `opscore-platform.vercel.app`. Its deployment source is `cli`; its Git metadata points to `c8ac94786b8b4d94bb814f976a42c14ba0d0146b` (PR #1044), created at `2026-12-14T21:02:05.138Z`. GitHub's comparison of that deployed commit to the exact current main SHA reports `main` ahead by 14 commits, `behind_by: 0`, with 34 changed files in the comparison. Production therefore has a ready deployment, but it is not built from the audited current `main` SHA. No deployment was initiated in this audit.\n\nThis addendum does not claim a verified runtime database branch binding, applied Production migrations, PITR recovery, or Production RPO/RTO certification.

The remaining BLOCKED ledger items remain 118, 119, 125, 126, 127, 128, 129 and 130. Residual acceptance still requires the physical device/network sessions, owner commercial Android signing material, Apple signing/device evidence, runtime permission grant/deny/revoke tests, and low-end-device/weak-network measurements described in their item records.

## 6. Ledger effect

The authoritative 242-row ledger remains unchanged:
- CLOSED: 234
- PARTIAL: 0
- OPEN: 0
- BLOCKED: 8

Promoted items: none. No status was inferred from CI success, an unsigned archive, a test certificate, isolated database tests, or skipped jobs.
