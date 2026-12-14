# Batch 009 — Dependencies and Risks

1. **Alertmanager (163):** requires configured Alertmanager URL, real delivery channel, operator receipt confirmation, and focused tests on exact branch head. The script explicitly does not equate API acceptance with delivery.
2. **Neon preview workflow (168):** depends on caller workflow inputs, child workflow `apply-preview-migrations.yml`, project/parent identity checks and branch readiness. Main workflow has since grown a broader branch allowlist; merge/replacement is unsafe without contract diff.
3. **PITR collector (178/180):** main already implements sequential clone creation/cleanup. The branch is an older snapshot and must not replace main.
4. **Backup ACL (165/167):** test already exists on main; branch backup implementation is older than main. Do not regress backup behavior.
5. **SBOM/license (162/171):** branch generated output and v1 acceptance script are stale relative to main's deterministic SBOM generation and current acceptance script.
6. **Ledger risk:** 161,162,164,166,172,173,175 contain ledger projections/rebind snapshots. Do not copy over the authoritative ledger or change statuses.
7. **CI evidence:** passing PR workflows are not proof of production acceptance. Vercel failures/skips and missing runs are retained in the test matrix.
8. **Archive reconciliation:** Batch 007 executive report exists on harvest; register link still needs correction.