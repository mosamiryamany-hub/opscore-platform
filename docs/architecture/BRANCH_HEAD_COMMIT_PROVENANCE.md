# Branch / Head / Commit Provenance — OpsCore unified release audit

**Snapshot:** 2026-12-14 (GitHub API inventory).  
**Repository:** `mosamiryamany-hub/opscore-platform`  
**Reference branch:** `main`  
**Observed main SHA:** `2947c2fcefd222c966e23ebada4ba2846a713f0f`  
**Status:** COMPLETE_REF_ENUMERATION / FEATURE_BY_FEATURE_ANCESTRY_REVIEW_IN_PROGRESS. This is a ref inventory, not proof that every branch feature has been reconciled.

## Enumeration result

- Branch refs enumerated from GitHub REST pages 1–3: **259**.
- Unique head SHAs: **256**.
- Duplicate-head groups: **3**; excess refs sharing an existing head: **3**.
- Exact duplicate groups:
  - `08cc0d1d16d4438bacd83674d599526846069c75` — 2 refs: `closure/team-1-blocked-backup-recovery-20261211`, `team-1/blocked-backup-recovery-closure`
  - `b9d85f8a24e8e3d182db7845cd285dd526a6ec27` — 2 refs: `fix/items-26-41-privilege-and-fk-index-20261210`, `fix/items-26-41-privilege-and-fk-indexes-20261210`
  - `3076045a029d05fe4832408900a2cd7c162d84f3` — 2 refs: `fix/neon-pitr-sequential-branch-capacity`, `fix/neon-recovery-one-slot-rebased-20261129`
