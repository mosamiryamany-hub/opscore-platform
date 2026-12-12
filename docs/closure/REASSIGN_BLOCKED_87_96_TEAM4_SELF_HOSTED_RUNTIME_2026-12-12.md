# Controlled reassignment — BLOCKED items 87–96

Date: 2026-12-12  
Source ledger: `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`  
Target base: current `main` at assignment-branch creation  
Supersedes: the Team 2 ownership allocation for items 87–96 in PR #912, only after this change is merged.

## Decision

Reassign items **87–96** from Team 2 to **Team 4 — Self-hosted Runtime Hardening** as a dedicated, non-overlapping work package.

This is an ownership change only. It does **not** change any ledger status, does not claim implementation or acceptance, and does not close any item. Until this PR is merged, the original Team 2 allocation in #912 remains authoritative. After merge, Team 4 owns these ten items and Team 2 retains 82–86 and 97–100, plus 179, 205 and 206.

Team 4's existing container-hardening work is the nearest established technical ownership for Docker/runtime security. This package extends that work into host/runtime acceptance; it does not authorize Team 4 to edit files explicitly owned by another team without coordination.

## Exclusive item ownership and acceptance criteria

| ID | Requirement | Required reproducible evidence |
|---:|---|---|
| 87 | Network isolation; PostgreSQL must not be publicly reachable | Fresh self-hosted deployment; external connection probe fails; internal application DB connectivity succeeds; firewall/network configuration and raw logs retained |
| 88 | Internal TLS certificate chain | Fresh host with generated/installed internal CA; valid chain succeeds; expired, untrusted and wrong-host certificates fail closed; raw client output retained |
| 89 | Disk-full, DNS, network and database outage handling | Separate fault injections; bounded recovery; health/readiness and logs captured; no silent data loss or unsafe fallback |
| 90 | Health checks and restart policies | Verify each long-lived service health check and restart policy; kill/recreate services; demonstrate recovery and persistent data |
| 91 | CPU, memory, disk and connection limits | Enforced limits on a real self-hosted stack; saturation tests; measured behavior and resource snapshots retained |
| 92 | Pooling, RLS and transaction context | Concurrent multi-tenant tests through the actual pool; prove tenant context is transaction-scoped and cannot leak across reused connections |
| 93 | Resource limits and log rotation | Exercise configured limits and rotation; prove bounded disk use, retained diagnostic evidence and no secret leakage |
| 94 | No mandatory Neon/Vercel dependency for self-hosted mode | Clean-machine deployment with Neon/Vercel credentials and network dependencies absent; application reaches healthy state using documented self-hosted services |
| 95 | Separate hosted and buyer self-hosted configurations | Explicit configuration profiles and validation; prove hosted-only settings cannot silently become required in buyer self-hosted mode |
| 96 | Validate configuration before startup | Missing, malformed, insecure and contradictory configuration cases fail before service readiness with actionable errors; valid configuration passes |

## Work rules

1. Create a dedicated branch: `closure/team4-selfhosted-runtime-87-96-20261212`.
2. Do not modify the central closure ledger or its Markdown projection in this work package.
3. Inspect and reuse existing code/tests before implementing; do not duplicate existing acceptance harnesses.
4. Separate source-level tests from real-host acceptance. A CI runner result is not buyer-host acceptance.
5. Keep secrets, private keys and customer data out of Git. Use redacted manifests and SHA-256 evidence indexes.
6. Do not run destructive tests against production or shared environments.
7. Rebase/port onto current `main` before final evidence capture. Every evidence manifest must name the exact tested commit.
8. Team 4 must report each item as implemented / internally verified / externally blocked separately. No ledger promotion is implied by this reassignment.

## Boundary with existing work

- Team 1 retains backup/recovery ownership for 50–60 and 64–81.
- Team 2 retains 82–86 and 97–100, 179, 205 and 206.
- Team 3 retains 118, 119, 125–130, 223, 232, 235 and 242.
- Team 4's existing security/container hardening scope remains intact; this addendum adds only 87–96.
- PR #929 continues to own its explicitly declared changes for 82–86 and 118–119. No ownership is transferred by inference from that PR.

## Merge gate

Merge this reassignment only after the coordinator confirms Team 4 accepts the additional scope and that its branch/work plan is distinct from the existing Team 4 security work. Until then, #912 remains the governing assignment and items 87–96 remain assigned to Team 2.
