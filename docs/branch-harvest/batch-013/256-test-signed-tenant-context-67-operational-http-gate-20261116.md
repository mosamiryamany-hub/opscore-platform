# Branch 256 — test/signed-tenant-context-67-operational-http-gate-20261116

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `690ba4aa686e8b9df307a5aedf9ea519351f5561` · Ahead/behind: **1 / 1002** · 1 modified script / 10 line changes.
- Classification: **MAIN_STRONGER / HISTORICAL_ONLY**.
- No branch-specific Actions runs returned for this head; no PR was confirmed in the branch-PR lookup.
- Branch's `backend/scripts/signed-tenant-context-postgres-gate.js` is an older gate. Current main includes a source-bound `SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json`, route-template matching, candidate route observations and per-route proof requirements; the branch copy lacks these later manifest-bound checks in its inspected content.
- Branch ancestry includes the earlier 67-route operational signed-context work, but the live main implementation is materially more developed and should remain authoritative.
- Action: retain as historical provenance only; do not port the older script. Dependency sweep required before any deletion.
- Dependencies: signed tenant context, PostgreSQL HTTP acceptance server, route manifest and disposable local acceptance database.
- No changes to main, PR state, deployment, or closure ledger.