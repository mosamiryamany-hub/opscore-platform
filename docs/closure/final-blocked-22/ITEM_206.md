# Item 206 — Neon PITR if in hosted scope

- **Main SHA tested:** `77ab729576acf1d0df19c9a56a16483c4a92a38a`
- **Result:** `EXTERNAL_INPUT_REQUIRED`
- **Measured at:** 2026-12-12T15:38:08Z
- **Auditor environment:** Node-only host; no Docker; no adb; no durable VM; Neon org_id not supplied.

## Acceptance criterion
Point-in-time restore on actual Neon plan; data verification.

## What was measured this cycle
Self-hosted WAL PITR is separate (already CLOSED for self-hosted path). Neon-hosted PITR needs Neon project + plan support.

## Owner input required (blocking)
Neon project with PITR retention + org_id + restore authorization.

## Zero Illusion
This item is **not** CLOSED. CI presence or documentation alone is insufficient under the final-blocked-22 mandate.
