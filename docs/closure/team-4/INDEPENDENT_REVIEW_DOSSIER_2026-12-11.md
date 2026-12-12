# Independent security review dossier (item 231)

Prepared by the executing team so an external reviewer can work from one place.
**This dossier is not a review and must not be cited as one.** Item 231 stays open
until a reviewer who is not part of the executing team signs a report.

## What the reviewer is asked to assess

1. Tenant isolation: row-level security, signed tenant context, the tenant-to-tenant
   foreign-key contract, and the system/platform routes that sit outside the tenant
   prefix.
2. Authentication and session handling: password hashing, token and HMAC key
   lifecycle, OIDC routes, admin-only operations.
3. Data protection: encryption at rest for backups, key custody, retention and legal
   hold behaviour.
4. Supply chain: SBOM, dependency and container scanning, licence expressions,
   signature and attestation chain.

## Reading list

| Area | Artefact |
|---|---|
| Finding disposition (what was fixed, what was dismissed and why) | `docs/closure/team-4/SECURITY_FINDINGS_DISPOSITION.md` |
| Container scan results and exceptions | `docs/closure/team-4/CONTAINER_SCAN_AFTER_HARDENING.md`, `ops/security/container-vuln-exceptions.json` |
| Hardening requests and their status | `docs/closure/team-4/CONTAINER_HARDENING_REQUEST.md` |
| Licences and SBOM state | `docs/closure/team-4/SBOM_AND_LICENSING_STATE.md`, `NOTICE`, `docs/commercial/MAP_AND_FONT_LICENSE_INVENTORY.md` |
| Approvals still outstanding | `docs/closure/team-4/OWNER_APPROVALS_REMAINING.md` |
| Database contract evidence | `docs/closure/team-1/TEAM1_DATABASE_RECOVERY_EVIDENCE_2026-12-11.md` |
| Zero-illusion ledger rule | `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` |

## Evidence the reviewer can reproduce

- `backend/scripts/schema-constraint-review.js --json` — 349 tables parsed, 0 parse errors.
- `backend/scripts/team1-db-contract-evidence.js` — tenant-key, type and index-coverage findings against the reviewed baseline (needs a PostgreSQL 18 URL).
- `backend/test/team1_item49_system_ops_scope_gate.test.js` — source-derived classification of every system/platform route.
- CodeQL, container scan and DAST are CI jobs; their run ids are recorded per item in the ledger evidence.

## Independence statement

The executing team wrote every artefact above and cannot sign this item. A report is
only valid when it names the reviewer, the date, the commit reviewed and the
reviewer's finding per area.
