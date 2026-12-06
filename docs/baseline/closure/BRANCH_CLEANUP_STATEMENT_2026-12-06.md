# Branch cleanup statement — 2026-12-06

Base: `main` = `1e39edc00411b932975e737a6e41ce6205475ca7`

## What was measured

Every remote head was fetched and compared file-by-file against `main` by blob SHA,
not by commit ancestry alone. 206 heads existed at measurement time.

| Class | Count | Action |
|---|---|---|
| ahead=0 (already contained in main) | 2 | deleted (main itself excluded) |
| docs-only unique files | 15 | deleted — content recoverable from this statement's list |
| code feature (unique files under backend/, mobile/, web/, scripts/, .github/, infra/) | 134 | **kept** |
| 242-ledger / closure statement branches | 45 | **kept** |
| heads of open pull requests | 10 | **kept** |

## Merged / already-contained heads deleted

```
audit/phase-reconciliation-main-20261202
audit/self-hosted-execution-refresh-2026-11-28
audit/source-baseline-2026-11-28
audit/team2-backup-selfhosted-live-closure-20261206
docs/align-commercial-sales-archive-to-current-buyer-evidence-20261124
docs/customer-owned-deliverables-and-commercial-rights-2026-11-17
docs/p0-offhost-backup-recovery-gap-20261130
docs/team2-neon-preview-evidence-refresh-20261206
docs/third-party-license-inventory-2026-11-24
docs/ws00-source-baseline-20261130
docs/ws01-infrastructure-audit-20261130
docs/ws01-neon-ws02-compat-20261130
fix/sbom-inventory-rebind-8046588
fix/self-hosted-attachment-restore-preflight-20261204
release/commercial-sbom-backup-evidence-20261204
```

## Branches retained — pending merge review (code features)

| Branch | Unique files |
|---|---|
| `integration/gis-crm-migration-sequence-20261128` | 44 |
| `chore/disaster-recovery-acceptance-20261201` | 44 |
| `test/dispatcher-map-postgres-browser-e2e-20261127` | 41 |
| `feat/self-hosted-backup-schedule-alerting-20261201` | 41 |
| `work/dispatcher-map-postgis-20261127` | 38 |
| `fix/dispatcher-map-init-order-20261127` | 38 |
| `feat/dispatcher-map-postgis-rendering-20261127` | 37 |
| `bre/closure-20261202` | 37 |
| `feat/gis-signed-rls-query-contract-20261127` | 36 |
| `feat/postgis-tenant-spatial-schema-20261127` | 34 |
| `feat/mobile-deep-signup` | 33 |
| `test/twin-browser-rtl-responsive-20261127` | 32 |
| `fix/i18n-100-remove-obsolete-pricing-2026-11-29` | 31 |
| `feat/digital-twin-gis-command-suite-20261127` | 30 |
| `feat/self-hosted-paired-offhost-backup-20261130` | 29 |
| `integration/contact-center-crm-migration-076-20261128` | 28 |
| `feat/contact-center-crm-supervisor-rtl-visual-2026-11-27` | 28 |
| `feat/mobile-gps-live-trail-20261203` | 27 |
| `feat/mobile-biometric-qr-command-ux-20261204` | 27 |
| `fix/turnkey-schema-owner-reconcile-2026-11-28` | 26 |
| `feat/protected-workflow-environments-20261204` | 23 |
| `feat/contact-center-command-surface-only-20261203` | 21 |
| `fix/android-commercial-release-candidate-20261201` | 20 |
| `feat/turnkey-buyer-delivery-20261127` | 20 |
| `feat/pwa-shell-installation-20261127` | 19 |
| `fix/self-hosted-encrypted-atomic-recovery-20261130` | 17 |
| `feat/self-hosted-open-source-stack-20261127` | 15 |
| `verify/live-postgres-acceptance-ci-2026-11-27` | 14 |
| `hardening/integrated-commercial-gates-20261116` | 14 |
| `fix/android-release-preflight-server-origin-wiring-20261204` | 14 |
| `fix/android-preview-bundled-js-20261202` | 14 |
| `feat/ops-control-rooms-agent-workspace-v1-2026-11-27` | 14 |
| `fix/mobile-sync-auth-expiry-20261129` | 13 |
| `feat/android-commercial-candidate-mainline-20261203` | 13 |
| `feat/buyer-branding-live-web-surface-20261204` | 12 |
| `fix/signed-session-autobind-preview-2026` | 11 |
| `fix/security-mobile-and-release-attestation-20261201` | 11 |
| `fix/security-redteam-tenant-ssrf-20261201` | 10 |
| `chore/internal-cleanup-gaps` | 10 |
| `fix/webhook-idempotency-header-20261128` | 9 |
| `feat/offhost-s3-object-lock-recovery-20261130` | 9 |
| `fix/webhook-dlq-transactional-replay-20261128` | 8 |
| `fix/ui-accessibility-current-main-20261203` | 8 |
| `fix/signed-context-verifier-search-path-20261115` | 8 |
| `fix/sbom-reproducible-inventory-gate-20261204` | 8 |
| `fix/production-release-gates-and-migration-verification-20261116` | 8 |
| `fix/migration-target-identity-and-transaction-hardening` | 8 |
| `fix/migration-target-identity-and-transa` | 8 |
| `ci/enable-webhook-idempotency-postgres-acceptance-20261128` | 8 |
| `maintenance/mobile-sdk58-security-remediation-2026-11-11` | 7 |
| `fix/ui-accessibility-main-2026-11-28` | 7 |
| `fix/runtime-postgres-tls-proof-2026-11-21` | 7 |
| `fix/isolated-neon-primary-080-acceptance-20261204` | 7 |
| `fix/work-order-isolation-b2-restore-20261203` | 6 |
| `fix/s3-s5-acceptance-main-560d-20261204` | 6 |
| `fix/s3-s5-acceptance-current-main-20261204` | 6 |
| `fix/a11y-browser-audit-violations-2026-11-30` | 6 |
| `feat/webhook-dlq-admin-20261128` | 6 |
| `feat/s10-buyer-branding-public-read-model-20261204` | 6 |
| `fix/signed-tenant-503-diagnostics-20261203` | 5 |

