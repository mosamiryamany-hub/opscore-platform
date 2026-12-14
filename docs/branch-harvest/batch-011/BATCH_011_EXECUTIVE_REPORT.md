# Batch 011 — Executive Report (201–220)

<badge>20/20 individual reports published</badge>

- Main baseline opened and closed at: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`.
- Scope: compare main with branches 201–220 and record only absent/stronger feature candidates.
- Classification summary: `MAIN_STRONGER=4`, `DOCS_ONLY=8`, `HISTORICAL_ONLY/CONFLICT=8`.
- `UNIQUE_COMPLETE=0`, `UNIQUE_PARTIAL=0`, `BRANCH_STRONGER=0`.
- No product feature was found on these branches that is missing from main.

## Main findings

1. Branch 202's archived-Neon wake-up behavior is already in main; main uses the current Neon project/branch IDs and has broader workflow triggers.
2. Branch 203's external-map-assets opt-in behavior and its regression test are already on main; main dispatcher map/server contain newer capabilities.
3. Branch 213's WAL/PITR workflow is older than main's workflow, which adds concurrent PostgreSQL 18 pg_dump evidence and stronger output assertions.
4. Branch 214's third-party license bundle/generator capability is present on main; main uses a stricter filename matcher and a newer evidence workflow.
5. Remaining branches are documentation/evidence or ledger-only snapshots. Ledger edits were not copied or applied.

## CI / test facts

- Exact-head CI found for 202, 203, 213 and 214; statuses and run IDs are in the individual reports.
- The relevant workflow runs were successful, with preview migration steps skipped where recorded.
- No local tests were run in this harvest pass.
- CI success is not represented as production/runtime proof.

## Integrity and limitations

- All 20 branch names resolved live; all 20 full heads matched the recorded inventory prefixes.
- Ahead/behind counts were measured against the exact main baseline.
- Last commit dates could not be obtained from the GitHub commit metadata response; this is explicitly left unasserted rather than inferred.
- No main, PR, product, deployment, or ledger mutation occurred.
