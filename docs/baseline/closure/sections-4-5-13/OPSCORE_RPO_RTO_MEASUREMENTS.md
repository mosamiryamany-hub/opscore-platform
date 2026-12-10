# OPSCORE RPO / RTO MEASUREMENTS

main SHA: 8f3da4e9e07437199fa33ab35e1a03e4c579dd75
Measured (UTC): 2026-12-10T08:03:54Z
Environment class: ISOLATED (GitHub-hosted ubuntu-24.04, real Docker + systemd). No Production evidence.
Ledger: CLOSED 77 / PARTIAL 29 / OPEN 64 / BLOCKED 72 / TOTAL 242.
Section 4: 3 PARTIAL (61,62,63) + 29 BLOCKED. Section 5: 19 BLOCKED. Section 13: 13 CLOSED (HISTORICAL) + 2 BLOCKED.
Labels: PASS / FAIL / BLOCKED / NOT EXECUTED / SKIPPED / HISTORICAL EVIDENCE

Result: NOT EXECUTED. rpo_seconds and rto_seconds are null. A valid measurement needs an authorized off-host copy, a declared failure instant, and health checks completing after restore; none existed in this cycle.

Run 48105912307 restored inside one job. Its duration is not an RTO and is recorded as HISTORICAL EVIDENCE only.

| Field | Value |
|---|---|
| failure_declared_at | null |
| last_confirmed_data_point | null |
| restore_completed_at | null |
| health_checks_passed_at | null |
| rpo_seconds | null |
| rto_seconds | null |
| worst_case_seconds | null |

Blocker: I_AUTHORIZE_ONE_PAIRED_BUNDLE_WRITE plus an approved drill window.
