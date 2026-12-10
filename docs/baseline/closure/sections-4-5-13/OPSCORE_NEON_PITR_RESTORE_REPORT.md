# OPSCORE NEON PITR RESTORE

main SHA: a4ecd9a4551dd9fd61662ec81c1bfdd96834ebf5
Evidence head (PR #796): 922c5f41800cae4e7423c56b2880f86d0d5fc612
Measured at (UTC): 2026-12-10T07:58:47Z / 08:00:33Z
Environment: GitHub-hosted ubuntu-24.04 with real Docker and systemd (ISOLATED, not Production)

## Result: NOT EXECUTED
No restore point selected, no restore branch created, no postconditions re-asserted.

## Blocker (exact)
Same missing Neon API credential as the Preview report. PITR in Neon is performed through the platform API/console; without a key there is no way to create a restore branch or query its state.

## Known open security item
tenantAccessorUsesVerifier failure is listed as unremediated. Per the order, a restore must not be accepted while any security postcondition fails, so the fix must land and pass before any PITR run is scheduled.

## Required before execution
1. Neon API key + project id.
2. Recorded restore timestamp or LSN.
3. Separate restore branch, then data-at-point and absence-after-point checks.
4. Re-run signed-context and tenant-isolation postconditions, migrations, roles and RLS.
