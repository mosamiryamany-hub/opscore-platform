# OPSCORE DISASTER RECOVERY - FINAL REPORT

main SHA: 8f3da4e9e07437199fa33ab35e1a03e4c579dd75
Measured (UTC): 2026-12-10T08:03:54Z
Environment class: ISOLATED (GitHub-hosted ubuntu-24.04, real Docker + systemd). No Production evidence.
Ledger: CLOSED 77 / PARTIAL 29 / OPEN 64 / BLOCKED 72 / TOTAL 242.
Section 4: 3 PARTIAL (61,62,63) + 29 BLOCKED. Section 5: 19 BLOCKED. Section 13: 13 CLOSED (HISTORICAL) + 2 BLOCKED.
Labels: PASS / FAIL / BLOCKED / NOT EXECUTED / SKIPPED / HISTORICAL EVIDENCE

Run 48105912307 - operational-acceptance (isolated)
https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/48105912307

| Step | Label |
|---|---|
| Real Docker and systemd prerequisites | PASS |
| Source-level scheduler and recovery contracts | PASS |
| Docker volume, paired restore, rollback, real systemd | PASS |
| Install checksum-pinned rclone | SKIPPED (authorization gate) |
| Paired-bundle upload, readback, restore against B2 | SKIPPED (authorization gate) |
| Upload immutable acceptance evidence | PASS |
| Artifact | opscore-disaster-recovery-acceptance-48105912307-9f1d14a54f8f3b2a6ff7e81deb3b1b4b0cbd2230 (3952 B) |

Proved: paired DB + attachment restore with rollback and real systemd services in an isolated environment; DB-swap and attachment-swap failure rollback exercised.
Not proved: restore from an off-host B2 copy; isolation from the source environment for a B2-resident source; any Production restore.

Item effect: 61, 62, 63 BLOCKED -> PARTIAL on run 48105912307. Not promoted to CLOSED; the external requirement is unmet.

Section verdict: PARTIAL (3 of 32 items).
