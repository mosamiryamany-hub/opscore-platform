# Item 127 — Android install upgrade real device

- **Main SHA tested:** `77ab729576acf1d0df19c9a56a16483c4a92a38a`
- **Result:** `EXTERNAL_INPUT_REQUIRED`
- **Measured at:** 2026-12-12T15:38:08Z
- **Auditor environment:** Node-only host; no Docker; no adb; no durable VM; Neon org_id not supplied.

## Acceptance criterion
Install signed build then upgrade from prior version on real Android device.

## What was measured this cycle
No adb/device.

## Owner input required (blocking)
Physical Android device + two signed builds (N-1 and N).

## Zero Illusion
This item is **not** CLOSED. CI presence or documentation alone is insufficient under the final-blocked-22 mandate.
