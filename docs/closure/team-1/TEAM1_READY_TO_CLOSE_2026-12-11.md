# Ready to close — for the integration owner (2026-12-11)

Team 1 does not edit the central ledger. This is the list of assigned items whose
evidence is complete, with the exact artefact per item. Items not listed here are
either still partial (with the measured gap named) or blocked externally
(`TEAM1_EXTERNAL_DEPENDENCIES_2026-12-11.md`).

| Item | Evidence | Where |
|---|---|---|
| **40** — FK / composite / unique / check review | `schema-constraint-review.js`: 349 tables, 0 parse errors, 0 tables without PK (merged via #902, `89df5a3`). Live PostgreSQL 18.7 (run 48829203503 / job 150138682469): 296/296 FKs validated, 0 tenant→tenant FKs missing the tenant column, 63 unique + 168 check constraints | `TEAM1_DATABASE_RECOVERY_EVIDENCE_2026-12-11.md` §1–2, `backend/docs/verification/TEAM1_PG18_DB_CONTRACT_BASELINE.json` |
| **49** — system operations respect tenant bounds | Source-derived gate over all 367 routes: no `/admin`, `/system`, `/platform`, `/maintenance`, `/webhook-deliveries` route is public; every mutating system route carries write/admin scope (one reviewed compute-only POST listed with its reason) | `backend/test/team1_item49_system_ops_scope_gate.test.js` |
| **191** — NOTICE attributions | Map/font notice inventory already on `main`; this branch adds the repository-root licence metadata (`UNLICENSED`) so the SBOM no longer carries an unclassified root package, and files the mobile package request with Team 3 | `NOTICE`, `docs/commercial/MAP_AND_FONT_LICENSE_INVENTORY.md`, `TEAM2_CHANGE_REQUESTS_2026-12-11.md` §3 |
| **193** — components without a licence expression | Two `NONE` expressions identified: repository root (now `UNLICENSED`) and `mobile/package.json` (change request to Team 3). Full legal disposition remains item 194 | `docs/closure/team-4/SBOM_AND_LICENSING_STATE.md`, `TEAM2_CHANGE_REQUESTS_2026-12-11.md` §3 |
| **196** — CodeQL / secret scanning / DAST | CodeQL 0 open, secret scanning + push protection on, ZAP baseline with every warning disposed. The DAST summary step defect that aborted every report (top-level `return`, run 48791586790) is fixed in #906 | `.github/workflows/dast-baseline.yml`, `docs/closure/team-4/SECURITY_FINDINGS_DISPOSITION.md` |
| **195** — dependency + container scanning | Per-image Trivy with a dated exception register; hardening (#903) took the app image to 1 critical / 30 high and backup tools to 1 / 97; the only remaining critical is base-image `zlib1g` with a dated exception | `docs/closure/team-4/CONTAINER_SCAN_AFTER_HARDENING.md`, `ops/security/container-vuln-exceptions.json` |

## Not ready — with the measured gap

| Item | Why not | What would close it |
|---|---|---|
| **41** | 93 foreign keys have no index whose leading columns match the FK columns, and 4 money columns are `double precision` (`estimate_lines.unit_price`, `invoice_lines.unit_price`, `invoices.amount_paid`, `operational_financial_settings.labor_cost_per_hour`). Also: production is reported at 0 uncovered FKs while a fresh migrated database measures 93 — a discrepancy that has to be resolved before any coverage claim | A migration adding the missing FK indexes + a type migration for the four columns, applied through the production change gate (fresh backup → isolated restore → rollback plan). The exact 93-item list is in the run artefact and the committed baseline |
| **148** | Only Team 2's implementation exists; this branch adds no new proof | Team 2's own matrix already carries it; Team 1 should not re-claim it |
| **198, 201** | Key rotation needs the key holder's approval; a platform-wide reproducibility claim needs a second independent builder | Approval + second builder |
| **194, 231, 242** | Legal review and independent review cannot be signed by the executing team | An external lawyer and an independent reviewer |

## Recorded discrepancy, not a claim

`backend/docs/API_INVENTORY.json` holds 358 rows while source yields **367**. The file
is hash-bound to the 67-route signed-tenant manifest, so rebinding it re-binds a
certification artefact. Team 1 prepared the exact list and the rebind steps
(`TEAM2_CHANGE_REQUESTS_2026-12-11.md` §2) and made the gate fail closed on any *new*
drift in the meantime — it did not rebind the evidence itself.
