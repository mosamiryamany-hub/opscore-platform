<!-- measured=2026-12-14 base_main=a12941a2b7d069f9de8f760b95451c0c6367e801 branches=251 -->
# Branch Harvest — Master Inventory

**Base main:** `a12941a2b7d069f9de8f760b95451c0c6367e801`  
**Branches inventoried:** 251 (remote heads excluding `main`)  
**Total unique commits across all branches:** 2213  
**Commits already absorbed (patch-id):** 75

## Method

Every branch was measured with scripted git against `origin/main`:

| Measure | Command |
|---|---|
| unique commits | `git rev-list --count origin/main..<head>` |
| absorbed commits | `git cherry origin/main <head>` (patch-id equivalence) |
| merge base | `git merge-base origin/main <head>` |
| file deltas | `git diff --name-status <base>..<head>` |

## Tier distribution

| Tier | Criteria | Branches |
|---|---|---|
| P0 | >=60 unique commits | 8 |
| P1 | 20–59 | 18 |
| P2 | 5–19 | 69 |
| P3 | 1–4 | 156 |
| ZERO | 0 | 0 |

## Decision distribution

| Decision | Branches |
|---|---|
| `UNEXAMINED_UNIQUE_WORK` | 194 |
| `ALREADY_ABSORBED_PATCH_ID` | 41 |
| `PARTIALLY_ABSORBED` | 16 |

## Full per-branch table

