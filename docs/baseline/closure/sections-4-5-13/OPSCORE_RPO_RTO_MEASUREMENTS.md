# OPSCORE RPO / RTO MEASUREMENTS

main SHA: a4ecd9a4551dd9fd61662ec81c1bfdd96834ebf5
Evidence head (PR #796): 922c5f41800cae4e7423c56b2880f86d0d5fc612
Measured at (UTC): 2026-12-10T07:58:47Z / 08:00:33Z
Environment: GitHub-hosted ubuntu-24.04 with real Docker and systemd (ISOLATED, not Production)

## Result: NOT MEASURED
No RPO or RTO figure is reported. Producing one requires a declared failure point, an actual restore from the off-host copy, and a health-check completion timestamp - none of which can run without the B2 write authorization and an approved target environment.

## Measured facts that are usable
- The isolated paired restore + rollback + systemd acceptance completed within a single job in run 48105912307. The job duration is observable in the run log but is NOT an RTO: it does not start at a declared failure and does not restore from off-host storage.

## Measurement plan (ready to execute)
1. Declare failure at timestamp T0; record last confirmed data point T_data.
2. Restore from the B2 bundle into a clean environment; record completion of health checks as T1.
3. RPO = T0 - T_data; RTO = T1 - T0.
4. Repeat for: single-service loss, database loss, full host loss. Record each result and the worst case.
5. Keep isolated results separate from any Production certificate.

## Blocker
Missing I_AUTHORIZE_ONE_PAIRED_BUNDLE_WRITE (needed for the off-host bundle) and an approved drill window.
