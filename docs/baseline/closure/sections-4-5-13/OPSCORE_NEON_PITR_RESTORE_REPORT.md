# OPSCORE NEON PITR RESTORE

main SHA: 8f3da4e9e07437199fa33ab35e1a03e4c579dd75
Measured (UTC): 2026-12-10T08:03:54Z
Environment class: ISOLATED (GitHub-hosted ubuntu-24.04, real Docker + systemd). No Production evidence.
Ledger: CLOSED 77 / PARTIAL 29 / OPEN 64 / BLOCKED 72 / TOTAL 242.
Section 4: 3 PARTIAL (61,62,63) + 29 BLOCKED. Section 5: 19 BLOCKED. Section 13: 13 CLOSED (HISTORICAL) + 2 BLOCKED.
Labels: PASS / FAIL / BLOCKED / NOT EXECUTED / SKIPPED / HISTORICAL EVIDENCE

Result: NOT EXECUTED. No restore point, no restore branch, no postcondition re-run.

Blocker: no Neon API credential; tenantAccessorUsesVerifier failure unremediated, and a restore must not be accepted while a security postcondition fails.

Required: recorded timestamp or LSN; separate restore branch; data-at-point and absence-after-point checks; re-run of signed-context and tenant-isolation postconditions; migrations, roles and RLS verification; schema comparison against the approved reference; raw timings and query results stored.

Section verdict: BLOCKED.
