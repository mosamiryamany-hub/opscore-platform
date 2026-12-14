# Batch 013 — Branch-only Commit Inventory

Reference: `main` at `7124c7992e77a95e8ee3d20df51f1be61e7bd766`. The following are the first `ahead_by` commits returned by the GitHub commits endpoint for each exact branch head, newest first. Counts match the compare result's ahead count. This inventory preserves full SHAs and commit subjects; it does not imply every commit is feature-bearing (merge commits are included where GitHub counts them).

## 245 — security/strict-github-oidc-host-allowlist-2026-11-13 (3)
- `5f769eb2a0966fb9e9faf9fcff5def84d594b52f` — ci: run PostgreSQL acceptance for OIDC security changes
- `132134e934726cb456095793fbd6681c162b4243` — test(security): reject unlisted GitHub OIDC subdomains
- `e4ef6b8b303cab74e72bc62d1d5c0b47e2677dab` — fix(security): enforce explicit GitHub OIDC host allowlist

## 246 — team-1/blocked-backup-recovery-closure (7)
- `08cc0d1d16d4438bacd83674d599526846069c75` — docs(team-1): align backup acceptance with EVIDENCE_INDEX honesty
- `03c10f329cbee3aabe1a8339e7509f49eeb53a9a` — merge(main): sync closure/team-1-blocked-backup-recovery-20261211 with main a982401 preserving 109 branch paths
- `a9824016ca0dba913f85521b5ee2e0565b9c5154` — feat(map): dispatcher map makes no third-party request unless the deployment opts in (items 109, 111) (#920)
- `c23947f736ffbdb91cc5620d35bd1c64de9cd00a` — docs(closure): record 195 as closed and the exact blocker on 148 (#918)
- `66fe4ddf7c667af623dab4e0aa28bb1b655fe898` — docs(closure): close 195 with the container scan on main ebfaa50 (#917)
- `e17a4210f9f4e97727b192af03f71072e5f3b175` — docs(team-1): state the two remaining caveats precisely
- `56c02bdb2f424d54cf028bba194377f7383a0adc` — docs(team-1): close item 71 with real cron schedule and delivered alerts

## 247 — team-1/security-database-closure (2)
- `ee2247e69abd96f46ee7ccf42070d9a98f51f682` — test(security-db): real PostgreSQL 18 acceptance gates for items 14/15/26/29/40/42
- `add7a53dd4eb2e89c92d02ca70d3655dfde017ef` — test(security-db): real PostgreSQL 18 acceptance gates for items 14/15/26/29/40/42

## 248 — team-1/security-database-closure-main-20261211 (3)
- `4880f9320c635290d385692ca09a701be7f59266` — test(db): exclude extension-owned relations from application ownership gate
- `775cd82bd8fee5d8cbf1c25f0a4b87634795fcb2` — fix(db): verify HMAC RLS contract as dedicated owner role
- `4ccc21554080110f88e3773a3995512dc9357620` — fix(security): harden HMAC key RLS and run Team-1 PG18 acceptance

## 249 — team-3/white-label-tenant-demo-closure (1)
- `5197dd3a0f43d52aba5f81790dac51b561b1a134` — test(team3): document white-label tenant and demo boundaries

## 250 — team-4/release-legal-verification-closure (7)
- `8356e542cb59b23b2a3e750baeab805825fc3ab9` — merge main into team4 release verification after closure report refresh
- `141b3784bae32878801dddc406ef6e16640caa70` — docs(closure): rebind reports to verified main baseline
- `c2e73659585aa1bbdf409e8b833c037abcc3e74b` — docs(release): record final integrated CI evidence
- `9ce976571a360c77fb24a0e97f7dec731e1e4879` — Merge remote-tracking branch 'origin/main' into team-4/release-legal-verification-closure
- `7afbba7aedb21630ead6a5b2ad96625496cdcf59` — docs(release): record final PR verification results
- `cb8af8171b657b9a37c90aa7dcab7909c5855626` — fix(security): close Team-1 database acceptance gates
- `19ce0ae017b79303d62a68f0a785039a05b49d8f` — Merge remote-tracking branch 'origin/main' into team-4/release-legal-verification-closure

## 251 — test/dispatcher-map-tenant-b-readiness-diagnostics-20261213 (1)
- `d495d96fed93fb6f21464d3e095a878b3122af7e` — test: capture tenant B dispatcher map readiness diagnostics

## 252 — test/item53-54-postgres18-archive-acceptance-20261212 (2)
- `85a10ff70918d15dd116dad34f9ffc96f906616c` — test(backup): verify pg_dump artifact and empty database archive
- `e6298dcdbd502123aa55db5865686c696fb8e2a0` — test(backup): add PostgreSQL 18 archive acceptance workflow

## 253 — test/mobile-mission-cache-scope-isolation-20261210 (1)
- `70f1c8af263067b9e2e62bc586d9c70dd8b82a12` — test(mobile): assert server user organization cache isolation

## 254 — test/mobile-sync-live-replay-conflicts-20261210 (1)
- `4c47b6213d8e0a35b58881bbae9bb51120b7bb06` — chore: rebase PR #841 changes onto 99ce46a

## 255 — test/release-attestation-exact-ref-20261214 (1)
- `5e5ed80e1759bd875acd330f650f8e5715293e3b` — test(release): rebase exact-ref attestation regression onto latest main

## 256 — test/signed-tenant-context-67-operational-http-gate-20261116 (1)
- `690ba4aa686e8b9df307a5aedf9ea519351f5561` — test(security): enable operational signed routes in real postgres gate

## 257 — verify/live-postgres-acceptance-ci-2026-11-27 (28)
- `df6fed1070001fcaa43c165b8ee509464589758b` — test(ci): verify PostgreSQL acceptance timeout is scoped to live target
- `22aba698fec2a03d574b642bd3f55ed1628e6171` — fix(ci): give live PostgreSQL acceptance its bounded integration timeout
- `e3ecc487854f204733319b3842db64a99acf58ee` — fix(ci): validate actual line breaks before registering secret masks
- `b697ac5b0160590b62f8a741abe3c645394133a4` — fix(ci): seed disposable acceptance branches from current migration baseline
- `a69e925306c7609a102d29d7efeb9bbab104964f` — fix(ci): remove late secret masker step that logged inherited credentials
- `4763a6ecd372d50ee6f7e046e92fbea45305102d` — test(ci): syntax-check disposable PostGIS schema verifier
- `f3aa5a5271fa87b9a5b7df4069303b30648ffea9` — test(ci): verify migrated PostGIS tenant schema on disposable Neon branch
- `bffdcd3c8ba14cd14e1d6e65d927263f9340aeee` — fix(ci): expose exact ephemeral branch identity to guarded migration runner
- `3eff46c09f5934a04590c255c4be58d1e8245627` — fix(ci): mask disposable Neon credentials before logging and migrate child branch
- `ed1ddf5db6d7056072ef425379e9dd1cbd5ecf89` — test(postgres): remove duplicated OPSC_TEST_SCRYPT_N after rebase onto main
- `f256bf4d5be4f53f8490fa844ef3ffc44dc3f139` — ci: use Node 24 compatible pinned github-script
- `5b410fb8ab34137d36dd384513884e77792ff57e` — security(ci): mask ephemeral Neon credentials with Actions toolkit
- `958189d15c9b498e98045b045a0652860c68bccc` — test(postgres): align cleanup allowlist with isolated matrix database
- `fa5a8056b4bf9f35a90b3ae1692a31a5664fe1f6` — security(postgres): reject pooled acceptance endpoints
- `972fdaa0e1495dd2b4237d0588329736aabcb8c3` — test(rls): bind matrix fixtures to exact disposable database
- `b78e344259f86034c07b02455baaefd58991c751` — test(postgres): fix isolated HMAC seed and preserve diagnostics
- `e85403a9e1c4db2096ea96050c2076ef2459e011` — ci(neon): seed ephemeral HMAC key into isolated acceptance branch
- `b2cd1cc429e801828f48d448d3b9f7c86c585d08` — test(ci): enforce disposable signing key target guard
- `ba44126d3678ddc09813bb2eb94b11a88bc14890` — ci(security): seed one-run HMAC verifier key in disposable Neon branch
- `53a78c3466c65211dbfb31f401f133b52ed46099` — test(ci): report partial TAP output cleanly on test timeout
- `b9ee828d298c3cd76d99cc9468b0edf839563150` — test(rls): provision fixtures with separate owner role
- `e758d69993c4ec797d42bf9a15fe5685f59c7977` — test(postgres): isolate bootstrap via verified owner process
- `11a59a56d0ad82d970ead70187817d0ea1fb4249` — ci(test): parallelize independent suite while serializing Neon probes
- `5e5b9bf6edacc85481e92347ace7dac51f3220a1` — test(ci): isolate live PostgreSQL tests from parallel suite
- `5821c2e4ab2269ed1751e16f412e36b12c3ce816` — test(ci): allow full tenant isolation matrix duration
- `78636c59f49f304e61d166694d1fbfa614becbb5` — ci(postgres): generate ephemeral signing key for acceptance fixtures
- `0c1fca1aaa03032b6f43d53f649c18c9303f100d` — ci(postgres): require disposable Neon acceptance coverage
- `334ff973adf150f4fd94b1053c083437e5ccba8f` — ci(postgres): add isolated Neon acceptance lifecycle

## 258 — work/closure-ledger-consistency (1)
- `91b4660fa6a44eb8222194f6f1a724679d7440ee` — docs(closure): close 222 and 226 on the PostGIS acceptance run, pin the rest

## Inventory note

The API's per-branch commit list was fetched with `per_page=100`; the first `ahead_by` entries were recorded here. This records every commit GitHub counted as ahead of the selected merge-base, including merge commits. It is not a full ancestor history dump.
