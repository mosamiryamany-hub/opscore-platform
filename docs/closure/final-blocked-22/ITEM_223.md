# Item 223 — Self-hosted fresh install acceptance

- **Main SHA tested:** `77ab729576acf1d0df19c9a56a16483c4a92a38a`
- **Result:** `EXTERNAL_INPUT_REQUIRED`
- **Measured at:** 2026-12-12T15:38:08Z
- **Auditor environment:** Node-only host; no Docker; no adb; no durable VM; Neon org_id not supplied.

## Acceptance criterion
./install.sh on clean self-hosted host; migrations, privileges, HTTPS, health.

## What was measured this cycle
install.sh present; CI local-acceptance exists but auditor host has no Docker/durable buyer host. CI disposable ≠ buyer fresh install.

## Owner input required (blocking)
Clean Linux host with Docker 24+ and permission to run install.sh.

## Zero Illusion
This item is **not** CLOSED. CI presence or documentation alone is insufficient under the final-blocked-22 mandate.
