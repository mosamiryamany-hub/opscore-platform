# Branch Harvest 041 — closure/items-82-86-118-119-evidence

- Repository: mosamiryamany-hub/opscore-platform
- Recorded / observed head: 99e6a51ff9929742ed45828c7bba534ebcbe4bae
- Comparison target main: 7124c7992e77a95e8ee3d20df51f1be61e7bd766
- Merge base: a23b1f561cfca990308b358ec8003c45dab2c131
- Compare: 8 ahead / 111 behind; 8 commits ahead; diverged.
- Changed paths: .github/workflows/self-hosted-local-acceptance.yml; backend/test/item119_offline_resend_idempotency.test.js; mobile/scripts/sync-scope-isolation.test.mjs; mobile/src/sync-scope.js; tests/self-hosted-local-acceptance.sh; license/SBOM metadata
- Initial classification: HOLD_FOR_EVIDENCE
- Review status: SECOND_PASS_REVIEWED; FULL_DEPENDENCY_AND_ARTIFACT_SWEEP_PENDING — not a deletion authorization and not a feature acceptance.

## Value and evidence assessment

Strong candidate value: offline resend idempotency contract; mobile sync scope isolation helper/test; isolated disposable self-hosted acceptance. Must compare source/test against main and validate exact-head workflow.

## Scope and disposition

- Do not copy or merge changes to main under this harvest task.
- Do not modify UNIFIED_CLOSURE_LEDGER_242.json or its Markdown projection.
- Any independently useful source, test, workflow, or evidence document must be assessed file-by-file against the exact current main tree and its provenance.
- No local test execution, exact-head CI run, production acceptance, or buyer acceptance is claimed by this report unless separately linked and verified.
- Branch deletion remains NOT_AUTHORIZED. A later deletion candidate requires confirmation that no unique code, workflow, evidence, open PR, external artifact, or dependent branch relies on it.

## Required remaining checks

1. Fetch complete commit history including merge commits and inspect each commit diff.
2. Inspect full changed-file contents and compare blobs against main (not only cherry-pick equivalence).
3. Inspect PR state, reviews, checks, workflow runs and artifact provenance.
4. Execute or verify relevant tests against this exact branch head where permitted.
5. Re-read main SHA before final classification; rerun comparison if it changes.
6. Replace SECOND_PASS_REVIEWED; FULL_DEPENDENCY_AND_ARTIFACT_SWEEP_PENDING only when every check above has a recorded result.
 

## Addendum — exact blob comparison against current main

Verified Git blob SHA equality against main for:
- `backend/test/item119_offline_resend_idempotency.test.js`: `23fae477d41aeb9fbfed5851169f9ab3c3ef79fb` on both refs.
- `mobile/scripts/sync-scope-isolation.test.mjs`: `bc3337540c6f9c09f22fa945c4032c60ca67f5b9` on both refs.
- `mobile/src/sync-scope.js`: `90cbb02143f4fff2d42ef70e3740218a1303f5af` on both refs.
- `.github/workflows/self-hosted-local-acceptance.yml`: `31e472d5e2a8b73fcdfb878b7596459503f66ca5` on both refs.

Therefore these three proposed code/test assets and the workflow are already exactly present on main; they are not branch-unique. The remaining distinct candidate is `tests/self-hosted-local-acceptance.sh` (branch blob `21c909d4fd52837c6812c9a6354e776c6037380c`, main blob `f964d9096c6582aa3c5661c9617e3b3854375537`). It needs full diff review and exact-head workflow evidence. The branch's apparent headline value (items 118/119) is therefore already on main; only the self-hosted script delta remains potentially extractable.


## Addendum — PR lifecycle and current disposition

