# OPSCORE NEON PREVIEW ACCEPTANCE

main SHA: a4ecd9a4551dd9fd61662ec81c1bfdd96834ebf5
Evidence head (PR #796): 922c5f41800cae4e7423c56b2880f86d0d5fc612
Measured at (UTC): 2026-12-10T07:58:47Z / 08:00:33Z
Environment: GitHub-hosted ubuntu-24.04 with real Docker and systemd (ISOLATED, not Production)

## Result: NOT EXECUTED
No Preview branch was created or migrated in this order, and no role/RLS/extension query was run. Nothing in this report is claimed as verified.

## Blocker (exact)
The repository holds no Neon API credential: the 25 configured secrets contain no NEON_API_KEY / NEON_PROJECT_ID. Branch creation, role inspection and postcondition queries cannot be performed.

## Required before execution
1. NEON_API_KEY (project-scoped) and NEON_PROJECT_ID as repository secrets.
2. Named Preview branch (name + id) and confirmation that migrations may write to it.
3. The neondb_owner root-cause fix reviewed at the current head, then migrations executed on the Preview branch.
4. Runtime role connected and proven non-owner; RLS and required extensions verified; migration guard proven to reject an unintended target.

## Existing ledger position
Section 13 currently carries 13 CLOSED items. Their evidence predates the current main SHA, so per the order they are NOT evidence for this head and must be re-verified before they can stay CLOSED.
