# Item 205 — Neon Preview acceptance and resource inventory

- **Current main at this status update:** `5161ee05140038365dbfc0d8a3a39bd798cfaf5d`
- **Neon Preview acceptance tested:** `e90accc6a09f112228ac1aab63cde02c80ff65a9`
- **Result:** `PARTIAL — EXTERNAL_INPUT_REQUIRED`; not CLOSED.
- **Evidence date:** 2026-12-12.

## Verified acceptance evidence

PR [#969](https://github.com/mosamiryamany-hub/opscore-platform/pull/969) fixed the auto-archived isolated acceptance branch handling and merged as `e90accc6a09f112228ac1aab63cde02c80ff65a9`.

On that main commit, workflow run [48996169728](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48996169728) passed:
- Neon isolated branch was ready.
- Migration dry run and apply passed.
- Migration hashes 057, 065, and 070 matched.
- PostgreSQL HTTP/RLS acceptance passed 3/3.

Raw logs and SHA-256 manifest are retained in `docs/closure/final-blocked-22/item-205/`; PR [#970](https://github.com/mosamiryamany-hub/opscore-platform/pull/970) merged the evidence documentation as `9b07728c392a0e12c5a757d6750384750ef291d2`.

## Inventory completed

Read-only Neon hygiene run [48996204805](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48996204805) completed successfully on `e90accc6a09f112228ac1aab63cde02c80ff65a9`. Its log reports:
- `branch_count 9`
- `snapshot_count 1`
- `list_only_done`

The inventory targets Neon project `summer-leaf-18448271`. The migration/HTTP acceptance above targets a different Neon project, `sweet-union-58466913`. The owner must confirm which project is the contracted delivery scope and whether both belong to OpsCore.

## Additional failure observed

In workflow run [48997720030](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48997720030), the PITR job passed (see item 206), but the separate Neon Preview migration job failed at the owner connection diagnostic for branch `br-broad-cell-bbvg9x3j`: PostgreSQL returned `password authentication failed for user 'neondb_owner'`. No password is reproduced here. The Vercel-stored owner connection credential for this branch must be corrected by the account owner and then retested.

## Scope and closure decision

The current main `5161ee0...` is six commits ahead of `9b07728...`; the compare reports changes only to the DR workflow, OpsCore CI workflow, and self-hosted Compose file. The Neon acceptance evidence remains useful, but the exact tested SHA is recorded above rather than misrepresented as a run on `5161ee0...`.

**Still required:** owner confirmation of the Neon project(s) in scope, a successful corrected owner-connection acceptance for the second branch if it is in scope, and owner acceptance of the evidence. No credential pasted into chat was used. Independent review remains outstanding.

**Zero Illusion:** do not mark item 205 CLOSED until the scope discrepancy and owner acceptance are resolved.


## Current Neon Preview target revalidation — 2026-12-13 (read-only)

- Neon project: `sweet-union-58466913` (`opscore-acceptance`); database: `opscore_acceptance`.
- Target branch: `br-muddy-pine-bbrexgxx` (`acceptance-clean-security-2026-11-22`), `ready`, child of `br-weathered-tree-bbha3dx4`, non-primary, non-default, and unprotected.
- Active read-write endpoint host: `ep-green-frog-bbyayuh5.c-15.us-east-1.aws.neon.tech`; it matches `SOURCE_HOST` pinned in `apply-preview-migrations.yml`.
- Read-only SQL on the target branch confirms PostgreSQL `18.7`, **89 applied migrations** through `089_foreign_key_covering_indexes_complete.sql`, **139 public base tables**, **285 RLS policies**, and **138 public FORCE-RLS tables**; extensions are `pgcrypto 1.4`, `postgis 3.6.4`, and `vector 0.8.7`.
- No migration, seed, credential, production branch, or application data was changed during this revalidation.

**Still required:** merge/review the corrected workflow PR, run the Preview acceptance workflow from the exact resulting `main` head, pass migration + HTTP/RLS acceptance, and obtain owner acceptance of project scope. This evidence is read-only and does not close item 205.