| Branch | Head SHA | Unique | Absorbed | Files | +/− | Tier | Decision | PR |
|---|---|---|---|---|---|---|---|---|
| `feat/global-supply-warehouse-customer-marketplace-20261213` | `5b518fc13346` | 117 | 0 | 43 | +4523/-17 26 0 0 | P0 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/i18n-100-no-legacy-pricing-2026-11-29` | `93fe07001071` | 109 | 7 | 48 | +888/-0 43 5 0 | P0 | PARTIALLY_ABSORBED |  |
| `feat/turnkey-buyer-delivery-20261127` | `a894e87e9dce` | 90 | 3 | 22 | +733/-9 13 0 0 | P0 | PARTIALLY_ABSORBED |  |
| `fix/turnkey-schema-owner-reconcile-2026-11-28` | `494f51b780e6` | 81 | 3 | 28 | +1243/-12 16 0 0 | P0 | PARTIALLY_ABSORBED |  |
| `hardening/integrated-commercial-gates-20261116` | `b52f82d29a2c` | 76 | 2 | 14 | +706/-5 8 1 0 | P0 | PARTIALLY_ABSORBED |  |
| `integration/contact-center-crm-migration-076-20261128` | `0de5f2534aa5` | 73 | 3 | 29 | +1745/-8 21 0 0 | P0 | PARTIALLY_ABSORBED |  |
| `fix/self-hosted-encrypted-atomic-recovery-20261130` | `859df5761379` | 71 | 0 | 25 | +2296/-5 20 0 0 | P0 | UNEXAMINED_UNIQUE_WORK |  |
| `feat/opscore-enterprise-complete-20261212` | `b95c30a6a458` | 65 | 0 | 27 | +845/-14 13 0 0 | P0 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/bootstrap-runtime-role-separation-2026-11-11` | `0f8f4fcd02eb` | 52 | 2 | 24 | +630/-2 21 1 0 | P1 | PARTIALLY_ABSORBED |  |
| `fix/migration-target-identity-and-transaction-hardening` | `90c63b805bd5` | 47 | 0 | 8 | +1151/-6 2 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/items-80-89-91-current-main-revalidation-20261212` | `2df4de0f1c86` | 43 | 0 | 17 | +588/-2 15 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/item64-sigkill-race-20261212` | `24dfb2405e96` | 43 | 0 | 14 | +917/-8 6 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team-1-final-20261212` | `16b7044ad4fd` | 42 | 0 | 13 | +896/-8 5 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `release/v0.11.62.18-commercial-source-package` | `a7b972177ecc` | 41 | 1 | 17 | +629/-4 13 0 0 | P1 | PARTIALLY_ABSORBED |  |
| `fix/gates-17-19-25-189-20261210` | `a5d0c25e8320` | 36 | 0 | 16 | +772/-9 7 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `docs/closure-report-refresh-after-854-20261211` | `cf0b61fc0a8f` | 35 | 0 | 9 | +176/-0 9 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `docs/customer-trust-pack-v0.11.62.18-2026-11-18` | `30e27140cb86` | 35 | 1 | 18 | +755/-5 13 0 0 | P1 | PARTIALLY_ABSORBED |  |
| `governance/ledger-main-pointer-after-868-20261211` | `eec317f9cadb` | 34 | 0 | 9 | +461/-2 7 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `docs/full-site-closeout-live-evidence-2026-11-23` | `44be1cb3091e` | 32 | 0 | 4 | +222/-0 4 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `opscore/stage7-stage8-20261202` | `97bcae33dd24` | 32 | 0 | 55 | +5289/-22 33 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `docs/ws00-section1-closeout-20261201` | `6bd84758655b` | 29 | 1 | 9 | +4062/-9 0 0 0 | P1 | PARTIALLY_ABSORBED |  |
| `fix/signed-session-autobind-preview-2026` | `c21a141e257d` | 28 | 0 | 11 | +822/-1 10 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `verify/live-postgres-acceptance-ci-2026-11-27` | `df6fed107000` | 28 | 0 | 14 | +907/-5 9 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/codeql-nonpassword-hash-dispositions-20261210` | `a60176955afe` | 25 | 0 | 11 | +100/-0 11 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team1-final-evidence-rebind-20261212` | `443222f1e6d2` | 22 | 0 | 5 | +558/-2 3 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/neon-migration-target-identity-guard-20261115` | `ffc5ad3f0998` | 20 | 0 | 3 | +455/-1 2 0 0 | P1 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team1-main-rebased-20261212` | `7ab4be232dc3` | 19 | 0 | 13 | +910/-8 5 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/read-only-migration-ledger-attestation-2026-11-12` | `f6fd8be439cd` | 18 | 4 | 9 | +474/-2 7 0 0 | P2 | PARTIALLY_ABSORBED |  |
| `replay/supply-chain-main-20261214` | `693e359c47c6` | 18 | 0 | 46 | +4305/-17 29 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/neon-preview-empty-http-db-20261214` | `5aa56d034e77` | 16 | 0 | 6 | +148/-2 4 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team1-partial-items-rebased-20261212` | `7a9cfbb21c65` | 15 | 0 | 13 | +908/-8 5 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team1-partial-items-rebased-20261212b` | `e444c088f779` | 14 | 0 | 13 | +910/-8 5 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team1-partial-items-main-20261212` | `4cdaa42d4c79` | 13 | 0 | 13 | +896/-8 5 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/codeql-coordinate-redaction-and-source-dispositions-20261210` | `44411357b61e` | 13 | 0 | 13 | +179/-1 12 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/codeql-source-suppression-query-20261210` | `90d9674b8570` | 13 | 0 | 4 | +115/-1 3 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/owner-approval-retry-after-session-failure` | `98eb58e58bbd` | 13 | 0 | 6 | +82/-0 6 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `feat/financial-portfolio-report-20261212` | `a88f2f458ae8` | 12 | 0 | 4 | +245/-2 2 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/production-release-gates-and-migration-verification-20261116` | `67ce5083b2bc` | 12 | 0 | 8 | +301/-2 5 1 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/signed-context-verifier-search-path-20261115` | `561cbe9be4d2` | 12 | 0 | 8 | +770/-6 2 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `audit/ledger-integrity-final-projection-20261214` | `73ed06bfa11e` | 11 | 0 | 3 | +784/-0 3 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `docs/commercial-closure-live-revalidation-20261116` | `8a7fa5314ac3` | 11 | 0 | 2 | +337/-1 1 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/s10-buyer-branding-current-main-20261204` | `502f6027423b` | 11 | 0 | 6 | +209/-5 1 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/sbom-license-inventory-current-20261129` | `b5d6ea8d96ab` | 11 | 0 | 4 | +329/-1 3 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team-2-final-20261212` | `ab3903785a4c` | 10 | 0 | 7 | +332/-2 5 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `feat/contact-center-first-response-sla-20261212` | `268f3d405499` | 10 | 0 | 4 | +102/-1 3 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/tenant-scoped-branding-20261211` | `f36306ba19d1` | 10 | 0 | 6 | +65/-0 6 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/ui-accessibility-current-main-20261203` | `e2cfbb7c34e4` | 10 | 2 | 8 | +156/-2 6 0 0 | P2 | PARTIALLY_ABSORBED |  |
| `audit/ledger-integrity-reconciliation-final-20261214` | `172ef331bad9` | 9 | 0 | 2 | +751/-0 2 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/item-193-licence-metadata` | `8dbd54df01cd` | 9 | 0 | 9 | +118/-0 9 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/owner-approval-retry-rebased-20261213` | `2eb499073734` | 9 | 0 | 7 | +93/-0 7 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/postgres-env-ca-file-20261211` | `09a5cce9c29d` | 9 | 0 | 3 | +70/-1 2 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `audit/ledger-integrity-reclassification-97648d8-20261214` | `3a48d6192007` | 8 | 0 | 2 | +746/-0 2 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/items-82-86-118-119-evidence` | `99e6a51ff992` | 8 | 0 | 11 | +341/-2 9 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/isolated-neon-primary-080-acceptance-20261204` | `00095a6492d3` | 8 | 0 | 7 | +470/-3 4 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/postgres-autopilot-schema-20261113` | `4dcd3d172598` | 8 | 0 | 4 | +348/-2 2 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/release-proof-i18n-display-main-20261208` | `03f3f5bf51e2` | 8 | 0 | 4 | +29/-0 4 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `governance/closure-artifacts-main-rebind-20261211` | `a1019847235d` | 8 | 0 | 7 | +142/-7 0 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `acceptance/restore-ownership-48-20261211` | `4084909bca5d` | 7 | 0 | 2 | +281/-2 0 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure-owner-inputs-20261211` | `ad8f95fffcc6` | 7 | 0 | 1 | +41/-1 0 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team-1-blocked-backup-recovery-20261211` | `08cc0d1d16d4` | 7 | 0 | 109 | +7000/-108 1 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `docs/close-item-205-ledger-20261214` | `e8bdbdf94f53` | 7 | 0 | 4 | +144/-0 4 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/s3-s5-acceptance-current-main-20261204` | `6b6c50800eae` | 7 | 0 | 7 | +257/-3 4 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/team3-native-touch-target-audit-20261211` | `a18a850cf09a` | 7 | 0 | 8 | +245/-0 8 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `team-1/blocked-backup-recovery-closure` | `08cc0d1d16d4` | 7 | 0 | 109 | +7000/-108 1 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `team-4/release-legal-verification-closure` | `8356e542cb59` | 7 | 0 | 0 | +0/-0 0 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/rebind-mobile-selfhosted-ledger-20261212` | `f085097248e1` | 6 | 0 | 3 | +120/-0 3 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/items-89-91-exact-main-acceptance-20261212` | `5dc70dd68988` | 6 | 0 | 3 | +219/-0 3 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/items-89-91-fault-stress-acceptance-20261212` | `8ab530439e22` | 6 | 0 | 1 | +108/-0 1 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/rebind-main-pointer-after-834-20261210` | `8e699e91817c` | 6 | 0 | 3 | +106/-1 2 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `docs/team2-neon-preview-evidence-refresh-20261206-v2` | `d2e04e97d94c` | 6 | 0 | 1 | +13/-0 1 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `feat/mcp-contact-center-readonly-tools-20261213` | `0710d231033e` | 6 | 0 | 3 | +81/-1 2 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `feat/postgres-large-data-deadlock-gate` | `fa5319bba20a` | 6 | 0 | 12 | +802/-1 11 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/item111-map-audit-private-cache-20261210` | `73e60cedf9a9` | 6 | 0 | 4 | +111/-0 4 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/main-push-postgres-acceptance-20261213` | `1e0105d9b68d` | 6 | 0 | 4 | +23/-0 4 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/neon-preview-acceptance-target-20261213` | `953c39b9fc14` | 6 | 0 | 3 | +41/-0 3 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/team5-token-permission-partial-evidence-20261208` | `0beacacefe3a` | 6 | 0 | 4 | +24/-0 4 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `port/team5-signed-buyer-evidence-v3-20261208` | `02b373d5f3fb` | 6 | 0 | 10 | +322/-1 9 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/ws01-close-7-8-10-20261202` | `13c45a6cc894` | 5 | 0 | 10 | +32804/-3 7 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/current-main-restore-fault-acceptance-20261213` | `08ddb83a1d96` | 5 | 0 | 3 | +219/-0 3 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/direct-close-63-blocked-three-teams-20261211` | `64630289a369` | 5 | 0 | 1 | +120/-1 0 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/ledger-close-80-89-91-20261213` | `19325b24be28` | 5 | 0 | 4 | +60/-1 3 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team-1-database-recovery` | `e970d74feff1` | 5 | 0 | 19 | +1368/-11 8 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team-3-mobile-deployment` | `f4a908c9c12b` | 5 | 1 | 25 | +2605/-19 6 0 0 | P2 | PARTIALLY_ABSORBED |  |
| `closure/team-4-security-compliance` | `f02809ed5b3c` | 5 | 0 | 5 | +381/-5 0 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team1-main-evidence-reconciled-27796-20261212` | `91e878791ebe` | 5 | 0 | 3 | +150/-0 3 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team1-partials-after-pr948-20261212` | `220916aa2a77` | 5 | 0 | 5 | +339/-2 3 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `evidence/pg18-ledger-reconcile-20261211` | `4fdeab1dc51b` | 5 | 0 | 2 | +23/-0 2 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/a11y-browser-audit-violations-2026-11-30` | `50fa767cf058` | 5 | 0 | 6 | +108/-1 5 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/closure-ledger-consistency-20261210` | `ead8f05fe2cd` | 5 | 0 | 5 | +27/-0 5 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/codeql-inline-dispositions-on-main-20261210` | `868e8c6fbdf9` | 5 | 0 | 4 | +75/-1 3 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/items-26-41-privilege-and-fk-index-20261210` | `b9d85f8a24e8` | 5 | 0 | 10 | +706/-9 1 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/items-26-41-privilege-and-fk-indexes-20261210` | `b9d85f8a24e8` | 5 | 0 | 10 | +706/-9 1 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/neon-preview-acceptance-rebased-20261213` | `9d5794a66e93` | 5 | 0 | 2 | +13/-0 2 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/sbom-inventory-squash-stable-compare-20261204` | `0c29776b63dd` | 5 | 0 | 5 | +124/-1 4 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `governance/reconcile-ledger-team2-team3-20261211` | `ee32822c200b` | 5 | 0 | 2 | +138/-0 2 0 0 | P2 | UNEXAMINED_UNIQUE_WORK |  |
| `audit/blocked-acceptance-20261211` | `152bf84a247b` | 4 | 0 | 3 | +194/-3 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `ci/container-vuln-scan-195-20261211` | `e369954dfec2` | 4 | 0 | 2 | +176/-2 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure-container-scan-20261211` | `827c35ea0bee` | 4 | 0 | 4 | +172/-2 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure-dast-perm-20261211` | `e247e2784dca` | 4 | 1 | 1 | +1/-0 1 0 0 | P3 | PARTIALLY_ABSORBED |  |
| `closure/direct-close-29-partial-20261211` | `bbce7f43917a` | 4 | 0 | 1 | +62/-1 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/item-195-container-vulnerabilities` | `f17a149a0597` | 4 | 0 | 3 | +99/-0 3 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/rebind-partial-inrepo-evidence-20261212` | `69cfc744be14` | 4 | 0 | 2 | +121/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team-3-final-20261212` | `c4a67ee1b6d3` | 4 | 0 | 7 | +277/-4 3 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team-3-integrations-governance-final-20261212` | `f3e710a4aaad` | 4 | 0 | 4 | +221/-4 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team-4-container-hardening` | `82e24ddf2e26` | 4 | 0 | 3 | +46/-1 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team1-dr-current-main-acceptance-20261212` | `00eb99782cb6` | 4 | 1 | 2 | +11/-0 2 0 0 | P3 | PARTIALLY_ABSORBED |  |
| `closure/team1-ledger-json-rebind-20261212` | `eef2e16c63d2` | 4 | 0 | 2 | +61/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `feat/enterprise-997-owner-approval-login` | `6ad91557a796` | 4 | 0 | 3 | +573/-2 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `feat/mcp-contact-center-readonly-rebased-20261213` | `4020598c4945` | 4 | 0 | 4 | +82/-1 3 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/ci-neon-demo-explicit-approval` | `51d6350ea0a2` | 4 | 0 | 3 | +90/-1 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/demo-neon-dispatch-target-20261213` | `ba5a1b00bbf5` | 4 | 0 | 2 | +19/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/demo-neon-workflow-explicit-mutation-20261203` | `63a055a05be3` | 4 | 0 | 2 | +89/-1 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/gis-trail-timestamp-validation-20261212` | `9e0acfd41f13` | 4 | 0 | 2 | +5/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/item111-map-audit-private-cache-rebased-20261210` | `0f0f929b5883` | 4 | 0 | 4 | +111/-0 4 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/item64-sigkill-race-isolated-20261212` | `14e44b6d46cc` | 4 | 0 | 3 | +96/-0 3 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/live-buyer-release-evidence-2026-11-20` | `6dcdf6a3b3b7` | 4 | 0 | 4 | +76/-0 4 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/migration-071-078-forward-repair-20261203` | `ad6287a64aca` | 4 | 0 | 6 | +384/-1 5 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/mobile-dependency-gate-current-lockfile-20261214` | `dd6b717589cb` | 4 | 0 | 3 | +10/-0 3 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/neon-preview-auth-bootstrap-20261213` | `3fbcc6d99adb` | 4 | 0 | 4 | +161/-2 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/release-attestation-explicit-fail-closed-20261130` | `e570865bc74b` | 4 | 0 | 2 | +24/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `acceptance/revalidate-docker-224-225-20261211` | `0b696e7f3bec` | 3 | 0 | 2 | +32/-2 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `audit/blocked-acceptance-20261211-r2` | `02c65a8df778` | 3 | 0 | 3 | +194/-3 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `audit/unified-enterprise-baseline-20261214` | `547766f7d568` | 3 | 0 | 11 | +845/-11 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/main-hygiene-deep-clean-20261214` | `49cf5bb1bc39` | 3 | 0 | 30 | +101/-1 12 17 0 | P3 | UNEXAMINED_UNIQUE_WORK | #1034 |
| `closure/close-5-partials-main-evidence-20261212` | `ee57e8cc8e1c` | 3 | 0 | 3 | +126/-1 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/final-blocked-22-live-status-20261212` | `1dbe5d7c3274` | 3 | 0 | 3 | +129/-1 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/item189-grafana-runtime-20261210` | `45171405945e` | 3 | 0 | 3 | +145/-1 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/ledger-53-54-current-main-20261212` | `a27357b57f95` | 3 | 0 | 2 | +52/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/ledger-close-191-167-193-196` | `3b5160c2072a` | 3 | 0 | 7 | +154/-1 6 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/ledger-current-main-evidence-20261212` | `4b7bbe7439ff` | 3 | 0 | 3 | +232/-1 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/partial-items-111-116-124-evidence-20261210` | `cc032e6d54ea` | 3 | 0 | 3 | +71/-1 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/reassign-blocked-87-96-team4-selfhosted-20261212` | `7e020afbc876` | 3 | 0 | 1 | +66/-1 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/registry-atomic-20261212` | `54efff6d8a29` | 3 | 0 | 3 | +388/-0 3 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team-3-blocked-mobile-buyer-20261211` | `669bcdbc7e5e` | 3 | 0 | 18 | +1663/-18 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `docs/close-webhook-contract-items-20261211` | `1e5390981b20` | 3 | 0 | 2 | +95/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `feat/digital-twin-snapshot-freshness-20261212` | `f2e76e082ebc` | 3 | 0 | 2 | +16/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `feat/enterprise-provider-readiness-contracts-20261212` | `53a194756ef0` | 3 | 0 | 2 | +97/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/candidate-evidence-storage-and-env-restore-2026-11-19` | `8db75f0951fd` | 3 | 0 | 3 | +171/-2 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/evidence-owner-url-env` | `9489722485ab` | 3 | 1 | 1 | +1/-0 1 0 0 | P3 | PARTIALLY_ABSORBED |  |
| `fix/item60-64-main-rebase-20261212` | `50a1c36ddec2` | 3 | 0 | 3 | +96/-0 3 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/license-filename-regex-redos-main-20261212` | `fad9740a293b` | 3 | 0 | 3 | +65/-1 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/postgres-env-ca-file-20261211-r2` | `c67988c245e7` | 3 | 0 | 3 | +70/-1 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/postgres-env-ca-file-20261211-r3` | `6abaeab2fa8d` | 3 | 0 | 3 | +70/-1 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/production-hold-staged-gate-20261115` | `32f2e3589591` | 3 | 0 | 2 | +22/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/production-work-order-isolation-probe-guardrails-20261203` | `d6a59cf64dbc` | 3 | 0 | 2 | +10/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/release-attestation-proof-fields-20261203` | `4408d5a6b7ab` | 3 | 0 | 2 | +126/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/runtime-postgres-tls-proof-2026-11-21` | `e6c9bfd7aebe` | 3 | 0 | 7 | +198/-0 7 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/work-order-isolation-b2-restore-20261203` | `5c75b6cbc772` | 3 | 0 | 6 | +129/-0 6 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `release/secure-builder-provenance-8011bc55` | `67b47f162ea4` | 3 | 0 | 1 | +150/-0 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `replay/neon-preview-final-20261214` | `fe11d0a234e1` | 3 | 0 | 1 | +12/-0 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `security/strict-github-oidc-host-allowlist-2026-11-13` | `5f769eb2a096` | 3 | 0 | 3 | +5/-0 3 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `team-1/security-database-closure-main-20261211` | `4880f9320c63` | 3 | 0 | 9 | +363/-7 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/closure-ledger-main-rebind-3adf6cf-20261214` | `b40b4583ddf1` | 2 | 0 | 2 | +3/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/closure-ledger-post-848-pointer-20261210` | `c738fddf225c` | 2 | 0 | 2 | +9/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/ledger-main-pointer-rebind-20261213` | `e3d481d1b820` | 2 | 0 | 2 | +10/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/ledger-main-pointer-rebind-b1d2c2a` | `08de7c095f73` | 2 | 0 | 2 | +11/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/ledger-rebind-after-813-20261210` | `0995992775f4` | 2 | 0 | 2 | +35/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/map-csp-contract-main-followup-20261114` | `9188379f71cf` | 2 | 0 | 2 | +29/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/rebind-ledger-main-after-831-20261210` | `1092746bf5c1` | 2 | 0 | 2 | +36/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/revalidate-items-29-on-main-20261210` | `7a6493390466` | 2 | 0 | 2 | +115/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/item60-snapshot-id-evidence-20261212` | `519836bc44bb` | 2 | 0 | 2 | +39/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/ledger-82-86-118-127` | `58778e927341` | 2 | 0 | 7 | +162/-0 7 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team-4-final-20261212` | `a1420fd85e20` | 2 | 0 | 9 | +221/-2 7 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team1-evidence-rebind-20261212` | `2990c9b0e945` | 2 | 0 | 2 | +55/-1 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team1-snapshot-id-binding-20261212` | `dcebb15855d6` | 2 | 0 | 2 | +72/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `docs/rebind-ledger-after-871-20261211` | `5e864ef9b0aa` | 2 | 0 | 2 | +39/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `feat/restore-owner-acl-proof` | `63cb047c9855` | 2 | 1 | 13 | +381/-1 12 0 0 | P3 | PARTIALLY_ABSORBED |  |
| `fix/acceptance-neon-branch-binding-20261204` | `ba3e1cff9996` | 2 | 0 | 2 | +14/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/b2-acceptance-versioning-and-licenses-redos-20261212` | `d9bc8a05edc4` | 2 | 0 | 3 | +75/-1 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/ci-base-ref-for-closure-inventory-20261210` | `72b2e15924c8` | 2 | 0 | 2 | +4/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/closure-forward-repair-sbom` | `53759e2f3052` | 2 | 0 | 4 | +546/-0 4 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/closure-ledger-main-pointer-20261210` | `8c825d729b40` | 2 | 0 | 2 | +14/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/closure-ledger-pointer-main-272ec40-20261210` | `fe0b2f2e890b` | 2 | 0 | 2 | +14/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/closure-prod-migration-20261211` | `de484f8c452b` | 2 | 0 | 3 | +57/-1 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/closure-testing-evidence-20261211` | `f921c737082a` | 2 | 0 | 2 | +102/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/explicit-telephony-buyer-residual-2026-11-26` | `06777a927b24` | 2 | 0 | 2 | +10/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/item196-codeql-sarif-upload-20261211` | `df91e5f73f1b` | 2 | 0 | 0 | +0/-0 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/neon-pitr-sequential-branch-capacity` | `3076045a029d` | 2 | 0 | 2 | +107/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/neon-preview-acceptance-target-main-20261213` | `38e4893de84c` | 2 | 0 | 2 | +13/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/neon-recovery-one-slot-rebased-20261129` | `3076045a029d` | 2 | 0 | 2 | +107/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/production-database-url-fail-closed-20261113` | `96171518b496` | 2 | 0 | 2 | +99/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/sync-242-ledger-markdown` | `a29437ed122d` | 2 | 0 | 5 | +296/-2 3 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/team3-notification-tenant-matrix-20261211` | `9b1a4e1457f0` | 2 | 0 | 1 | +54/-0 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/team5-post-715-evidence-integrity` | `9e2e5c0ba4d2` | 2 | 0 | 12 | +393/-1 11 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `governance/ledger-pointer-after-852-20261211` | `955c4f85fd73` | 2 | 0 | 2 | +5/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `governance/ledger-pointer-after-854-20261211` | `b7f6e7299dc9` | 2 | 0 | 2 | +5/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `rebind/ledger-1e39edc0-20261206` | `aa76c399c745` | 2 | 0 | 2 | +3353/-2 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `section3-remaining-proofs` | `2c691db4e1ed` | 2 | 0 | 1 | +207/-1 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `team-1/security-database-closure` | `ee2247e69abd` | 2 | 0 | 7 | +270/-7 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `test/item53-54-postgres18-archive-acceptance-20261212` | `85a10ff70918` | 2 | 0 | 2 | +116/-2 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/closure-gates-38-40-229-20261210` | `a24acc7ebb3f` | 1 | 0 | 6 | +490/-6 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/internal-cleanup-gaps` | `db6afc53b4ca` | 1 | 0 | 10 | +416/-1 8 1 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `chore/ledger-rebind-048d5ffe` | `8180d32bca7c` | 1 | 1 | 2 | +10/-0 2 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `chore/wave2-evidence-workflow-branch-hygiene-20261214` | `f54b08cb40f0` | 1 | 0 | 38 | +76/-1 0 37 0 | P3 | UNEXAMINED_UNIQUE_WORK | #1035 |
| `ci/mobile-mainline-platform-builds-20261214` | `24b20dd49166` | 1 | 0 | 2 | +130/-1 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK | #1032 |
| `ci/run-observability-runtime-evidence-main-sync-20261210` | `c61a1d0f5c51` | 1 | 1 | 1 | +8/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `ci/run-observability-runtime-evidence-on-main-20261210` | `efd81e19a34a` | 1 | 1 | 1 | +8/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure-dast-20261211` | `1560b9ece967` | 1 | 1 | 3 | +95/-3 0 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure-dast-fix-20261211` | `89ff3acc789e` | 1 | 1 | 1 | +11/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure-docker-restore-items-20261211` | `0aed7246d96a` | 1 | 1 | 2 | +70/-0 2 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure/final-blocked-22-item-205-evidence` | `e83ceea8d680` | 1 | 1 | 7 | +4063/-3 4 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure/final-blocked-22-single-team` | `34795bcd4e17` | 1 | 1 | 1 | +18/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure/item-109-111-external-map-default` | `eccd3a8c270a` | 1 | 1 | 7 | +141/-1 6 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure/ledger-close-109-111` | `b4244d3c61b7` | 1 | 0 | 1 | +45/-0 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/ledger-close-195` | `71e3776c8c40` | 1 | 1 | 1 | +23/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure/ledger-rebind-runs` | `0699e5eb5e01` | 1 | 1 | 1 | +9/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure/partial-18-current-main-revalidation-20261212` | `a49419e5647e` | 1 | 1 | 1 | +61/-1 0 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure/status-doc-195` | `6c01fad70fc4` | 1 | 1 | 1 | +12/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure/team-1-blocked-50-75` | `f07d3b365634` | 1 | 0 | 1 | +22/-1 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team-1-dast-disposition` | `a830a6be026f` | 1 | 1 | 3 | +86/-1 2 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure/team-2-blocked-hosting-84-206` | `6d4f174574ef` | 1 | 0 | 1 | +28/-1 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `closure/team-2-product-deployment` | `b7ee6335a381` | 1 | 1 | 3 | +164/-3 0 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure/team1-wal-pitr-assertions-20261212` | `ef1e2169af05` | 1 | 1 | 1 | +19/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `closure/writable-evidence-191-167` | `369efaeb55ef` | 1 | 1 | 4 | +27669/-4 0 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `docs/close-224-225` | `beb10d7602cb` | 1 | 0 | 9 | +106/-0 9 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `docs/close-47-deadlock` | `053f1901bb00` | 1 | 1 | 9 | +73/-0 9 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `docs/close-48-owner-acl` | `26f20bdc6eca` | 1 | 1 | 9 | +70/-0 9 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `docs/closure-live-acceptance-items-111-116-117-20261210` | `425f18b39dbb` | 1 | 1 | 3 | +143/-1 2 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `docs/commercial-runtime-hold-buyer-2026-11-12` | `0924441bda17` | 1 | 0 | 3 | +77/-3 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `docs/rebind-ledger-main-1543` | `8434b3600dfb` | 1 | 1 | 2 | +10/-0 2 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `docs/reconcile-after-898` | `bbda51323d84` | 1 | 1 | 9 | +79/-0 9 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `feat/closure-gates-items26-41-main-sync-20261210` | `4bb3dc73ae11` | 1 | 1 | 9 | +719/-9 0 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `feat/three-enterprise-control-systems-blueprint-20261212` | `bf0e0031ffcf` | 1 | 0 | 1 | +109/-1 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/closure-outbox-replay-20261211` | `d8a5e0403271` | 1 | 1 | 5 | +467/-3 2 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `fix/closure-release-evidence-20261211` | `4717b32b285f` | 1 | 1 | 2 | +57/-0 2 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `fix/closure-restore-drill-20261211` | `df55cfa5c317` | 1 | 1 | 2 | +23/-0 2 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `fix/codeql-sarif-upload-20261211` | `e5e798bd48fe` | 1 | 0 | 1 | +0/-0 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/codeql-source-suppression-advanced-setup-20261210` | `63a8c1b58976` | 1 | 1 | 10 | +142/-1 9 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `fix/codeql-suppression-sarif-incremental-20261210` | `53a9647c42e6` | 1 | 1 | 1 | +4/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `fix/dr-rclone-bin-path-20261210` | `7816964f6fb1` | 1 | 1 | 1 | +1/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `fix/dr-rclone-install-dir-20261210` | `c35017cfb7e3` | 1 | 1 | 1 | +4/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `fix/evidence-chain-222-226` | `a32f32b43a3c` | 1 | 1 | 9 | +30/-0 9 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `fix/item111-coordinate-redaction-telemetry-20261210` | `f55507fc0619` | 1 | 1 | 3 | +39/-0 3 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `fix/ledger-pointer-rebind-6ab315a` | `1317f025c1f2` | 1 | 1 | 2 | +10/-0 2 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `fix/mobile-login-aura-overflow-20261214` | `ea3fc932ceba` | 1 | 1 | 1 | +1/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `fix/release-evidence-redaction-before-provenance-2026-11-18` | `f54e778809d2` | 1 | 0 | 1 | +10/-0 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/release-gate-deadlock-and-cleanup-20261113` | `f014841347ae` | 1 | 0 | 4 | +37/-0 3 1 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/sbom-inventory-stable-source-anchor` | `fad0d9b384f2` | 1 | 0 | 2 | +10/-0 2 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `fix/secure-release-base-ref-20261211` | `c2fe99d6bb28` | 1 | 1 | 1 | +2/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `governance/closure-artifacts-20261210` | `2d4fa274099a` | 1 | 0 | 7 | +667/-7 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `manus/fix-secure-release-tag-signature` | `524ae274fe36` | 1 | 0 | 3 | +7/-0 3 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `ops-closure-tasks` | `ccf2323a3d2b` | 1 | 0 | 27 | +1426/-24 3 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `product/buyer-feature-gap-matrix-20261212` | `723803b7926f` | 1 | 0 | 1 | +77/-1 0 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `rebase/gates-17-19-25-189-20261210-fa58` | `c497b373e864` | 1 | 1 | 18 | +914/-9 9 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `team-3/white-label-tenant-demo-closure` | `5197dd3a0f43` | 1 | 1 | 3 | +210/-3 0 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `test/dispatcher-map-tenant-b-readiness-diagnostics-20261213` | `d495d96fed93` | 1 | 0 | 1 | +44/-0 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `test/mobile-mission-cache-scope-isolation-20261210` | `70f1c8af2630` | 1 | 1 | 1 | +26/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `test/mobile-sync-live-replay-conflicts-20261210` | `4c47b6213d8e` | 1 | 1 | 1 | +117/-0 1 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `test/release-attestation-exact-ref-20261214` | `5e5ed80e1759` | 1 | 1 | 2 | +5/-0 2 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |
| `test/signed-tenant-context-67-operational-http-gate-20261116` | `690ba4aa686e` | 1 | 0 | 1 | +9/-0 1 0 0 | P3 | UNEXAMINED_UNIQUE_WORK |  |
| `work/closure-ledger-consistency` | `91b4660fa6a4` | 1 | 1 | 9 | +558/-0 9 0 0 | P3 | ALREADY_ABSORBED_PATCH_ID |  |


## Live revalidation supplement — 2026-12-14

This supplement does not rewrite the historical harvest snapshot above. The original 251-branch inventory and its patch-id accounting were measured against historical `main` `a12941a2b7d069f9de8f760b95451c0c6367e801`; they are not a fresh 251-branch functional review against current `main`.

- Verified live `main`: `7a9300d9a62694da31d107444065bf4f776881b0`.
- PR #1037 is merged at that exact main SHA. Its 17-file restoration document and SHA-256 regression test are present on main.
- PR #1032 remains open at current head `53ff8d58ccb1d67e6289aad94432501a98f18f1a`. The iOS archive run is pending; Android candidate validation and main CI/security/Vercel gates are not all complete. No iOS archive or commercial Android release is certified by this supplement.
- PR #1035 remains open. Workflow 068 is present on main as a read-only verifier. The Team5 YAML parser change is not present on a remote branch/PR; do not treat the six existing Ruby-backed tests as proof of the requested Node-only folded-scalar/indentation regression fix.
- PR #1036 remains an inventory/documentation PR, not harvest completion. Its current-head CI and Vercel-bound acceptance must finish before merge.
- PRs #1038–#1041 remain Draft review vehicles. No feature from these four P0 branches is accepted or merged by this inventory batch.
- Historical inventory dispositions remain 41 patch-id-absorbed, 16 partially absorbed, and 194 functionally unexamined. Patch-id is not a functional-equivalence verdict.
- Archive reconciliation remains incomplete: 13 deleted branch names have no recovered original ref/SHA or zero-ahead proof; 248 archive rows still have `NOT_MEASURED_YET`; only the mobile archive-tag mismatch has a current-main comparison recorded (merge-base `7a9300d9...`, ahead 4, behind 0). The two other historical tag/head mismatches remain unmeasured. The three no-tag rows include `main` and two current harvest/evidence branches.

Current acceptance rule: no branch or feature may be labelled `MERGED_ON_MAIN` without checking the live main ref after merge and recording the resulting full SHA. P1/P2/P3 and all 16 partially absorbed branches remain in scope.


## Second live revalidation — 2026-12-14 (after financial fix merge)

This supplement supersedes earlier live-status notes above where they describe a prior main head or earlier CI state. The historical inventory baseline remains measured against `a12941a2b7d069f9de8f760b95451c0c6367e801`; the first live revalidation used `7a9300d9a62694da31d107444065bf4f776881b0`. The current `main` ref is now `e96ccbdc5a998e11b72dfcf314c62322c00aca77`.

- **#1037 — MERGED_ON_MAIN.** Its evidence-restoration document and 17-path SHA-256 regression test remain on main.
- **#1042 — MERGED_ON_MAIN at `e96ccbdc5a998e11b72dfcf314c62322c00aca77`.** The financial portfolio truncation defect is fixed by fetching `limit + 1`, returning at most `limit`, and reporting truncation only when the extra row exists. The regression test proves both the exact-limit case and a third-row overflow case. The source and test files were fetched from main after the merge.
- **#1043 — REJECTED_WITH_REASON / closed without merge.** It duplicated #1042 with less complete overflow coverage; the accepted implementation is #1042.
- **#1032 — PR_OPEN / mobile archive validation pending.** Current head: `85136bf7b180e25f56977a373e1159de2bf77da7`. The previous iOS run cleared CocoaPods and failed in the Xcode build of `ExpoModulesJSI` with Swift 6.2 diagnostic `sending 'slot' risks causing data races`. This head adds a version- and source-shape-guarded `UncheckedSendable` postinstall patch for the locked `expo-modules-jsi@58.0.24`, plus idempotency and fail-closed tests. Its replacement iOS archive run is still pending at the time of this supplement; do not certify iOS archive completion until the new run finishes successfully. Android preview and commercial validation are still separate: candidate output is not a store-signed release, and the commercial signing job is currently skipped on this run.
- **#1035 — PR_OPEN.** Its hosted OpsCore CI run passed Team5 governance (10/10), Team5 live-evidence contract (4/4), and Team5 YAML permissions matrix (6/6), all with zero failures or skips. The earlier Ruby absence was a local-environment observation, not a current hosted-CI failure. The branch is one commit behind current main and still documents 13 reported deletions whose original head SHA, merge-base, and zero-ahead evidence are unavailable; those deletions remain uncertified.
- **#1036 — PR_OPEN / inventory documentation only.** Its latest recorded OpsCore CI, security, CodeQL and Vercel runs passed. The inventory is still not a completed feature harvest: it records historical branch measurements, not functional acceptance. Its live-current-main fields and mobile branch row are being refreshed to distinguish the archival snapshot from the current branch head.
- **#1038–#1041 — UNDER_REVIEW.** These remain Draft review vehicles. No feature from these four P0 source branches is accepted or merged by this inventory batch. Existing findings about i18n/pricing approval, Global Supply's SQLite/PostgreSQL integrity and concurrency, Buyer Delivery's restore/installer proof, and Enterprise browser/tenant behavior remain outstanding. The financial portfolio module was already present on main; its truncation defect is now corrected by #1042 and must not be counted as a newly harvested #1041 feature.
- The branch baseline remains historical: 41 branches mechanically patch-id-absorbed, 16 partially absorbed, and 194 functionally unexamined. Patch-id is not functional-equivalence evidence. P1/P2/P3 and the 16 partially absorbed branches remain in scope.
- Archive reconciliation remains incomplete. The 13 reported deleted branch refs still lack recoverable original refs/SHAs and per-branch zero-ahead proof. Blank merge-base/ahead/behind values remain unmeasured, not zero. The updated mobile source row records its live branch head separately from the older archive-tag target.

**Current acceptance rule:** only code actually present on the verified current main head can be recorded as `MERGED_ON_MAIN`. CI success on a PR, a preview build, an archive tag, or patch-id absorption does not by itself close a feature.


## Third live revalidation — 2026-12-14 (post-SBOM and SQLite ledger changes)

This section supersedes the earlier live measurements in the two supplements above where later branch commits have moved. Current main remains `e96ccbdc5a998e11b72dfcf314c62322c00aca77`.

- **#1032 mobile — PR_OPEN.** Current head `2d53079936c4daa3a7c1ac5db0a2d70527c1b24b`, merge-base `7a9300d9a62694da31d107444065bf4f776881b0`, 12 commits ahead / 1 behind current main. The SBOM refresh was committed and the new Vercel `vercel-source-verify` and Team 3 reproducible bundle checks passed. OpsCore CI verify, Security, Section 7 and CodeQL are passing/completing; real PostgreSQL 18 acceptance remains in progress. Android preview and candidate builds remain in progress. The Android commercial signing job is skipped, and the iOS archive workflow is pending with no job started at this checkpoint. Thus neither a signed commercial Android release nor a successful iOS archive is certified.
- **#1035 hygiene inventory — PR_OPEN.** Team5 hosted tests passed (governance 10/10, live evidence 4/4, YAML permissions matrix 6/6). A squash-merge attempt was rejected by GitHub branch protection because 3 required status checks were expected and not present. No bypass was attempted; PR remains unmerged. The 13 externally reported deletions remain uncertified because original ref/SHA and exact zero-ahead proofs are missing.
- **#1036 harvest documentation — PR_OPEN.** Updated docs and CSVs now record mobile head `2d530799...`, 12 ahead / 1 behind, and keep historical measurement baseline distinct from current main. Latest OpsCore CI and CodeQL passed; the Vercel run completed source verification but its PostgreSQL 18 acceptance job was still in progress at this checkpoint. This inventory is evidence and planning, not evidence that the 251 branches have been functionally reviewed.
- **#1039 Global Supply — UNDER_REVIEW.** Latest draft head `ee77813564133a19c2c29391d9b698556614e158` adds SQLite 091 composite organization-scoped foreign keys for lots, reservations and ledger, adds real cross-tenant/orphan rejection tests with SQLite FK enforcement enabled in both driver paths, and renames the single-connection reserve test so it no longer claims concurrency proof. No workflow runs/checks were visible on that new head at the checkpoint. A two-connection PostgreSQL reservation-race test and disposable PostgreSQL 090–092 migration/RLS acceptance remain required. No production migration was applied.
- **#1038, #1040 and #1041 remain UNDER_REVIEW / Draft.** Their previous review findings remain outstanding. #1041 financial portfolio truncation has been corrected by #1042 on main; it is not a newly harvested Enterprise feature.
- **#1042 — MERGED_ON_MAIN** at `e96ccbdc5a998e11b72dfcf314c62322c00aca77`; its code and exact-limit/overflow regression test were fetched from main after merge. **#1043 — REJECTED_WITH_REASON**, duplicate closed without merge.
- Historical branch counts and classification remain unchanged pending functional re-review: 41 patch-id-absorbed, 16 partially absorbed, 194 functionally unexamined. Archive rows with blank current measurements are unmeasured, not zero. The 13 reported deleted refs remain unrecovered and uncertified.

**Current project disposition:** not closed. No feature is counted as integrated unless its implementation and evidence are verified on current main. Preview candidate builds, passing PR tests, archive tags and patch-id matches are not release or functional closure evidence.
