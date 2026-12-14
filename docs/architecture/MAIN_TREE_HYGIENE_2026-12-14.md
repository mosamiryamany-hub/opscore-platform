# Main tree hygiene — 2026-12-14

## Actions on this commit

1. Removed zero-byte residual files under `docs/closure/**/raw` (empty stderr/diff/json placeholders from local harness runs).
2. Removed obsolete `mobile/backend-patch/` (mobile-login is integrated in `backend/src/server.js`; README stated the diff was reference-only).
3. Strengthened `.gitignore` against `*.log` / `*.stderr` / `*.out` and `docs/**/raw/` re-introduction.
4. Marked historical root status markdown files as **SUPERSEDED** so they cannot contradict the live 242-item ledger.

## Intentionally retained

- `docs/closure/**` non-empty evidence and ledgers (audit trail).
- `evidence-pack/**` non-empty contract evidence.
- `docs/sbom/**` CycloneDX inventories (large but intentional).
- Root buyer/legal notices (`NOTICE`, `NO_LICENSE_GRANT_NOTICE.txt`, `SECURITY.md`, `README.md`).
- Operational scripts under `tests/` and `backend/scripts/`.

## Not claimed

This hygiene pass does not assert absence of every possible defect in 1.7k files. It removes proven noise, resolves contradictory root status authority, and records the live ledger as the single closure source of truth.

## Follow-up

- `INTEGRATED_PACKAGE_MANIFEST.json` / `INTEGRATED_SHA256SUMS.txt` still list removed `mobile/backend-patch/*` paths until the next integrated package regeneration job runs.
- `mobile/scripts/verify-mobile.js` no longer requires the obsolete diff file.