- Disposition: `MAIN_STRONGER / ALREADY_MERGED`
- PR / merge evidence: PR #929 merged 2026-12-12 at merge commit 7ab7b04324dd73580e378510f4885766941052ab. Its title covers host lifecycle, sync-scope isolation and offline resend evidence. The changed implementation/test/workflow blobs were also confirmed identical to current main; the branch's self-hosted shell script is an older, shorter version. No branch-exclusive product feature remains.
- Branch deletion: NOT AUTHORIZED by this audit. A deletion recommendation remains conditional on checking open PRs, workflow branch filters, dependent branches, external run/artifact references, and confirming the branch head has no unharvested content.
- This addendum does not authorize changes to main or to the protected closure ledger.


## SBOM/license artifact correction
The branch's license inventory and SBOM files are not exact blob matches to current main, but they are older generated snapshots, not new product functionality. The branch inventory references source commit cbc8ed688bfe... and SBOM blob cd467400...; current main's inventory references later source commit 8e64ebef... and SBOM blob 5dcc2fb.... Both report 534 components, 15 distinct license expressions and zero unclassified. SBOM generation result timestamps are 07:22:56Z on the branch versus 08:49:41Z on current main. mobile/package.json is an exact blob match. The license text/index and generated SBOM/inventory differences are therefore superseded provenance regeneration; do not transplant the branch copies.


## PR-head workflow evidence snapshot
11 PR-event workflow runs observed on the branch head; all 11 completed SUCCESS (OpsCore CI, Android release/preview, Closure Security, DR, Section 7, CodeQL, Self-hosted Docker, Team 3 mobile/deployment and Vercel). This confirms historical checks ran, not that every result remains valid on current main.



## Live revalidation supplement — 2026-12-14

- Live ref verification: branch head `99e6a51ff9929742ed45828c7bba534ebcbe4bae` matches the recorded SHA. Compared with main `7124c7992e77a95e8ee3d20df51f1be61e7bd766`: merge-base `a23b1f561cfca990308b358ec8003c45dab2c131`; branch ahead 8 / behind 111.
- Complete compare file inventory returned by GitHub: `.github/workflows/self-hosted-local-acceptance.yml`; `backend/test/item119_offline_resend_idempotency.test.js`; `docs/commercial/THIRD_PARTY_LICENSES.txt`; `docs/commercial/THIRD_PARTY_LICENSES_INDEX.json`; `docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json`; `docs/sbom/SBOM_GENERATION_RESULT.json`; `docs/sbom/opscore-v0.11.62.cyclonedx.json`; `mobile/package.json`; `mobile/scripts/sync-scope-isolation.test.mjs`; `mobile/src/sync-scope.js`; `tests/self-hosted-local-acceptance.sh`.
- Corrected exact-blob check: `mobile/package.json` is identical on branch and main (blob `9fbe67f9c090a0c4565a66c6c884053f8cb082c9`). Existing prior blob findings remain: the mobile implementation/test and self-hosted workflow are already present on main; generated license/SBOM is older provenance. The one materially different shell script is branch blob `21c909d4fd52837c6812c9a6354e776c6037380c` (393 lines) vs main blob `f964d9096c6582aa3c5661c9617e3b3854375537` (730 lines). Main includes later post-restore authenticated customer/work-order transaction checks; the branch script is the shorter older variant. No extraction is recommended.
- Exact-head PR-event runs: 11/11 success; run IDs include DR `48952887102` and S3-S5/PG18 `48952887159`. This historical CI result does not override the current-main script comparison.
- PR #929 merged 2026-12-12 at `7ab7b04324dd73580e378510f4885766941052ab`. Submitted review endpoint returned zero formal PR reviews.
- Artifact retention observed: DR artifact `16607781822` expires 2027-01-11; S3/S5 artifacts `16607549059`, `16607029476`, `16606929543`, `16606824887` expire 2026-12-26; `16607019382` expires 2027-01-11. They remain hosted on GitHub at this check; they were not downloaded or independently archived in this continuation.
- Branch name remains indexed in main's `docs/architecture/BRANCH_HEAD_COMMIT_PROVENANCE.md` as `AUDIT_PENDING`. External deployment, local-clone, and external workflow dependency surfaces are not fully enumerable from this repository search.
- Disposition remains `MAIN_STRONGER / ALREADY_MERGED`; deletion is not authorized.
