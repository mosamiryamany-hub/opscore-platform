# Post-V6 Live Evidence Snapshot (rebound)

**Recorded against main head at rewrite:** `b9cd2fc328fa3f7cba758f57c55ff1cdff62ce44`  
**Note:** Original #1067 evidence was rebased onto current main without changing measured findings. Production identity remains a separate live probe.

# Post-V6 Live Evidence Snapshot — 2026-12-15

## Scope and method

Read-only follow-up against GitHub `main`, the connected Vercel project, and the Neon project named `opscore-production`. No Production deployment, Vercel setting, environment variable, secret, Neon migration, database row, branch, or release ledger was changed by this review.

Reference repository: `mosamiryamany-hub/opscore-platform`  
Reference branch: `main`  
Observed main SHA: `5b61bb29f8c55e7855110f4122c4d7388f756ab5`  
Observed main commit time: `2026-12-15T08:39:12Z`

The main commit is documentation-only and has a valid GitHub-verified commit signature. It records the V6 merges and outstanding release boundaries.

## 1. Branch-harvest documentation

The documentation branch `docs/branch-harvest-main-baseline-20261214` contains the main branch inventory/register and batch reports covering numbered entries 001–258. Entry 232 is `main`, leaving 257 non-main numbered entries in that register.

This establishes broad report publication and branch-level review coverage. It does not by itself prove that every feature delta was integrated or that every PARTIAL/UNVERIFIED finding was re-evaluated against the current main SHA. Batch 013/014 records preserve partial/unverified items and verification gaps.

The historical harvest baseline was `7124c7992e77a95e8ee3d20df51f1be61e7bd766`; current main is newer. Reconcile only residual feature classifications against current main rather than repeating the full branch inventory.

## 2. Current-main checks

For `5b61bb29f8c55e7855110f4122c4d7388f756ab5`, GitHub reported 23 check runs:
- 16 SUCCESS.
- 7 SKIPPED.

Successful checks included `verify`, CodeQL, Vercel source/contract verification, isolated PostgreSQL RLS and HTTP acceptance, PostGIS acceptance, self-hosted fresh-database acceptance, iOS unsigned archive, Android candidate validation, and closure gates.

Skipped checks included:
- Vercel `deploy`.
- Neon Preview migration and HTTP acceptance sub-jobs.
- Production Neon PITR historical-branch probe sub-jobs.
- Android `commercial-release`.
- Keyless Cosign PR signature acceptance.

A skipped job is not a pass and does not provide the corresponding release certification.

## 3. Production Vercel observation

Connected Vercel project: `opscore-platform`  
Project ID: `prj_55IixPihXfnI6YSlkmTC0Vh0sV3J`  
Latest Production deployment: `dpl_Fv2g6gnp8vaYFeSjSi4zvVSPLySa`  
Deployment state: `READY`  
Source: `cli`  
Deployment source SHA: `c8ac94786b8b4d94bb814f976a42c14ba0d0146b`

The Production alias `https://opscore-platform.vercel.app/api/health` returned HTTP 200 with:
- `ok: true`
- `status: healthy`
- `version: 0.11.62`
- `engine: postgres`

The latest Production deployment is 13 commits behind current main and differs across 31 files. Therefore the live health check confirms the older deployed service is healthy; it does not certify the current main build as Production.

The connected Vercel team context reports plan `hobby`, `linkedProjects: []`, and no Origin connections. The named project exists, but the current evidence does not establish GitHub-triggered Auto Deploy. The deployment source is CLI. No Git integration or project setting was changed.

The latest 24-hour Vercel runtime error aggregation returned one group: 10 `auth.login.failed / INVALID_CREDENTIALS` events across 2 users, with the last event at `2026-12-14T20:22:09Z`. This is an authentication-failure signal, not evidence of a platform outage. The last-30-minute runtime-log query returned no matching error/fatal entries.

## 4. Neon read-only migration comparison

Neon project: `opscore-production`  
Project ID: `summer-leaf-18448271`  
PostgreSQL: 18.7  
Default/primary branch: `main` (`br-proud-salad-bcshhdap`)  
Branch state: `ready`  
Branch is not protected. The Neon API identifies it as the Vercel production branch for delete restrictions.

Read-only query of `opscore_acceptance.public.schema_migrations` on Neon `main` returned 87 migration records, latest:
`087_technician_location_trail_fk_covering_indexes.sql`.

Read-only query of the dedicated branch `opscore-preview-acceptance-final-20261214` (`br-late-tooth-bct8gj8h`) returned 93 migration records, latest:
`093_supply_chain_parent_integrity.sql`.

