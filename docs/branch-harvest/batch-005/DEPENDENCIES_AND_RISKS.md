# BATCH 005 — Dependencies, Gaps and Risks

1. **F-005-05 extraction dependency** — the new test file imports the hardened `verify-alert-delivery.js`; harvesting one without the other breaks it.
2. **F-005-07 staleness** — the owner-input list predates later main ledger movement; refresh against the current PARTIAL/BLOCKED set before reuse.
3. **F-005-03 unverified artifacts** — presence of `THIRD_PARTY_LICENSES.txt` / `THIRD_PARTY_LICENSES_INDEX.json` on main unverified this round.
4. **F-005-06 possible content overlap** — the Team-4 report may duplicate newer main closure reports; one content check needed before reuse.
5. **Branch 083 Dockerfile hardening** — one targeted diff needed to confirm main retained the bundled-npm removal.
6. **Branch 100 SHA** — mandate listed 39-hex; live is 40-hex ending `c` — recorded, treated as match.
7. **No unique production code beyond F-005-05** — the other 19 branches are documentation/evidence/config states main has absorbed or superseded. No ledger item status may be promoted from this batch alone.
