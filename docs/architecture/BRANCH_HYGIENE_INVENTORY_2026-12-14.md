# Branch hygiene inventory — 2026-12-14
## Policy
- Delete only branches with **zero commits ahead of main** (fully merged / identical).
- Do **not** mass-delete branches that still have unique commits until feature harvest proves no UNIQUE_FEATURE remains.

## Reported deleted this session (13; deletion-safety evidence still required)
- `ci/audit-acceptance-main-99f0b6e4`
- `closure/blocked-22-three-team-assignment-20261212`
- `closure/owner-inputs-current-main-20261212`
- `closure/team-3-blocked-mobile-buyer-118-242`
- `closure/team1-dr-current-main-acceptance-v2-20261212`
- `closure/team1-main-reconciled-20261212`
- `docs/sections-4-5-13-closure-20261210`
- `feat/dispatcher-live-trails-provider-readiness-20261212`
- `feat/supply-chain-ledger-rebased-20261213`
- `fix/a11y-2defects-20261210`
- `fix/item15-pg-error-listener-20261213`
- `fix/ledger-rebind-25-items-20261212`
- `fix/license-regex-redos-20261213`

**Evidence gap:** this inventory does not yet attach each deleted branch's original head SHA, merge-base SHA, or a verified zero-ahead comparison against the exact `main` head used at deletion time. Treat the 13 deletions as reported operations, not independently certified safe deletions, until that per-branch provenance is recovered. The 251 current `archive/harvest/*` tags do not by themselves prove these 13 deleted refs were archived.

**Count reconciliation required:** this cleanup snapshot says 250 branches remained ahead of main, while the separate harvest inventory records 251 remote heads and 251 archive tags. The snapshot times/branch sets have not yet been reconciled. Do not add these counts together or assert a single total until the original refs and timestamps are recovered.

## Still ahead of main at classification time: **250** branches

### Highest unique-commit counts (review queue, not deleted)
| Unique commits | Branch |
|---:|---|
| 117 | `feat/global-supply-warehouse-customer-marketplace-20261213` |
| 109 | `fix/i18n-100-no-legacy-pricing-2026-11-29` |
| 90 | `feat/turnkey-buyer-delivery-20261127` |
| 81 | `fix/turnkey-schema-owner-reconcile-2026-11-28` |
| 76 | `hardening/integrated-commercial-gates-20261116` |
| 73 | `integration/contact-center-crm-migration-076-20261128` |
| 71 | `fix/self-hosted-encrypted-atomic-recovery-20261130` |
| 65 | `feat/opscore-enterprise-complete-20261212` |
| 52 | `fix/bootstrap-runtime-role-separation-2026-11-11` |
| 47 | `fix/migration-target-identity-and-transaction-hardening` |
| 43 | `closure/items-80-89-91-current-main-revalidation-20261212` |
| 43 | `fix/item64-sigkill-race-20261212` |
| 42 | `closure/team-1-final-20261212` |
| 41 | `release/v0.11.62.18-commercial-source-package` |
| 36 | `fix/gates-17-19-25-189-20261210` |
| 35 | `docs/closure-report-refresh-after-854-20261211` |
| 35 | `docs/customer-trust-pack-v0.11.62.18-2026-11-18` |
| 34 | `governance/ledger-main-pointer-after-868-20261211` |
| 32 | `docs/full-site-closeout-live-evidence-2026-11-23` |
| 32 | `opscore/stage7-stage8-20261202` |
| 29 | `docs/ws00-section1-closeout-20261201` |
| 28 | `fix/signed-session-autobind-preview-2026` |
| 28 | `verify/live-postgres-acceptance-ci-2026-11-27` |
| 25 | `fix/codeql-nonpassword-hash-dispositions-20261210` |
| 22 | `closure/team1-final-evidence-rebind-20261212` |
| 20 | `fix/neon-migration-target-identity-guard-20261115` |
| 19 | `closure/team1-main-rebased-20261212` |
| 18 | `fix/read-only-migration-ledger-attestation-2026-11-12` |
| 18 | `replay/supply-chain-main-20261214` |
| 16 | `fix/neon-preview-empty-http-db-20261214` |
| 15 | `closure/team1-partial-items-rebased-20261212` |
| 14 | `closure/team1-partial-items-rebased-20261212b` |
| 13 | `closure/team1-partial-items-main-20261212` |
| 13 | `fix/codeql-coordinate-redaction-and-source-dispositions-20261210` |
| 13 | `fix/codeql-source-suppression-query-20261210` |
| 13 | `fix/owner-approval-retry-after-session-failure` |
| 12 | `feat/financial-portfolio-report-20261212` |
| 12 | `fix/production-release-gates-and-migration-verification-20261116` |
| 12 | `fix/signed-context-verifier-search-path-20261115` |
| 11 | `audit/ledger-integrity-final-projection-20261214` |

### SBOM retention
- Keep `docs/sbom/opscore-v0.11.62.cyclonedx.json` and current-generation results.
- SHA-pinned historical SBOMs retained as release evidence unless a newer regeneration replaces them in a dedicated release job.

### Workflow preservation outcome
- The initial removal proposal for `apply-production-migration-068`, `enable-preview-proof-flag`, `redeploy-preview`, and `closure-evidence-2026-12-11` was reversed after live tests and operational-use review.
- All four workflows are preserved in the PR branch. Workflow 068 is a read-only verifier required by its regression contract; the preview proof flag is referenced by Team 5 governance tests; the other two preserve evidence-generation and controlled Preview redeploy capability.

### Historical evidence preservation outcome
- The initial proposal to remove `*.log`, `*.out`, and `*.stderr` files under `docs/closure`, `docs/verification`, and `evidence-pack` was withdrawn.
- All 33 deleted historical evidence/log paths were restored from their original Git blobs. No historical payload was regenerated.
- This PR now adds only this inventory document; it deletes no workflow or evidence file.
