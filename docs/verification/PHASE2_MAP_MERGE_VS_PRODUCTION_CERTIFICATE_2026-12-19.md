# Phase 2 Map — Merge Certificate vs Production Certificate

Date: 2026-12-19  
Repository: mosamiryamany-hub/opscore-platform

## A. Code merge certificate (granted)

- PR #1169 squash-merged to `main` at `7d943c53952e129acdd54c0067ef7c8e4c9b6143`
- Artifacts: operational projection module, Dispatcher Map operational layer, null-island GeoJSON rejection, unit tests, architecture contract
- PR CI required jobs succeeded before merge (verify, pwa-map-browser, browser-a11y, isolated postgres RLS/HTTP, vercel contract verify, Cosign, CodeQL, closure gates)
- Follow-up coverage PR extends unit evidence for facility/store, six entity PostGIS shapes, viewport collector, and 10k truncation budget

This certificate means: the Phase 2 **implementation is on main**.

## B. Production commercial certificate (not granted by merge alone)

The following remain separate and must not be inferred from A:

- GitHub Actions `deploy` job may be `skipped` on push to main without AUTHORIZE_PRODUCTION_RELEASE
- Production Neon PITR probe and Isolated Neon Preview jobs may be `skipped` on PR paths by design
- Live domain `opscore-platform.vercel.app` binding to the merge SHA
- Live `/api/health` and `/api/verify/release` on Production
- HTTP acceptance 402/402 and tenant isolation on Production

Until B is explicitly evidenced under the protected production release workflow, report:

- Phase 2 code: **CLOSED — MERGED**
- Phase 2 Production map certification: **OPEN — NOT PRODUCTION CERTIFIED**

