# Item 128 — iOS signing plan real device

- **Main SHA tested:** `77ab729576acf1d0df19c9a56a16483c4a92a38a`
- **Result:** `EXTERNAL_INPUT_REQUIRED`
- **Measured at:** 2026-12-12T15:38:08Z
- **Auditor environment:** Node-only host; no Docker; no adb; no durable VM; Neon org_id not supplied.

## Acceptance criterion
Apple signing and install on real iOS device if in delivery scope.

## What was measured this cycle
No Apple credentials/device in this environment.

## Owner input required (blocking)
Apple Developer account, certificates/profiles, physical iOS device (or formal scope exclusion signed by owner).

## Zero Illusion
This item is **not** CLOSED. CI presence or documentation alone is insufficient under the final-blocked-22 mandate.