- The only branch ref observed at the current main SHA is `main`.
- Pull request REST enumeration (pages 1–10): **1,000 PR records** — **765 merged**, **234 closed unmerged**, **1 open**. Search endpoint separately returned 974 indexed results; REST enumeration is used for the 1,000-record count.
- The only open PR at snapshot: [#1027](https://github.com/mosamiryamany-hub/opscore-platform/pull/1027), head `ea3fc932ceba0241a7560ddab14c719d62b033c0`, base main `2947c2fcefd222c966e23ebada4ba2846a713f0f`.

## Interpretation rules

1. A branch being merged or a PR being closed is not sufficient proof that every feature was transferred.
2. A branch head must be compared with the exact current main head; a merged PR may have been based on an older main.
3. Each candidate feature must be mapped to source paths, API/schema contracts, tests and platform surfaces.
4. File presence alone is not proof of semantic equivalence. Compare blob content and runtime behavior.
5. Do not close or delete a branch until its unique/superior implementation disposition is recorded.
6. No release certification is granted by this inventory.

## Full branch-ref snapshot

| Branch | Head SHA | Audit disposition |
|---|---|---|
| `acceptance/restore-ownership-48-20261211` | `4084909bca5dd4329b463e4cf254c61c592b0a0a` | AUDIT_PENDING |
| `acceptance/revalidate-docker-224-225-20261211` | `0b696e7f3becaf083e4a60442992715dc284e285` | AUDIT_PENDING |
| `audit/blocked-acceptance-20261211-r2` | `02c65a8df7780f755be8466dcf07d8ae10642c9e` | AUDIT_PENDING |
| `audit/blocked-acceptance-20261211` | `152bf84a247ba0946835ba939085f5620dd4a2e0` | AUDIT_PENDING |
| `audit/ledger-integrity-final-projection-20261214` | `73ed06bfa11e2a86a73bd1e74147fb57140ba55c` | AUDIT_PENDING |
| `audit/ledger-integrity-reclassification-97648d8-20261214` | `3a48d6192007479500bb268e42c5045239d3f9dc` | AUDIT_PENDING |
| `audit/ledger-integrity-reconciliation-final-20261214` | `172ef331bad912f59ac6e025ca97e8f07210a07d` | AUDIT_PENDING |
| `chore/closure-gates-38-40-229-20261210` | `a24acc7ebb3f36f54250598dd333911a9650ce62` | AUDIT_PENDING |
| `chore/closure-ledger-main-rebind-3adf6cf-20261214` | `b40b4583ddf1a16ef113a380cb4cc7b9fcd89ed9` | AUDIT_PENDING |
| `chore/closure-ledger-post-848-pointer-20261210` | `c738fddf225c48becd59a9b35870dd8cb5f7237d` | AUDIT_PENDING |
| `chore/internal-cleanup-gaps` | `db6afc53b4caaa499629e432c94602b0b0ce394c` | AUDIT_PENDING |
| `chore/ledger-main-pointer-rebind-20261213` | `e3d481d1b8201424ed7129b1d95c1adf38f02d95` | AUDIT_PENDING |
| `chore/ledger-main-pointer-rebind-b1d2c2a` | `08de7c095f73aa07f37cb888a01a74855d55a3fd` | AUDIT_PENDING |
| `chore/ledger-rebind-after-813-20261210` | `0995992775f4d220ed88f0eab9c6562013b5c403` | AUDIT_PENDING |
| `chore/map-csp-contract-main-followup-20261114` | `9188379f71cf31463d2cbd1a6d6704833c1dfbee` | AUDIT_PENDING |
| `chore/rebind-ledger-main-after-831-20261210` | `1092746bf5c11e076e8f7e3c840884b1b6066927` | AUDIT_PENDING |
| `chore/rebind-mobile-selfhosted-ledger-20261212` | `f085097248e18cb178c2ccf114b46e354256d3ca` | AUDIT_PENDING |
| `chore/revalidate-items-29-on-main-20261210` | `7a64933904660b34c31dd3822c9d9a96b1d79fce` | AUDIT_PENDING |
| `chore/ws01-close-7-8-10-20261202` | `13c45a6cc894bb6391274af31cb59f5d265e7a2d` | AUDIT_PENDING |
| `ci/audit-acceptance-main-99f0b6e4` | `99f0b6e4e50e37c94249e29b4b1c75a6ba848888` | AUDIT_PENDING |
| `ci/container-vuln-scan-195-20261211` | `e369954dfec2f9969beb718d5cf2368d3e7dda12` | AUDIT_PENDING |
| `ci/run-observability-runtime-evidence-main-sync-20261210` | `c61a1d0f5c51a0b3da6f57416505f4f80c43e318` | AUDIT_PENDING |
| `ci/run-observability-runtime-evidence-on-main-20261210` | `efd81e19a34af7bf87be3ea4a5f32d2f67d078c3` | AUDIT_PENDING |
| `closure/blocked-22-three-team-assignment-20261212` | `ec67a8ec461b4aa17faf3956d5008f87d2f516ad` | AUDIT_PENDING |
| `closure/close-5-partials-main-evidence-20261212` | `ee57e8cc8e1c08dbd8a2b64c8f0316f26b0f7b15` | AUDIT_PENDING |
| `closure/current-main-restore-fault-acceptance-20261213` | `08ddb83a1d96bb04a0aafc3059313790f11427e3` | AUDIT_PENDING |
| `closure/direct-close-29-partial-20261211` | `bbce7f43917affa9ba6a55ad57289d9755844d60` | AUDIT_PENDING |
| `closure/direct-close-63-blocked-three-teams-20261211` | `64630289a369dc25e2af432e2914e6efeaf2ca90` | AUDIT_PENDING |
| `closure/final-blocked-22-item-205-evidence` | `e83ceea8d6803e1d1f1064436dfa28a2e813844d` | AUDIT_PENDING |
| `closure/final-blocked-22-live-status-20261212` | `1dbe5d7c32745501b208d7bc11e9bdd4cf17b0c7` | AUDIT_PENDING |
| `closure/final-blocked-22-single-team` | `34795bcd4e175c41546d89ad3ca307e04a3c316a` | AUDIT_PENDING |
| `closure/item60-snapshot-id-evidence-20261212` | `519836bc44bb68b4188065793978fafd64fc6735` | AUDIT_PENDING |
| `closure/item189-grafana-runtime-20261210` | `45171405945eab5f78fd9a606df2aba04f837a78` | AUDIT_PENDING |
| `closure/item-109-111-external-map-default` | `eccd3a8c270ade754fdadd11fd90e524e3d0cad1` | AUDIT_PENDING |
| `closure/item-193-licence-metadata` | `8dbd54df01cd3b6234bc2851373b5d808fc522f0` | AUDIT_PENDING |
| `closure/item-195-container-vulnerabilities` | `f17a149a0597172091eaa09375af371cdb0171ce` | AUDIT_PENDING |
| `closure/items-80-89-91-current-main-revalidation-20261212` | `2df4de0f1c8696fe7d5ecea5a11c88c6fe1a046c` | AUDIT_PENDING |
| `closure/items-82-86-118-119-evidence` | `99e6a51ff9929742ed45828c7bba534ebcbe4bae` | AUDIT_PENDING |
| `closure/items-89-91-exact-main-acceptance-20261212` | `5dc70dd689885cc248c72579254505cb8505a6ef` | AUDIT_PENDING |
| `closure/items-89-91-fault-stress-acceptance-20261212` | `8ab530439e2278b506ff58d3279a66443edd8285` | AUDIT_PENDING |
| `closure/ledger-53-54-current-main-20261212` | `a27357b57f950022ab8ec21d90ca1b44eb814db2` | AUDIT_PENDING |
| `closure/ledger-82-86-118-127` | `58778e9273417ae69511b55d3b6bb0a370a2eb46` | AUDIT_PENDING |
| `closure/ledger-close-80-89-91-20261213` | `19325b24be28ea94974f9fb863c7463b28036ec9` | AUDIT_PENDING |
| `closure/ledger-close-109-111` | `b4244d3c61b7939e9ac6f103c06619b2d829ff73` | AUDIT_PENDING |
| `closure/ledger-close-191-167-193-196` | `3b5160c2072a4bd247e5e5b9603072a8156cd502` | AUDIT_PENDING |
| `closure/ledger-close-195` | `71e3776c8c40d4fa89745cb27fc75751339720ca` | AUDIT_PENDING |
| `closure/ledger-current-main-evidence-20261212` | `4b7bbe7439ff30fd34715bc0a2214c113ccfb460` | AUDIT_PENDING |
| `closure/ledger-rebind-runs` | `0699e5eb5e01f9aeb9f0fd263f9115b826543e6d` | AUDIT_PENDING |
| `closure/owner-inputs-current-main-20261212` | `7cf382ef8441981700ad58dc5a59a15c3263096c` | AUDIT_PENDING |
| `closure/partial-18-current-main-revalidation-20261212` | `a49419e5647e055ec0c39cbc8079b9df49fe2a5e` | AUDIT_PENDING |
| `closure/partial-items-111-116-124-evidence-20261210` | `cc032e6d54ea01ead90767e3c2c4f36ad1181e91` | AUDIT_PENDING |
| `closure/reassign-blocked-87-96-team4-selfhosted-20261212` | `7e020afbc876d3a87ac160b776a0c796eba77a47` | AUDIT_PENDING |
| `closure/rebind-main-pointer-after-834-20261210` | `8e699e91817c5bb146be67baa8164c590071a67c` | AUDIT_PENDING |
| `closure/rebind-partial-inrepo-evidence-20261212` | `69cfc744be144f6dcf1b265d31501ac3eb7a56f2` | AUDIT_PENDING |
| `closure/registry-atomic-20261212` | `54efff6d8a295ecc9630bdfb37b6126c666d14a3` | AUDIT_PENDING |
| `closure/status-doc-195` | `6c01fad70fc4b0e924b5067f2ee1fd5040bed9c1` | AUDIT_PENDING |
| `closure/team1-dr-current-main-acceptance-20261212` | `00eb99782cb6a2218ce0997aeeec79f34823f4c8` | AUDIT_PENDING |
| `closure/team1-dr-current-main-acceptance-v2-20261212` | `db5ce72c9869a02b138b818646b7ee7a1b708864` | AUDIT_PENDING |
| `closure/team1-evidence-rebind-20261212` | `2990c9b0e9454982e3916fb258215dfbdffa85f6` | AUDIT_PENDING |
| `closure/team1-final-evidence-rebind-20261212` | `443222f1e6d2301d69c0a7462e8fec3d326f84b2` | AUDIT_PENDING |
| `closure/team1-ledger-json-rebind-20261212` | `eef2e16c63d29d0c337a640d50010bbcbe5a6c86` | AUDIT_PENDING |
| `closure/team1-main-evidence-reconciled-27796-20261212` | `91e878791ebe1aed7d53e214a70405e69ae919ed` | AUDIT_PENDING |
| `closure/team1-main-rebased-20261212` | `7ab4be232dc3854aae81f132ed87152ee1c157eb` | AUDIT_PENDING |
| `closure/team1-main-reconciled-20261212` | `93e5afb6b4a5d123834997586721b2a5bd4d7929` | AUDIT_PENDING |
| `closure/team1-partial-items-main-20261212` | `4cdaa42d4c7943265219693edc7219bb0ccbbbef` | AUDIT_PENDING |
| `closure/team1-partial-items-rebased-20261212b` | `e444c088f779d419973cfce7d8f8718b95cfbb6e` | AUDIT_PENDING |
| `closure/team1-partial-items-rebased-20261212` | `7a9cfbb21c656243e7b60fdea8b7373a09d96ea3` | AUDIT_PENDING |
| `closure/team1-partials-after-pr948-20261212` | `220916aa2a77e066c3adb99377751818e889675b` | AUDIT_PENDING |
| `closure/team1-snapshot-id-binding-20261212` | `dcebb15855d67ee1cbf0248bbcb51ec1a409f7e2` | AUDIT_PENDING |
| `closure/team1-wal-pitr-assertions-20261212` | `ef1e2169af05d9d64bf7a647359bfb615643518f` | AUDIT_PENDING |
| `closure/team-1-blocked-50-75` | `f07d3b3656345e8dffc69e9e3c88cdac575d66dc` | AUDIT_PENDING |
| `closure/team-1-blocked-backup-recovery-20261211` | `08cc0d1d16d4438bacd83674d599526846069c75` | AUDIT_PENDING |
| `closure/team-1-dast-disposition` | `a830a6be026fd880402b7c57dae9eab9fb6faa29` | AUDIT_PENDING |
| `closure/team-1-database-recovery` | `e970d74feff198f1af42318459b93396e7a146c4` | AUDIT_PENDING |
| `closure/team-1-final-20261212` | `16b7044ad4fd76e162104c5532d5d077265cb094` | AUDIT_PENDING |
| `closure/team-2-blocked-hosting-84-206` | `6d4f174574efee7f7edf14e93b2193862e204a58` | AUDIT_PENDING |
| `closure/team-2-final-20261212` | `ab3903785a4c1dddf809ce2ec7f5d04bee2e00b7` | AUDIT_PENDING |
| `closure/team-2-product-deployment` | `b7ee6335a381881021ae1d0cbdde51613ca90052` | AUDIT_PENDING |
| `closure/team-3-blocked-mobile-buyer-118-242` | `27796f61d9563c629b1590499be94eb2568a4b46` | AUDIT_PENDING |
| `closure/team-3-blocked-mobile-buyer-20261211` | `669bcdbc7e5e712adde42ee4c7a2c08ec5d95718` | AUDIT_PENDING |
| `closure/team-3-final-20261212` | `c4a67ee1b6d3dad5ac292ef36d8e20f95019e67c` | AUDIT_PENDING |
| `closure/team-3-integrations-governance-final-20261212` | `f3e710a4aaadc28ca762be422f944eed76a624d2` | AUDIT_PENDING |
| `closure/team-3-mobile-deployment` | `f4a908c9c12ba2015fcd6413f37df1ed6003479b` | AUDIT_PENDING |
| `closure/team-4-container-hardening` | `82e24ddf2e26a4fe4286b95ebb1ed019faf3b35c` | AUDIT_PENDING |
| `closure/team-4-final-20261212` | `a1420fd85e2038a286994065165758108c24bed4` | AUDIT_PENDING |
| `closure/team-4-security-compliance` | `f02809ed5b3cdedb43d0062ab38fade505f096df` | AUDIT_PENDING |
| `closure/writable-evidence-191-167` | `369efaeb55ef7efd3bb2399f6b7ec73ed67e2059` | AUDIT_PENDING |
| `closure-container-scan-20261211` | `827c35ea0bee603dc3dfda4a525d295003c78a57` | AUDIT_PENDING |
| `closure-dast-20261211` | `1560b9ece96712393bfd455c659722b4692807c6` | AUDIT_PENDING |
| `closure-dast-fix-20261211` | `89ff3acc789e496c52482af8543b2d908c33976a` | AUDIT_PENDING |
| `closure-dast-perm-20261211` | `e247e2784dcafec0b863c13d432c59966d637c00` | AUDIT_PENDING |
| `closure-docker-restore-items-20261211` | `0aed7246d96a8bdeb00432f25b79719747f3e401` | AUDIT_PENDING |
| `closure-owner-inputs-20261211` | `ad8f95fffcc6c05c047e3ee5e263e8092faf16db` | AUDIT_PENDING |
| `docs/close-47-deadlock` | `053f1901bb007b0a9b2f8b23b24ba2b057329e90` | AUDIT_PENDING |
| `docs/close-48-owner-acl` | `26f20bdc6eca3d64ce064d08e81794220cd18551` | AUDIT_PENDING |
| `docs/close-224-225` | `beb10d7602cb6b3604d3779c93508c8161f6bad2` | AUDIT_PENDING |
| `docs/close-item-205-ledger-20261214` | `e8bdbdf94f53a6ac7acf68ba055bd46569bb559e` | AUDIT_PENDING |
| `docs/close-webhook-contract-items-20261211` | `1e5390981b20096cfaca251045789623b6feb96a` | AUDIT_PENDING |
| `docs/closure-live-acceptance-items-111-116-117-20261210` | `425f18b39dbb75e378da9369b95329f194cbc2b2` | AUDIT_PENDING |
| `docs/closure-report-refresh-after-854-20261211` | `cf0b61fc0a8fc98ef74f3f8369d6ddd2b5ad1b42` | AUDIT_PENDING |
| `docs/commercial-closure-live-revalidation-20261116` | `8a7fa5314ac3de4bc7078c70d344ae3c95dcb21c` | AUDIT_PENDING |
| `docs/commercial-runtime-hold-buyer-2026-11-12` | `0924441bda174707a3dc1b1b924522995ba79b4e` | AUDIT_PENDING |
| `docs/customer-trust-pack-v0.11.62.18-2026-11-18` | `30e27140cb86ddde4da09a7426a8d9c19e9ce220` | AUDIT_PENDING |
| `docs/full-site-closeout-live-evidence-2026-11-23` | `44be1cb3091eb0e0dc06a58ee8a27520f2cf24e8` | AUDIT_PENDING |
| `docs/rebind-ledger-after-871-20261211` | `5e864ef9b0aadee51f0b18447c375ae683a3bd95` | AUDIT_PENDING |
| `docs/rebind-ledger-main-1543` | `8434b3600dfb72f744efa37cdfc216e3d30949a9` | AUDIT_PENDING |
| `docs/reconcile-after-898` | `bbda51323d843a1c952b0d9306ed424fa850ff7b` | AUDIT_PENDING |
| `docs/sections-4-5-13-closure-20261210` | `f7dbccdf397f99c328c6e559c0d4bb853c1fee80` | AUDIT_PENDING |
| `docs/team2-neon-preview-evidence-refresh-20261206-v2` | `d2e04e97d94cd353412f73c24bffb23b60e99edd` | AUDIT_PENDING |
| `docs/ws00-section1-closeout-20261201` | `6bd84758655b75821c9a03ecee1574b3b4c98a9d` | AUDIT_PENDING |
| `evidence/pg18-ledger-reconcile-20261211` | `4fdeab1dc51bb1ceaa329688055ec4b2774954c7` | AUDIT_PENDING |
| `feat/closure-gates-items26-41-main-sync-20261210` | `4bb3dc73ae11cefe87ab1ae99c85bdfb35e0d79c` | AUDIT_PENDING |
| `feat/contact-center-first-response-sla-20261212` | `268f3d405499ec2ec8ff17f2af4d1110352b3734` | AUDIT_PENDING |
| `feat/digital-twin-snapshot-freshness-20261212` | `f2e76e082ebc90e673d6de8e76d5e5d131fb37a2` | AUDIT_PENDING |
| `feat/dispatcher-live-trails-provider-readiness-20261212` | `621930e29e9a0b65974acf5af91667a3fa889cdf` | AUDIT_PENDING |
| `feat/enterprise-997-owner-approval-login` | `6ad91557a7967c490f58ae618af355e8a4f3a098` | AUDIT_PENDING |
| `feat/enterprise-provider-readiness-contracts-20261212` | `53a194756ef0e9cc615e07a53d874cb819da0787` | AUDIT_PENDING |
| `feat/financial-portfolio-report-20261212` | `a88f2f458ae8c6906ea9c6c9e1eaa7b928c3da1f` | AUDIT_PENDING |
| `feat/global-supply-warehouse-customer-marketplace-20261213` | `5b518fc13346adc586911e022b074790525caebd` | AUDIT_PENDING |
| `feat/mcp-contact-center-readonly-rebased-20261213` | `4020598c4945f6c28c4b8316f7aed648b1c3a2a4` | AUDIT_PENDING |
| `feat/mcp-contact-center-readonly-tools-20261213` | `0710d231033e649e54cc17877ed3c82b99e52036` | AUDIT_PENDING |
| `feat/opscore-enterprise-complete-20261212` | `b95c30a6a458c6b1c99dcc89324db7ab09b9cd37` | AUDIT_PENDING |
| `feat/postgres-large-data-deadlock-gate` | `fa5319bba20ab1f5a12e0bbe8a6f69daac08651f` | AUDIT_PENDING |
| `feat/restore-owner-acl-proof` | `63cb047c98551fed7c2148edcdf74f4facc52bee` | AUDIT_PENDING |
| `feat/supply-chain-ledger-rebased-20261213` | `aa1cea3be106ba46c06ec7f1db8507d80b481663` | AUDIT_PENDING |
| `feat/three-enterprise-control-systems-blueprint-20261212` | `bf0e0031ffcf2142f63c673f553d8107d43866f4` | AUDIT_PENDING |
| `feat/turnkey-buyer-delivery-20261127` | `a894e87e9dce101c258415d4ae7d185f9fe63650` | AUDIT_PENDING |
| `fix/a11y-2defects-20261210` | `b8b1a6ea244d45b0964bf0ee4e0a25c9d998e420` | AUDIT_PENDING |
| `fix/a11y-browser-audit-violations-2026-11-30` | `50fa767cf0588c19db7728ba162c2a4a9635cc7b` | AUDIT_PENDING |
| `fix/acceptance-neon-branch-binding-20261204` | `ba3e1cff99965cc1997fcff64cc6a90906726634` | AUDIT_PENDING |
| `fix/b2-acceptance-versioning-and-licenses-redos-20261212` | `d9bc8a05edc4b272ce5fd074865a62649963632e` | AUDIT_PENDING |
| `fix/bootstrap-runtime-role-separation-2026-11-11` | `0f8f4fcd02eb7838f7189ee004e465befa064276` | AUDIT_PENDING |
| `fix/candidate-evidence-storage-and-env-restore-2026-11-19` | `8db75f0951fd276bcf7448412aacf3cc9df118f1` | AUDIT_PENDING |
| `fix/ci-base-ref-for-closure-inventory-20261210` | `72b2e15924c8bd0e645882faee9f43879d71e5bf` | AUDIT_PENDING |
| `fix/ci-neon-demo-explicit-approval` | `51d6350ea0a2043c8d32ca63a4255be011610f66` | AUDIT_PENDING |
| `fix/closure-forward-repair-sbom` | `53759e2f30527e57f92363fda33e3b70a67c43f5` | AUDIT_PENDING |
| `fix/closure-ledger-consistency-20261210` | `ead8f05fe2cd41f9cc860c3350693b1bdc8f592c` | AUDIT_PENDING |
| `fix/closure-ledger-main-pointer-20261210` | `8c825d729b4026eb5fa599f82a78160e62ec83f2` | AUDIT_PENDING |
| `fix/closure-ledger-pointer-main-272ec40-20261210` | `fe0b2f2e890b52454bfa57d17653084829ad234a` | AUDIT_PENDING |
| `fix/closure-outbox-replay-20261211` | `d8a5e040327183034aec0f41ea520d5cde193f73` | AUDIT_PENDING |
| `fix/closure-prod-migration-20261211` | `de484f8c452bd26cb8c20243659866b2ed0d0a8c` | AUDIT_PENDING |
| `fix/closure-release-evidence-20261211` | `4717b32b285f9b4931ce045dba1abfd8d7bbb798` | AUDIT_PENDING |
| `fix/closure-restore-drill-20261211` | `df55cfa5c317df3c1fd2ac5e2030001c3ef1c434` | AUDIT_PENDING |
| `fix/closure-testing-evidence-20261211` | `f921c737082ae9cba366dad79e8f4363992ced45` | AUDIT_PENDING |
| `fix/codeql-coordinate-redaction-and-source-dispositions-20261210` | `44411357b61e107dc635352074c536f718ebac85` | AUDIT_PENDING |
| `fix/codeql-inline-dispositions-on-main-20261210` | `868e8c6fbdf9a395126fbc542d3c26c20718643d` | AUDIT_PENDING |
| `fix/codeql-nonpassword-hash-dispositions-20261210` | `a60176955afe08f6e602bfba6a9fc628a23848ab` | AUDIT_PENDING |
| `fix/codeql-sarif-upload-20261211` | `e5e798bd48fe5bb3956f0121416fbe78f327bb80` | AUDIT_PENDING |
| `fix/codeql-source-suppression-advanced-setup-20261210` | `63a8c1b589760f36a070c5e3cc43558a170c4dbe` | AUDIT_PENDING |
| `fix/codeql-source-suppression-query-20261210` | `90d9674b85709f1f30558e55c452e12fd8840dde` | AUDIT_PENDING |
| `fix/codeql-suppression-sarif-incremental-20261210` | `53a9647c42e6c08b64e264673d1d7a48bdd8ba37` | AUDIT_PENDING |
| `fix/demo-neon-dispatch-target-20261213` | `ba5a1b00bbf573a127887a6228f87eb9643a4d09` | AUDIT_PENDING |
| `fix/demo-neon-workflow-explicit-mutation-20261203` | `63a055a05be39ab780f6b4d16a23cef8f17d307d` | AUDIT_PENDING |
| `fix/dr-rclone-bin-path-20261210` | `7816964f6fb19b9fd1d4aab50b5639c1b931904a` | AUDIT_PENDING |
| `fix/dr-rclone-install-dir-20261210` | `c35017cfb7e3641a7d7d4ca8a13dcd76336f4085` | AUDIT_PENDING |
| `fix/evidence-chain-222-226` | `a32f32b43a3cb71093d907b2a2a5563cd7f62032` | AUDIT_PENDING |
| `fix/evidence-owner-url-env` | `9489722485abc55128f69cd3ada05e9a380e5b62` | AUDIT_PENDING |
| `fix/explicit-telephony-buyer-residual-2026-11-26` | `06777a927b24bcc50e6d1460f3eaa98fbc0d2b28` | AUDIT_PENDING |
| `fix/gates-17-19-25-189-20261210` | `a5d0c25e832065a405907217d6faac6d35aead36` | AUDIT_PENDING |
| `fix/gis-trail-timestamp-validation-20261212` | `9e0acfd41f13f409304ae354776a29d93cd17b9b` | AUDIT_PENDING |
| `fix/i18n-100-no-legacy-pricing-2026-11-29` | `93fe07001071c91cc42a49a1d2a9cbcf0ac2bc00` | AUDIT_PENDING |
| `fix/isolated-neon-primary-080-acceptance-20261204` | `00095a6492d3881f60434ab6a5aa2918f2b8938b` | AUDIT_PENDING |
| `fix/item15-pg-error-listener-20261213` | `976ac9fdab2b04d0ca370f34630fd66c57298a6b` | AUDIT_PENDING |
| `fix/item60-64-main-rebase-20261212` | `50a1c36ddec2744b202627300a14adfed195fb9a` | AUDIT_PENDING |
| `fix/item64-sigkill-race-20261212` | `24dfb2405e96efd0495dc38f00646fe19c07aba3` | AUDIT_PENDING |
| `fix/item64-sigkill-race-isolated-20261212` | `14e44b6d46ccb6d6219758be41fc1a0905130025` | AUDIT_PENDING |
| `fix/item111-coordinate-redaction-telemetry-20261210` | `f55507fc0619c6f377d65063f0177f0bc8bcfd47` | AUDIT_PENDING |
| `fix/item111-map-audit-private-cache-20261210` | `73e60cedf9a92d744bdd87e9d9a3b8da15446171` | AUDIT_PENDING |
| `fix/item111-map-audit-private-cache-rebased-20261210` | `0f0f929b58839eaa142bf828d884a79d87b3a76c` | AUDIT_PENDING |
| `fix/item196-codeql-sarif-upload-20261211` | `df91e5f73f1b64942bf712524fe614e6aa809c51` | AUDIT_PENDING |
| `fix/items-26-41-privilege-and-fk-index-20261210` | `b9d85f8a24e8e3d182db7845cd285dd526a6ec27` | AUDIT_PENDING |
| `fix/items-26-41-privilege-and-fk-indexes-20261210` | `b9d85f8a24e8e3d182db7845cd285dd526a6ec27` | AUDIT_PENDING |
| `fix/ledger-pointer-rebind-6ab315a` | `1317f025c1f23e18569a8395a56016f99f0cb7ab` | AUDIT_PENDING |
| `fix/ledger-rebind-25-items-20261212` | `87e82f7c2756fb9bb52253758234a475cf49ffb3` | AUDIT_PENDING |
| `fix/license-filename-regex-redos-main-20261212` | `fad9740a293bbef36109f7e4517fa60c2dcf652c` | AUDIT_PENDING |
| `fix/license-regex-redos-20261213` | `963a1627e65fc95598f2d607a4f8160b7a0e6037` | AUDIT_PENDING |
| `fix/live-buyer-release-evidence-2026-11-20` | `6dcdf6a3b3b77e318c46baedeb5f5cd160d19964` | AUDIT_PENDING |
| `fix/main-push-postgres-acceptance-20261213` | `1e0105d9b68dd2bededefd23f87d9e171421c6f8` | AUDIT_PENDING |
| `fix/migration-071-078-forward-repair-20261203` | `ad6287a64aca143393b661d1b89f8fbda22bdf8f` | AUDIT_PENDING |
| `fix/migration-target-identity-and-transaction-hardening` | `90c63b805bd507291c8716e1fbed578b79544d4a` | AUDIT_PENDING |
| `fix/mobile-dependency-gate-current-lockfile-20261214` | `dd6b717589cba28e397d74a3467fe82ff1c2e650` | AUDIT_PENDING |
| `fix/mobile-login-aura-overflow-20261214` | `ea3fc932ceba0241a7560ddab14c719d62b033c0` | AUDIT_PENDING |
| `fix/neon-migration-target-identity-guard-20261115` | `ffc5ad3f099871ba81bd2225c9cbb1354945aea0` | AUDIT_PENDING |
| `fix/neon-pitr-sequential-branch-capacity` | `3076045a029d05fe4832408900a2cd7c162d84f3` | AUDIT_PENDING |
| `fix/neon-preview-acceptance-rebased-20261213` | `9d5794a66e936256ab23a507275010eff4c64e79` | AUDIT_PENDING |
| `fix/neon-preview-acceptance-target-20261213` | `953c39b9fc14ff1fb1b93367fb905741fcb525be` | AUDIT_PENDING |
| `fix/neon-preview-acceptance-target-main-20261213` | `38e4893de84ca9557e5cedb24f100d6a6d010d45` | AUDIT_PENDING |
| `fix/neon-preview-auth-bootstrap-20261213` | `3fbcc6d99adb5668ed24de9b5d43713eb32c9181` | AUDIT_PENDING |
| `fix/neon-preview-empty-http-db-20261214` | `5aa56d034e7767068b9075c48a42ba3c7a23cbf9` | AUDIT_PENDING |
| `fix/neon-recovery-one-slot-rebased-20261129` | `3076045a029d05fe4832408900a2cd7c162d84f3` | AUDIT_PENDING |
| `fix/owner-approval-retry-after-session-failure` | `98eb58e58bbd811283235317f0ad22b0974ea556` | AUDIT_PENDING |
| `fix/owner-approval-retry-rebased-20261213` | `2eb499073734c79f6af8860a409d98d764c07ccd` | AUDIT_PENDING |
| `fix/postgres-autopilot-schema-20261113` | `4dcd3d172598d605a1c89756ade8895b1dabe631` | AUDIT_PENDING |
| `fix/postgres-env-ca-file-20261211-r2` | `c67988c245e7063bc9a6550014474de89b69733d` | AUDIT_PENDING |
| `fix/postgres-env-ca-file-20261211-r3` | `6abaeab2fa8da5d0e1cc4d3a9ed4b77c2cf0cb7f` | AUDIT_PENDING |
| `fix/postgres-env-ca-file-20261211` | `09a5cce9c29d0ef8c59fbc00a76735dc29263abd` | AUDIT_PENDING |
| `fix/production-database-url-fail-closed-20261113` | `96171518b4965e58f5d7c683d8f153befb0f1fc7` | AUDIT_PENDING |
| `fix/production-hold-staged-gate-20261115` | `32f2e358959129ddeb1fefd0876bacc71d4d116e` | AUDIT_PENDING |
| `fix/production-release-gates-and-migration-verification-20261116` | `67ce5083b2bc2faee8580f3d0860cdfeca40b964` | AUDIT_PENDING |
| `fix/production-work-order-isolation-probe-guardrails-20261203` | `d6a59cf64dbc76c9e61cfed4ff984fdec861f863` | AUDIT_PENDING |
| `fix/read-only-migration-ledger-attestation-2026-11-12` | `f6fd8be439cd1ad868730bd88b79ad4f8c15cab8` | AUDIT_PENDING |
| `fix/release-attestation-explicit-fail-closed-20261130` | `e570865bc74b72e985462255ffcbc2850296e2e0` | AUDIT_PENDING |
| `fix/release-attestation-proof-fields-20261203` | `4408d5a6b7abe5c1aaf58e6c7211eec38d5d04c1` | AUDIT_PENDING |
| `fix/release-evidence-redaction-before-provenance-2026-11-18` | `f54e778809d2e8507ff0c38752c408fa5dccb3db` | AUDIT_PENDING |
| `fix/release-gate-deadlock-and-cleanup-20261113` | `f014841347ae503c31203356828af659bd832960` | AUDIT_PENDING |
| `fix/release-proof-i18n-display-main-20261208` | `03f3f5bf51e2fbb2ad8b11c68b307b59975833d0` | AUDIT_PENDING |
| `fix/runtime-postgres-tls-proof-2026-11-21` | `e6c9bfd7aebe79954bbe78dd58e6c40ff7917d2e` | AUDIT_PENDING |
| `fix/s3-s5-acceptance-current-main-20261204` | `6b6c50800eae9cd38032a85cc0cb62c4bb4e4acb` | AUDIT_PENDING |
| `fix/s10-buyer-branding-current-main-20261204` | `502f6027423bc19f1ec61652034ee7cc3f19695b` | AUDIT_PENDING |
| `fix/sbom-inventory-squash-stable-compare-20261204` | `0c29776b63dd6300115ebc8607dca75d6072cdc9` | AUDIT_PENDING |
| `fix/sbom-inventory-stable-source-anchor` | `fad0d9b384f2151147d3d91ab94ea97cf5ba7435` | AUDIT_PENDING |
| `fix/sbom-license-inventory-current-20261129` | `b5d6ea8d96aba063156aa56ea6ef674af9f14646` | AUDIT_PENDING |
| `fix/secure-release-base-ref-20261211` | `c2fe99d6bb28294e31aa2638f4edf5c9beac0b69` | AUDIT_PENDING |
| `fix/self-hosted-encrypted-atomic-recovery-20261130` | `859df57613795ef40f53697549f355ac4cfb7be6` | AUDIT_PENDING |
| `fix/signed-context-verifier-search-path-20261115` | `561cbe9be4d2e739df634bf68e9b2931ddae0097` | AUDIT_PENDING |
| `fix/signed-session-autobind-preview-2026` | `c21a141e257d12c740c5735806c22619add7bd85` | AUDIT_PENDING |
| `fix/sync-242-ledger-markdown` | `a29437ed122d87400dbcf1ce35afc0fa5c130148` | AUDIT_PENDING |
| `fix/team3-native-touch-target-audit-20261211` | `a18a850cf09af7de569ddeef2ffe7dd6e355078e` | AUDIT_PENDING |
| `fix/team3-notification-tenant-matrix-20261211` | `9b1a4e1457f05c0c4ce17474a2a1e463de45262f` | AUDIT_PENDING |
| `fix/team5-post-715-evidence-integrity` | `9e2e5c0ba4d24d78a1df14b10c61b2ad5c1d0e23` | AUDIT_PENDING |
| `fix/team5-token-permission-partial-evidence-20261208` | `0beacacefe3acf586dcb097e8121956d66c18be7` | AUDIT_PENDING |
| `fix/tenant-scoped-branding-20261211` | `f36306ba19d148a19719a36d47bf796dde02e070` | AUDIT_PENDING |
| `fix/turnkey-schema-owner-reconcile-2026-11-28` | `494f51b780e6be99e3df6f2ab4e0c61c6b392e83` | AUDIT_PENDING |
| `fix/ui-accessibility-current-main-20261203` | `e2cfbb7c34e4419259b749b00a089b2fca7b76be` | AUDIT_PENDING |
| `fix/work-order-isolation-b2-restore-20261203` | `5c75b6cbc77252187451579e88a31e55818070d0` | AUDIT_PENDING |
| `governance/closure-artifacts-20261210` | `2d4fa274099acb1baf96270fc0439cc1f277df34` | AUDIT_PENDING |
| `governance/closure-artifacts-main-rebind-20261211` | `a1019847235da200441c28129d3736a84b1ff69c` | AUDIT_PENDING |
| `governance/ledger-main-pointer-after-868-20261211` | `eec317f9cadb3f72433229da5986e7876ce04687` | AUDIT_PENDING |
| `governance/ledger-pointer-after-852-20261211` | `955c4f85fd73267fc3e6b84cdb6a46bb874e6ae3` | AUDIT_PENDING |
| `governance/ledger-pointer-after-854-20261211` | `b7f6e7299dc9848eba97a862d2b43b11aa02b8ea` | AUDIT_PENDING |
| `governance/reconcile-ledger-team2-team3-20261211` | `ee32822c200bd1a98761d05892367e5839ec71c5` | AUDIT_PENDING |
| `hardening/integrated-commercial-gates-20261116` | `b52f82d29a2c8d057e24a32e75b4aad5fad9cb63` | AUDIT_PENDING |
| `integration/contact-center-crm-migration-076-20261128` | `0de5f2534aa58088082a475ca0efd046cceefdc0` | AUDIT_PENDING |
| `main` | `2947c2fcefd222c966e23ebada4ba2846a713f0f` | RELEASE_REFERENCE |
| `manus/fix-secure-release-tag-signature` | `524ae274fe36f4692b3bb74b11367963e1ed68e1` | AUDIT_PENDING |
| `ops-closure-tasks` | `ccf2323a3d2b4eba50a9312238c8c6cdf12fb161` | AUDIT_PENDING |
| `opscore/stage7-stage8-20261202` | `97bcae33dd248e492d0d948b5a4e3cef6703af1e` | AUDIT_PENDING |
| `port/team5-signed-buyer-evidence-v3-20261208` | `02b373d5f3fb0e0f60cbebfdab118367fe829535` | AUDIT_PENDING |
| `product/buyer-feature-gap-matrix-20261212` | `723803b7926f26a6b30315a569d41de9a61564bb` | AUDIT_PENDING |
| `rebase/gates-17-19-25-189-20261210-fa58` | `c497b373e8648b6f0770ab929da9e09841cccff4` | AUDIT_PENDING |
| `rebind/ledger-1e39edc0-20261206` | `aa76c399c7452b13f04e2dd7c0a73ca63201baff` | AUDIT_PENDING |
| `release/secure-builder-provenance-8011bc55` | `67b47f162ea4d1a03937171edf4afa73df90a594` | AUDIT_PENDING |
| `release/v0.11.62.18-commercial-source-package` | `a7b972177ecceaf6336444997aa7452504f430c7` | AUDIT_PENDING |
| `replay/neon-preview-final-20261214` | `fe11d0a234e1992fe92d1a997363f65249008af0` | AUDIT_PENDING |
| `replay/supply-chain-main-20261214` | `693e359c47c6d95ce81ccd408ddbbb19855bef24` | AUDIT_PENDING |
| `section3-remaining-proofs` | `2c691db4e1ed9f1ffbaaab72eeb45348ea733b18` | AUDIT_PENDING |
| `security/strict-github-oidc-host-allowlist-2026-11-13` | `5f769eb2a0966fb9e9faf9fcff5def84d594b52f` | AUDIT_PENDING |
| `team-1/blocked-backup-recovery-closure` | `08cc0d1d16d4438bacd83674d599526846069c75` | AUDIT_PENDING |
| `team-1/security-database-closure` | `ee2247e69abd96f46ee7ccf42070d9a98f51f682` | AUDIT_PENDING |
| `team-1/security-database-closure-main-20261211` | `4880f9320c635290d385692ca09a701be7f59266` | AUDIT_PENDING |
| `team-3/white-label-tenant-demo-closure` | `5197dd3a0f43d52aba5f81790dac51b561b1a134` | AUDIT_PENDING |
| `team-4/release-legal-verification-closure` | `8356e542cb59b23b2a3e750baeab805825fc3ab9` | AUDIT_PENDING |
| `test/dispatcher-map-tenant-b-readiness-diagnostics-20261213` | `d495d96fed93fb6f21464d3e095a878b3122af7e` | AUDIT_PENDING |
| `test/item53-54-postgres18-archive-acceptance-20261212` | `85a10ff70918d15dd116dad34f9ffc96f906616c` | AUDIT_PENDING |
| `test/mobile-mission-cache-scope-isolation-20261210` | `70f1c8af263067b9e2e62bc586d9c70dd8b82a12` | AUDIT_PENDING |
| `test/mobile-sync-live-replay-conflicts-20261210` | `4c47b6213d8e0a35b58881bbae9bb51120b7bb06` | AUDIT_PENDING |
| `test/signed-tenant-context-67-operational-http-gate-20261116` | `690ba4aa686e8b9df307a5aedf9ea519351f5561` | AUDIT_PENDING |
| `verify/live-postgres-acceptance-ci-2026-11-27` | `df6fed1070001fcaa43c165b8ee509464589758b` | AUDIT_PENDING |
| `work/closure-ledger-consistency` | `91b4660fa6a44eb8222194f6f1a724679d7440ee` | AUDIT_PENDING |

## High-priority branch/PR provenance cases

| Candidate | Observed provenance | Initial disposition |
|---|---|---|
| `feat/global-supply-warehouse-customer-marketplace-20261213` / PR #1008 | Head `5b518fc13346adc586911e022b074790525caebd`; PR closed unmerged; 117 commits ahead / 10 behind current main from merge base `1e0b5ee047e248b52e560cbea885227e77484320`; 43 changed paths. | All 43 changed paths exist on current main. Supply-chain SQL 090 and 092 and the web supply-chain UI files have identical blob SHAs in main and this branch. The service and SQL 091 differ; main adds organization-scoped predicates to four stock-balance updates and has a broader nested-FK-trigger allowance. This is evidence that main contains the core capability with stronger safeguards, but remaining semantic differences across the 43 paths and all 117 commits remain under review. |
| `replay/supply-chain-main-20261214` / PR #1018 | Merged at `3adf6cfb529da8fbd6020a1ba4030c60b1b69a7c`; 46 files changed, 4,305 additions, 414 deletions. | Main contains the merged replay. PR #1008 remains a distinct divergent historical head; do not equate merge status with full feature equivalence. |
| `feat/opscore-enterprise-complete-20261212` / PR #983 | Merged at `bde3caae2a25900bf86ce2bedf858932e605d5e5`; 27 files changed, 845 additions. | Merged enterprise command/operations/evidence fabric; verify exact downstream integrations by platform. |
| `feat/enterprise-strategic-completion-20261213` / PR #1009 | Merged at `604f8d0ec393384bab316ae0e962790a6b808014`; 9 files changed, 786 additions. | Dispatch ranking/approval and enterprise strategic controls are on the merged path; cross-platform parity remains a separate gate. |
| `feat/mcp-contact-center-readonly-rebased-20261213` / PR #1016 | Merged at `069e192a8c195ffd763824210d31883d3768a307`. | Read-only, tenant-scoped Contact Center handoff queue added to MCP; provider readiness remains external. |
| `fix/mobile-login-aura-overflow-20261214` / PR #1027 | Open; one-line style fix; 21 successful checks, 7 skipped, 0 failed; no physical-device evidence and no independent review recorded. | INCOMPLETE pending review/merge decision and exact-main revalidation. |

## Follow-up required

- Complete ancestry and ahead/behind disposition for every one of the 259 branch refs.
- Complete semantic source review for all closed-unmerged PRs and branch-only commits.
- Resolve every `UNIQUE_FEATURE`, `SUPERIOR_IMPLEMENTATION`, `INCOMPATIBLE` and `EXTERNAL_DEPENDENCY` disposition before release.
- Append a per-feature provenance identifier and exact test/evidence references as the audit progresses.


| `feat/three-enterprise-control-systems-blueprint-20261212` / PR #979 | Head `bf0e0031ffcf2142f63c673f553d8107d43866f4`; closed unmerged; branch tree has one file absent from current main: `docs/architecture/THREE_ENTERPRISE_CONTROL_SYSTEMS.md`. | Unique architecture/acceptance blueprint covering Contact Center, Digital Twin and GIS; preserved verbatim with updated provenance in this audit PR as `docs/architecture/THREE_ENTERPRISE_CONTROL_SYSTEMS.md`. It is a target architecture, not proof of implementation. |

## Additional semantic/tree reconciliation — 2026-12-14

The following candidate heads were compared against the current main tree by exact Git blob SHA. “No branch-only paths” means every file path in that candidate tree exists in main; it does not alone prove runtime equivalence.

| Candidate branch | Branch-only paths | Main-only paths | Shared paths with different blobs | Initial result |
|---|---:|---:|---:|---|
| `feat/global-supply-warehouse-customer-marketplace-20261213` (PR #1008) | 0 | 3 | 33 | No file path is absent from main. Main and branch are byte-identical for migrations 090/092 and the supply-chain web UI JS. Main's `enterprise-supply-chain.js` adds organization-scoped predicates to four stock-balance updates; main's PostgreSQL 091 trigger permits safe nested FK UPDATE/DELETE actions while direct mutation remains blocked. Full semantic review of all 33 differing blobs and 117 unique commits is still pending. |
| `feat/opscore-enterprise-complete-20261212` (PR #983) | 0 | 61 | 69 | Main contains every path from the feature branch and has substantial later additions, including supply-chain migrations/services, buyer acceptance, cryptographic receipts, agent runtime, MCP and key-custody modules. |
| `feat/enterprise-strategic-completion-20261213` (PR #1009) | 0 | 31 | 48 | No branch-only paths; main contains later modules and updated implementations. |
| `feat/mcp-contact-center-readonly-tools-20261213` (PR #1007 source branch) | 0 | 36 | 50 | No branch-only paths; later rebased PR #1016 is merged and main has further modules. |
| `feat/three-enterprise-control-systems-blueprint-20261212` (PR #979) | 1 | 75 | 81 | One unique path, `docs/architecture/THREE_ENTERPRISE_CONTROL_SYSTEMS.md`, is preserved in this audit PR with historical/current provenance. |
| `feat/contact-center-first-response-sla-20261212` | 0 | 74 | 77 | No branch-only paths. Main `ai-contact-center.js` adds provider-adapter readiness/status reporting and explicit `externalDeliveryVerified: false`; main adds `contact-center-channel-adapters.js`, absent from the candidate branch. |
| `feat/digital-twin-snapshot-freshness-20261212` | 0 | 75 | 77 | No branch-only paths. The inspected `backend/web/digital-twin-room.js` blob is identical; main includes later additions. |
| `feat/dispatcher-live-trails-provider-readiness-20261212` | 0 | 75 | 81 | No branch-only paths; main has later files and revisions. Specific runtime semantics still require targeted tests. |
| `feat/enterprise-provider-readiness-contracts-20261212` | 0 | 75 | 79 | No branch-only paths. Main has a dedicated contact-center channel-adapter module; the inspected provider branch did not contain that module. |
| `feat/financial-portfolio-report-20261212` | 0 | 77 | 84 | No branch-only paths; the inspected `backend/src/financial-portfolio-report.js` blob is identical between branch and main. |

### Open PR #1027 review state

- PR #1027 has **zero submitted reviews** at the snapshot.
- Its 28 checks are complete: 21 SUCCESS, 7 SKIPPED, 0 failed.
- It remains open. No merge was performed; an independent review and affected-check revalidation are still required.

### Scope boundary

These ten tree comparisons are targeted high-value branch checks, not a substitute for ancestry and semantic review of all 259 refs and all 1,000 PR records. All other branch refs remain listed above with `AUDIT_PENDING` until individually reconciled.
