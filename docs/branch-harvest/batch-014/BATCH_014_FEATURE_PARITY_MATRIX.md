# Batch 014 — Feature Parity Matrix

Main baseline: 7124c7992e77a95e8ee3d20df51f1be61e7bd766. Branches 231 and 233–244; 232 is main and excluded.

| # | Branch | SHA (12) | Changed files | Ahead | Unique confirmed | Stronger confirmed | Partial candidates | Already-main clusters | Tests | Dependencies | Disposition | Report |
|---:|---|---|---:|---:|---:|---:|---:|---:|---|---|---|---|
| 231 | integration/contact-center-crm-migration-076-20261128 | 0de5f2534aa5 | 29 | 73 | 0 | 0 | 0 | 0 | Not collected | Not reviewed | MAIN_STRONGER / UNVERIFIED | [231](231-integration-contact-center-crm-migration-076-20261128.md) |
| 233 | manus/fix-secure-release-tag-signature | 524ae274fe36 | 3 | 1 | 0 | 0 | 0 | 0 | Not collected | Not reviewed | UNVERIFIED | [233](233-manus-fix-secure-release-tag-signature.md) |
| 234 | ops-closure-tasks | ccf2323a3d2b | 27 | 1 | 0 | 0 | 0 | 0 | Not collected | Not reviewed | HISTORICAL_ONLY / UNVERIFIED | [234](234-ops-closure-tasks.md) |
| 235 | opscore/stage7-stage8-20261202 | 97bcae33dd24 | 55 | 32 | 0 | 0 | 0 | 1 | Not collected | Not reviewed | ALREADY_IN_MAIN / CONFLICT / UNVERIFIED | [235](235-opscore-stage7-stage8-20261202.md) |
| 236 | port/team5-signed-buyer-evidence-v3-20261208 | 02b373d5f3fb | 10 | 6 | 0 | 0 | 0 | 1 | Not collected | Not reviewed | ALREADY_IN_MAIN / UNVERIFIED | [236](236-port-team5-signed-buyer-evidence-v3-20261208.md) |
| 237 | product/buyer-feature-gap-matrix-20261212 | 723803b7926f | 1 | 1 | 0 | 0 | 0 | 0 | Not collected | Not reviewed | NO_ADDITIONAL_VALUE | [237](237-product-buyer-feature-gap-matrix-20261212.md) |
| 238 | rebase/gates-17-19-25-189-20261210-fa58 | c497b373e864 | 18 | 1 | 0 | 0 | 0 | 0 | Not collected | Not reviewed | UNVERIFIED / CONFLICT | [238](238-rebase-gates-17-19-25-189-20261210-fa58.md) |
| 239 | rebind/ledger-1e39edc0-20261206 | aa76c399c745 | 2 | 2 | 0 | 0 | 0 | 0 | Not collected | Not reviewed | NO_ADDITIONAL_VALUE / CONFLICT | [239](239-rebind-ledger-1e39edc0-20261206.md) |
| 240 | release/secure-builder-provenance-8011bc55 | 67b47f162ea4 | 1 | 3 | 0 | 0 | 0 | 0 | Not collected | Not reviewed | UNVERIFIED | [240](240-release-secure-builder-provenance-8011bc55.md) |
| 241 | release/v0.11.62.18-commercial-source-package | a7b972177ecc | 17 | 41 | 0 | 0 | 0 | 0 | Not collected | Not reviewed | UNVERIFIED / HISTORICAL_ONLY | [241](241-release-v0-11-62-18-commercial-source-package.md) |
| 242 | replay/neon-preview-final-20261214 | fe11d0a234e1 | 1 | 3 | 0 | 0 | 0 | 0 | Not collected | Not reviewed | UNVERIFIED | [242](242-replay-neon-preview-final-20261214.md) |
| 243 | replay/supply-chain-main-20261214 | 693e359c47c6 | 46 | 18 | 0 | 0 | 0 | 1 | Not collected | Not reviewed | ALREADY_IN_MAIN / UNVERIFIED | [243](243-replay-supply-chain-main-20261214.md) |
| 244 | section3-remaining-proofs | 2c691db4e1ed | 1 | 2 | 0 | 0 | 1 | 0 | Not collected | Not reviewed | PARTIAL_FEATURE / UNVERIFIED | [244](244-section3-remaining-proofs.md) |

## Feature-level register

| Branch | Finding | Classification | Recommendation |
|---:|---|---|---|
| 231 | Main migration 076 and contact-center service are more defensive/current in inspected blobs. | MAIN_STRONGER | No harvest for inspected delta; remaining paths unverified. |
| 233 | Secure tag-signature workflow/test/docs delta; no run verified. | UNVERIFIED | Dependency review. |
| 234 | DR/backup/PITR/Neon/self-hosted evidence bundle. | HISTORICAL_ONLY / UNVERIFIED | Evidence provenance review. |
| 235 | Migrations 078/079 exact blob matches on main; ledger diff forbidden. | ALREADY_IN_MAIN / CONFLICT | No harvest for confirmed migrations; exclude ledger. |
| 236 | Buyer evidence package create/verify scripts exact blob matches on main. | ALREADY_IN_MAIN | No harvest for confirmed tools. |
| 237 | Single buyer gap-matrix document, no executable code. | NO_ADDITIONAL_VALUE | No product harvest. |
| 238 | Static source/pool/GUC inventory and A7 gate concepts; ledger diff forbidden. | UNVERIFIED / CONFLICT | Redesign review only; exclude ledger. |
| 239 | Ledger-only rebound snapshot. | NO_ADDITIONAL_VALUE / CONFLICT | Do not copy. |
| 240 | Secure builder provenance workflow pins historical source SHA. | UNVERIFIED | Redesign and dependency review. |
| 241 | Historical commercial release automation tied to old tag/release ID. | UNVERIFIED / HISTORICAL_ONLY | Not current release source. |
| 242 | Neon preview workflow with explicit external project/branch identities. | UNVERIFIED | Verify external Neon identities before use. |
| 243 | Supply-chain core migrations/service/test exact blob matches on main; remaining paths unverified. | ALREADY_IN_MAIN / UNVERIFIED | No harvest for confirmed core. |
| 244 | PostgreSQL 18/PostGIS/pgvector Section 3 proof workflow. | PARTIAL_FEATURE / UNVERIFIED | Conditional CI workflow candidate only. |

## Counts and limitations

- Confirmed unique complete product features: 0.
- Confirmed stronger-than-main product implementations: 0.
- Partial test/CI candidate: 1 (branch 244; unverified).
- Confirmed already-in-main implementation clusters: 3 (235, 236, 243).
- Tests: no local tests run; exact-head Actions runs not collected. Test counts are unavailable, not zero failures.
- PR/review, branch consumers, deployment/release/recovery references, commit dates and external dependencies were not exhaustively reviewed.
- Changed-file counts are GitHub compare results. Not all changed blobs on branches 235, 236, 238, 243 were independently compared.
- No branch is deletion-approved.