## Branches retained — 242-item ledger statements

- \`feat/section4-backup-dr-closure-20261205\`
- \`docs/ws00-refresh-current-main-20261201\`
- \`fix/security-tenant-pool-definer-isolation-20261201\`
- \`fix/i18n-100-no-legacy-pricing-2026-11-29\`
- \`integrate/commercial-closeout-2026-11-11\`
- \`integrate/commercial-closeout-final-2026-11-11\`
- \`fix/bootstrap-runtime-role-separation-2026-11-11\`
- \`release/v0.11.62.18-commercial-source-package\`
- \`docs/customer-trust-pack-v0.11.62.18-2026-11-18\`
- \`docs/full-site-closeout-live-evidence-2026-11-23\`
- \`opscore/stage7-stage8-20261202\`
- \`docs/ws00-section1-closeout-20261201\`
- \`close/s3-s5-postgres-docker-acceptance-20261204\`
- \`fix/read-only-migration-ledger-attestation-2026-11-12\`
- \`docs/section1-ledger-refresh-main-594d-20261204\`
- \`docs/section1-ledger-refresh-main-ad258-20261204\`
- \`docs/section1-ledger-refresh-main-560d-20261204\`
- \`fix/section8-item138-attachment-legal-holds-rls-20261205\`
- \`docs/commercial-closure-live-revalidation-20261116\`
- \`docs/unified-242-rebind-bc57deb-20261205\`
- \`fix/postgres-autopilot-schema-20261113\`
- \`docs/ws00-finalized-refresh-20261201\`
- \`audit/unified-242-revalidation-fb8c8e0-2026-12-05\`
- \`chore/ws01-close-7-8-10-20261202\`
- \`docs/reconcile-242-closure-20261202\`
- \`feat/section8-operational-closure-20261205\`
- \`docs/reconcile-sections-4-5-ledger-2026-12-05\`
- \`fix/migration-071-078-forward-repair-20261203\`
- \`closeout/reconcile-production-run-45116314003-20261123\`
- \`docs/current-commercial-evidence-refresh-20261130\`
- \`docs/section1-ledger-refresh-20261204\`
- \`docs/commercial-hold-truth-reconciliation\`
- \`docs/ledger-close-item-52-backup-empty-boundary-20261130\`
- \`docs/section1-postmerge-open-pr-reconciliation-20261205\`
- \`feat/migration-chain-self-sufficiency-20261206\`
- \`feat/team5-evidence-refresh-ledger-20261206\`
- \`rebind/ledger-1e39edc0-20261206\`
- \`section3-remaining-proofs\`
- \`audit/revalidate-242-current-main-20261204\`
- \`audit/section-6-gis-revalidation-2026-12-05\`
- \`chore/ledger-rebind-1591ea88\`
- \`feat/close-partials-b2-preview-20261206\`
- \`feat/section5-self-hosted-closure-20261205\`
- \`feat/section7-8-closure-20261205\`
- \`security/section-2-evidence-20261206\`

## Branches retained — open PR heads

- \`security/section-2-closure-2026-12-05\`
- \`closure/sections-2-3-reconcile-2026-12-05\`
- \`docs/unified-242-rebind-0257d685-20261205\`
- \`docs/team2-neon-preview-evidence-refresh-20261206-v2\`
- \`fix/team5-post-715-evidence-integrity\`
- \`security/team1-transaction-only\`
- \`fix/acceptance-http-startup-bounded-2026-12-06\`
- \`integration/section2-evidence-port-20261206\`
- \`section3-closure\`
- \`security/team1-central-review-20261205\`

## Not done here

No branch was deleted unless its files were proven identical to `main` or it was docs-only.
`main` was never written to. No pull request was merged or closed.
