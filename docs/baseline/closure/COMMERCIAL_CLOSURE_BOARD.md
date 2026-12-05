# OpsCore Commercial Closure Board — Current Main

**Authoritative register:** `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`  
**Rendered register:** `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md`  
**Main tip audited:** `0257d6851534dfa694b8987ac4bf4d1aca4a54ff`  
**Generated (UTC):** 2026-12-05T19:23:59.867Z

> Implemented is not the same as accepted. Green CI is not buyer-ready or production certification. Item-level status and evidence in the unified 242-item ledger are authoritative; this board is only a summary.

## Unified closure totals

| Status | Count |
|---|---:|
| CLOSED | **101** |
| PARTIAL | **61** |
| OPEN | **77** |
| BLOCKED | **3** |
| **Total** | **242** |

**Fully closed:** 101 / 242 (41.7%). Partial items are not counted as closed even where implementation exists; their remaining acceptance evidence is recorded per item.

## Section summary

| Section | Scope | CLOSED | PARTIAL | OPEN | BLOCKED | Current disposition |
|---:|---|---:|---:|---:|---:|---|
| 1 | Source baseline | 7 | 5 | 0 | 0 | Partial — full current-tip branch compare, mobile dependency remediation, workflow inventory and integration reconciliation remain |
| 2 | Security | 3 | 12 | 8 | 0 | Partial — security candidates #694/#688 remain unmerged and require current-base reconciliation and fresh PG18 evidence |
| 3 | Database & migrations | 14 | 0 | 0 | 0 | Closed at isolated PostgreSQL 18/PostGIS/pgvector engineering acceptance boundary |
| 4 | Backup & disaster recovery | 15 | 15 | 0 | 2 | Partial — old-archive compatibility, full interruption matrix, buyer custody and live RPO/RTO remain |
| 5 | Self-hosted runtime | 14 | 5 | 0 | 0 | Partial — clean install, Docker recreation and restore evidence exist; host reboot and multi-host portability remain |
| 6 | GIS & maps | 12 | 0 | 0 | 0 | Closed at tested engineering/browser boundary; no buyer provider/capacity claim |
| 7 | Mobile | 13 | 6 | 0 | 0 | Partial — physical device, accessibility, Android signing and iOS/store acceptance remain |
| 8 | Storage | 10 | 2 | 0 | 0 | Partial — legal-hold RLS now closed; live S3 migration and full AV engine remain external |
| 9 | Webhooks | 7 | 5 | 4 | 0 | Partial — core DLQ/replay/SSRF work merged; full crash/retry and buyer endpoint qualification remain |
| 10 | Buyer branding | 0 | 1 | 11 | 0 | Open/partial — limited health branding read model only; full white-label/domain/mobile origin not complete |
| 11 | Runtime observability | 0 | 0 | 18 | 0 | Open — persistent metrics, alerting, tracing and SLO coverage not established |
| 12 | Legal & SBOM | 2 | 4 | 9 | 0 | Partial — reproducible inventory is present; legal clearance and customer artifact chain are not claimed |
| 13 | Deployment governance | 0 | 3 | 12 | 0 | Partial — selected protected environments/OIDC controls merged; full production workflow inventory remains |
| 14 | Buyer acceptance | 4 | 3 | 15 | 1 | Partial — engineering tests exist; buyer-host, physical device and independent review remain |

## Current main acceptance

Main `0257d6851534dfa694b8987ac4bf4d1aca4a54ff` has successful push checks:
- OpsCore CI: `47555622484`
- Vercel: `47555622540`
- CodeQL: `47555622455`
- Demo migrations: `47555622517`

PR #707 merged the signed-context RLS repair for `attachment_legal_holds`. Exact PostgreSQL 18 acceptance runs `47554728333` and `47554728340` passed the real legal-hold tenant A/B test under `opscore_runtime` with NOBYPASSRLS and zero skipped tests.

## Explicit non-claims

- This board does not certify production readiness, buyer-host acceptance, a production deployment, or a customer handoff.
- SBOM inventory is not legal clearance; repository license status remains inventory-only / no license grant by default.
- Mobile physical-device/store acceptance, live external S3/AV qualification, buyer-managed key custody, and measured buyer RPO/RTO remain open or partial.
- Branch-only work and unmerged PRs are not counted as main implementation.
