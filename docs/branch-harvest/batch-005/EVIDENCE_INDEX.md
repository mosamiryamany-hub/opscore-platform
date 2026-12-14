# BATCH 005 — Evidence Index

- Reference main: `7124c7992e77a95e8ee3d20df51f1be61e7bd766` — live via `git ls-remote` at round start; re-verified unchanged at round end.
- Method per branch: `git fetch` → live SHA read → `git merge-base --is-ancestor` → `git rev-list --count` both directions → `git cherry main <branch>` (patch-id uniqueness) → `git diff --name-status main...branch` → per-file `git cat-file blob` byte comparison branch-vs-main.
- Ledger status reads: `git show main:docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` — items 47,48,59,60,64,66,67,68,69,70,71,72,73,74,75,77,78,79,80,81,84,111,116,117,167,191,195,196,198,205,224,225 all **CLOSED** on main except **129 (BLOCKED, kept explicit by branch 096 — consistent with main)**. The ledger itself was NOT modified.
- Existence checks on main: `OWNER_INPUT_REQUESTS_2026-12-11.md` ABSENT · `TEAM_4_FINAL_CLOSURE_REPORT_2026-12-12.md` ABSENT · `observability/test/verify-alert-delivery.test.js` ABSENT · `dast-baseline.yml` / `container-vulnerability-scan.yml` / `container-vuln-exceptions.json` / `generate-third-party-licenses.js` / `audit-native-acceptance.mjs` / `ITEMS_111_116_117_RUNTIME_EVIDENCE` PRESENT.
- Forbidden operations check: zero writes to main, zero ledger edits, zero PRs/merges, zero branch deletions, zero history rewrites — all writes land on `harvest` only.

## Report set SHA-256
- `BATCH_005_EXECUTIVE_REPORT.md` sha256 `3cecfc0db3ef7dc96088d045c535d232402afd6f140735b7ccb812c860c18dc4`
- `BRANCH_081_REPORT.md` sha256 `09c9e7bc8d0cde6669f6c3dd6eb481c93f784181077b6407af4a9750053ddbab`
- `BRANCH_082_REPORT.md` sha256 `a1780027b92756b0074560eb776a73879ec1c71d4f84a46fc1f247258ad6070f`
- `BRANCH_083_REPORT.md` sha256 `e144010ad2c7afeeefb010222a73deef7c7a404184a364e1f33f0fa4f65d6e73`
- `BRANCH_084_REPORT.md` sha256 `8dfa77b343134018bd348eb0c72796f4f9d99515eccc7e95fc60d1d7e136b0f6`
- `BRANCH_085_REPORT.md` sha256 `7943fd727c1c0b65c61223b8f646fa7ccb069b56c07c02886502a7e88e806bbc`
- `BRANCH_086_REPORT.md` sha256 `346a50b322be32f6dcf676eba4feb69d3ddcd67f837d5a32a6d2c95699140c3b`
- `BRANCH_087_REPORT.md` sha256 `9c3ca0e5358ae192fdbe040d80ac01a29f0edc2850f7746a827d3cac494ae547`
- `BRANCH_088_REPORT.md` sha256 `6746e0ad61dfeba5d0e516ec385d7463f1f102c0ff1907be4a1a4b80e2b360d4`
- `BRANCH_089_REPORT.md` sha256 `e48f64e71ed261ea4061e5e398addbcd8563279d394ff3870f9e22e7b5e65e60`
- `BRANCH_090_REPORT.md` sha256 `0205af3923472069f43200078a20915c82f4ddba4f2a6143cc8b5d43abbd0d8b`
- `BRANCH_091_REPORT.md` sha256 `2b9bb80eef03929f0ca20193e5ed7786932638a10410e2a21313cbdb5ca4d356`
- `BRANCH_092_REPORT.md` sha256 `8027dd3da001828baea1f2dc87867e4fe7eb3bca26e06bbe8e6bcee5f1beef7c`
- `BRANCH_093_REPORT.md` sha256 `e2848e47d1140838c3fa1315f7080f0bae4cedc7bda2018ae4ece38c92eb8a04`
- `BRANCH_094_REPORT.md` sha256 `a43a108c53015968424111f60534ee068cb7b88b179b60ea1105a027aa583ad5`
- `BRANCH_095_REPORT.md` sha256 `b26afb1869451332d9f64efbc011f75818466a1ed56754a57fe0a70a0c9d4235`
- `BRANCH_096_REPORT.md` sha256 `84d0a15da679d3ad7c41cf1c3955f018e537829001f06776c324f7bcc8e32cc4`
- `BRANCH_097_REPORT.md` sha256 `65b74609c89b8d35ba74acb7048ddb0bd61ca84cb988ed6473da4d09622c67d5`
- `BRANCH_098_REPORT.md` sha256 `d0d3d56481e5e004ba743fd9e72b808eb21fbc3cbfb3a87d9bcbe3993b296f1e`
- `BRANCH_099_REPORT.md` sha256 `795c989bd9e937c4f2012fb361478ccb64aa42e8720cd1f0c56edadec93e2750`
- `BRANCH_100_REPORT.md` sha256 `556a39b7dcb7dc57c41bbc5c3058b60aee26f618fa0b0f3bde532e47b032cee4`
- `BRANCH_INVENTORY.md` sha256 `c817735dfe307570fc09a8a4523a7bd98abe97864ed9f0007473b307a117999a`
- `DEPENDENCIES_AND_RISKS.md` sha256 `5a3201dd3ae45c982ca0edb56738044567469dae492ae186b53e1c6a5be0ae73`
- `DUPLICATES_AND_OVERLAPS.md` sha256 `62b4b88d83686af2aa17d0aa5eb9436c35e3fa3ec7181a44d0cc072284cb1832`
- `EVIDENCE_INDEX.md` sha256 `190127326de18ae2613b62f7f8ec24941c4148b18e2e0a4f585ad8a510ae43ca`
- `FEATURE_PARITY_MATRIX.md` sha256 `57c8774976d9d42beec1b02e8a55ec592cf576c04bb1ec53bb88686f76984066`
- `MAIN_ALREADY_CONTAINS.md` sha256 `171c0e492b8dff72e488c551d530b88d89622bf167f7c1400f7e38368139ddac`
- `STRONGER_THAN_MAIN.md` sha256 `3d715769526639f08b90190eb37e6c99bd90df63339d90f4decb148d7689bb6c`
- `UNIQUE_FEATURES.md` sha256 `b099d387916a34038b9fcdb948a5fe8dbfec734dc834599b63c9b5da741931f9`
