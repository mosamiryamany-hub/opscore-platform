# OPSCORE BACKUP / B2 - FINAL REPORT

main SHA: 8f3da4e9e07437199fa33ab35e1a03e4c579dd75
Measured (UTC): 2026-12-10T08:03:54Z
Environment class: ISOLATED (GitHub-hosted ubuntu-24.04, real Docker + systemd). No Production evidence.
Ledger: CLOSED 77 / PARTIAL 29 / OPEN 64 / BLOCKED 72 / TOTAL 242.
Section 4: 3 PARTIAL (61,62,63) + 29 BLOCKED. Section 5: 19 BLOCKED. Section 13: 13 CLOSED (HISTORICAL) + 2 BLOCKED.
Labels: PASS / FAIL / BLOCKED / NOT EXECUTED / SKIPPED / HISTORICAL EVIDENCE

| Step | Label | Detail |
|---|---|---|
| Source-level backup encryption/integrity contracts | PASS | run 48105912307 |
| Off-host protocol acceptance (local S3-compatible) | PASS | run 48105912334 |
| Provider identity is Backblaze B2 (live) | NOT EXECUTED | needs B2 authorization |
| Versioning / Object Lock / Retention | NOT EXECUTED | needs B2 authorization |
| Encrypted upload to B2 | SKIPPED | workflow gate |
| Download from B2 + SHA-256 readback | SKIPPED | workflow gate |
| Decrypt + integrity check from B2 copy | SKIPPED | workflow gate |
| Restore DB + attachments from B2 copy | SKIPPED | workflow gate |
| Key permissions / unintended-write prevention / audit | NOT EXECUTED | no B2 principal in this cycle |
| Schedule, concurrency, overlap prevention, alerts | PASS | source-level only |

Blocker: the literal strings I_AUTHORIZE_ONE_B2_PROBE_WRITE and I_AUTHORIZE_ONE_PAIRED_BUNDLE_WRITE were not supplied. Nothing was written to B2; no Object Lock or Retention was set; no external restore was attempted.

Section verdict: BLOCKED. No section-4 item is CLOSED.
