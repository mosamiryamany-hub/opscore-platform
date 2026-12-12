# Item 98 — Image digests pin to commit

- **Main SHA tested:** `77ab729576acf1d0df19c9a56a16483c4a92a38a`
- **Result:** `EXTERNAL_INPUT_REQUIRED`
- **Measured at:** 2026-12-12T15:38:08Z
- **Auditor environment:** Node-only host; no Docker; no adb; no durable VM; Neon org_id not supplied.

## Acceptance criterion
Running image digest matches build provenance, SBOM subject, and source commit SHA.

## What was measured this cycle
Release archive provenance gates exist in opscore-final-deployment-binding.yml; runtime host image digest not measured.

## Owner input required (blocking)
Access to production/self-hosted runtime to read image digest + authorized secure-release artifact for same commit.

## Zero Illusion
This item is **not** CLOSED. CI presence or documentation alone is insufficient under the final-blocked-22 mandate.