On that Preview branch, read-only checks additionally found:
- The migration-093 parent-integrity triggers for item lots, stock reservations, and inventory ledger.
- Zero legacy reservation-bin, reservation-lot, ledger-bin, and ledger-lot parent mismatches in the migration-093 preflight queries.
- Validated tenant-related constraints in the inspected public schema.

This proves the observed Preview database has the schema-093 migration record and the inspected trigger/preflight state. It does not prove Production has schema 093.

Important database-binding limitation: Vercel's `OPSC_PRODUCTION_DATABASE_NAME` and `OPSC_PRODUCTION_NEON_BRANCH_ID` are secret/encrypted values and were not decrypted. The Vercel environment metadata describes `OPSC_DATABASE_URL` as the least-privilege runtime role on the Neon production branch, but the actual database-name/branch-ID values were not exposed. Consequently, the `opscore_acceptance` query on Neon `main` is direct database evidence, while the precise runtime binding to that database still needs a non-secret owner-approved identity proof.

## 5. Neon PITR and snapshots

On the Neon production project:
- History retention is 21,600 seconds (6 hours).
- One manual snapshot was visible: `snap-wandering-leaf-bc7zvikb`, timestamp `2026-12-10T07:05:10Z`.
- The snapshot schedule query returned no configured schedule.
- PITR/restore-named branches exist, but branch names and existence alone are not a successful historical restore acceptance.

The workflow's Production PITR historical-branch probe was SKIPPED. PITR and restore certification therefore remain NOT_CERTIFIED.

## 6. Open pull requests

The current open PR query returned ten PRs, #1050–#1059, all Dependabot dependency updates. They are separate maintenance candidates, not unharvested feature branches. Review compatibility and their exact required checks before merging; do not bulk-merge them.

## 7. Updated evidence classifications

| Area | Evidence status |
|---|---|
| Numbered branch-harvest report publication | VERIFIED |
| Every branch's feature delta integrated | NOT IMPLIED by report coverage; residual classifications need current-main reconciliation |
| V6 feature merges recorded on main | VERIFIED by main history and post-merge checks |
| Main exact-SHA CI for listed successful checks | VERIFIED |
| Neon Preview schema 093 and inspected parent-integrity state | VERIFIED on the named Preview branch |
| Neon production branch migration parity to 093 | NOT VERIFIED; observed `opscore_acceptance` on Neon main ends at 087 |
| Production runtime health | VERIFIED HTTP 200 / healthy / PostgreSQL / v0.11.62 |
| Production runtime SHA aligned with current main | NOT ALIGNED; deployment SHA is 13 commits behind main |
| GitHub → Vercel Auto Deploy | NOT VERIFIED; no linked Git projects visible and deployment source is CLI |
| Scheduled Neon snapshots | NOT CONFIGURED in observed snapshot schedule |
| PITR historical restore acceptance | NOT_CERTIFIED; relevant workflow sub-job SKIPPED |
| Android commercial signing | NOT_CERTIFIED; `commercial-release` SKIPPED |
| iOS distribution signing | NOT_CERTIFIED; only unsigned archive passed |
| Physical-device acceptance (118, 119, 125–130) | DEVICE_REQUIRED |
| Buyer-environment acceptance (232, 233, 234, 241) | OWNER_INPUT_REQUIRED / NOT_PROVEN |

## 8. Next actions, in safe order

1. Obtain a non-secret, owner-approved confirmation of the Production Neon branch ID and database name, without exposing credentials.
2. Run the migration-parity/acceptance workflow against the actual Production target in its approved read-only or controlled mode; do not apply migrations to Production without the required authorization and rollback plan.
3. Complete the Preview HTTP acceptance workflow (the Preview database's schema-093 presence alone is not HTTP acceptance).
4. Obtain a successful PITR historical restore test and configure/verify the intended snapshot schedule if the owner requires scheduled snapshots.
5. Resolve Vercel GitHub App/Git integration authorization or explicitly retain Auto Deploy as OWNER_ACTION_REQUIRED; do not silently change project settings.
6. Produce a new Production build from the approved final main SHA only after all mandatory checks and owner-controlled release gates are satisfied.
7. Complete Android commercial signing, iOS distribution signing, physical-device acceptance, and buyer-environment evidence.
8. Only then issue a single-SHA release certificate. Do not declare PROJECT_CLOSED or FINAL_RELEASE_SHA from this snapshot.

## Safety boundary

This report is a read-only evidence update. No Production deployment, Vercel configuration, repository secret, Neon migration, production database row, branch deletion, or closure-ledger mutation was performed.
