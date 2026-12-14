# Branch Harvest 043 — closure/items-89-91-fault-stress-acceptance-20261212

- Repository: mosamiryamany-hub/opscore-platform
- Recorded / observed head: 8ab530439e2278b506ff58d3279a66443edd8285
- Comparison target main: 7124c7992e77a95e8ee3d20df51f1be61e7bd766
- Merge base: 7c9e9b6d78dac86b156a3a98e83ffea93cfa3f97
- Compare: 6 ahead / 46 behind; 6 commits ahead; diverged.
- Changed paths: tests/self-hosted-local-acceptance.sh
- Initial classification: HOLD_FOR_EVIDENCE
- Review status: SECOND_PASS_REVIEWED; FULL_DEPENDENCY_AND_ARTIFACT_SWEEP_PENDING — not a deletion authorization and not a feature acceptance.

## Value and evidence assessment

Adds 108 lines to self-hosted acceptance; described change passes DB endpoint into probe container using docker compose exec -e. Needs exact diff against 042/main and fault-injection coverage audit.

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

The only changed path is `tests/self-hosted-local-acceptance.sh` (branch blob `2d7d9e4b733aebe4cd4d29c9802e7d5cbc808322`; main blob `f964d9096c6582aa3c5661c9617e3b3854375537`). This is distinct from branch 042's version (blob `ec6d3c05d1a214ad00f9bee3b89be4fc4263ebf2`). It is therefore a competing test-script variant, not automatically additive. A three-way diff (main vs 042 vs 043) and test-run provenance are required. No exact-head run is claimed.


## Addendum — PR lifecycle and current disposition

- Disposition: `MAIN_STRONGER / SUPERSEDED`
- PR / merge evidence: PR #984 was closed unmerged and explicitly superseded by #985. The branch script is a shorter variant than current main and omits the authenticated post-restore business transaction and expanded connection/resource acceptance. Its network check is less diagnostic than main's reconnect verification. Do not extract this variant.
- Branch deletion: NOT AUTHORIZED by this audit. A deletion recommendation remains conditional on checking open PRs, workflow branch filters, dependent branches, external run/artifact references, and confirming the branch head has no unharvested content.
- This addendum does not authorize changes to main or to the protected closure ledger.


## PR-head workflow evidence snapshot
7 PR-event workflow runs observed; all 7 completed SUCCESS (Self-hosted Docker, OpsCore CI, S3-S5 acceptance, Security, DR, CodeQL, Vercel). Despite successful historical CI, the script is a shorter competing variant and current main contains stronger post-restore transaction and resource/connection checks.



## Live revalidation supplement — 2026-12-14

- Live ref verification: branch head `8ab530439e2278b506ff58d3279a66443edd8285` matches the recorded SHA. Compared with main `7124c7992e77a95e8ee3d20df51f1be61e7bd766`: merge-base `7c9e9b6d78dac86b156a3a98e83ffea93cfa3f97`; branch ahead 6 / behind 46.
- Complete compare file inventory: only `tests/self-hosted-local-acceptance.sh` (branch blob `2d7d9e4b733aebe4cd4d29c9802e7d5cbc808322`, 501 lines; main blob `f964d9096c6582aa3c5661c9617e3b3854375537`, 730 lines). This branch-specific version adds ENOSPC/DNS/DB-down injection and cgroup pressure probes but explicitly says connection exhaustion remains untested. It is still missing the later authenticated post-restore customer/work-order path in main. Treat as competing/older acceptance script, not a net improvement.
- Exact-head runs: 7/7 success. Green CI does not make this script superior to main or establish an untested connection-exhaustion scenario.
- PR #984 was closed unmerged and explicitly superseded by #985. Formal review endpoint returned no submitted review.
- Branch name remains in main provenance inventory as `AUDIT_PENDING`; external dependencies have not been proven absent.
- Disposition remains `MAIN_STRONGER / SUPERSEDED`; no extraction or deletion authorization.
