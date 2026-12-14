# Branch Harvest 042 — closure/items-89-91-exact-main-acceptance-20261212

- Repository: mosamiryamany-hub/opscore-platform
- Recorded / observed head: 5dc70dd689885cc248c72579254505cb8505a6ef
- Comparison target main: 7124c7992e77a95e8ee3d20df51f1be61e7bd766
- Merge base: bde3caae2a25900bf86ce2bedf858932e605d5e5
- Compare: 6 ahead / 45 behind; 6 commits ahead; diverged.
- Changed paths: tests/backup-archive-acceptance.sh; tests/self-hosted-local-acceptance.sh; tests/team1-concurrent-pg-dump-acceptance.sh
- Initial classification: HOLD_FOR_EVIDENCE
- Review status: SECOND_PASS_REVIEWED; FULL_DEPENDENCY_AND_ARTIFACT_SWEEP_PENDING — not a deletion authorization and not a feature acceptance.

## Value and evidence assessment

Expanded disposable Docker restore/backup acceptance (217 added lines in self-hosted test) and archive/concurrent dump probes. Potentially valuable test hardening; no claim of exact-head execution yet.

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

The two other changed acceptance scripts are byte-for-byte present on main:
- `tests/backup-archive-acceptance.sh`: blob `19d5a15eac1b4c53696cae9cdef97b94bd3fc641`.
- `tests/team1-concurrent-pg-dump-acceptance.sh`: blob `1ea872ce0d671da3e0ef589195cc589bab029f73`.

These are not branch-unique and must not be counted as harvest value. The remaining candidate is the changed `tests/self-hosted-local-acceptance.sh` (branch blob `ec6d3c05d1a214ad00f9bee3b89be4fc4263ebf2`, main blob `f964d9096c6582aa3c5661c9617e3b3854375537`). Review the exact diff against branch 043 and main before deciding whether any distinct assertion/fault scenario is worth extracting.


## Addendum — PR lifecycle and current disposition

- Disposition: `MAIN_STRONGER / SUPERSEDED`
- PR / merge evidence: PR #985 was closed unmerged; its comment says superseded by PR #987, which reapplied the acceptance changes to newer main. The #985 shell script is shorter than current main and omits the newer connection-exhaustion and authenticated post-restore business transaction coverage. PR #984 was also closed unmerged as superseded by #985. No unique feature is accepted from this branch.
- Branch deletion: NOT AUTHORIZED by this audit. A deletion recommendation remains conditional on checking open PRs, workflow branch filters, dependent branches, external run/artifact references, and confirming the branch head has no unharvested content.
- This addendum does not authorize changes to main or to the protected closure ledger.


## PR-head workflow evidence snapshot
9 PR-event workflow runs: 7 SUCCESS, 2 FAILURE. Failed run 49032131538 (S3-S5 PostgreSQL 18/Self-hosted Closure Acceptance) failed its local-runtime-acceptance job; failed run 49032131294 (Self-hosted Docker acceptance) failed the same acceptance step. Job log ends with BOOTSTRAP_FAILED: BOOTSTRAP_DATABASE_ROLE_NOT_ALLOWED. Archive acceptance, WAL PITR, DR, CodeQL, Security, Vercel and OpsCore CI were successful. This is a concrete reason not to accept the branch variant.



## Live revalidation supplement — 2026-12-14

- Live ref verification: branch head `5dc70dd689885cc248c72579254505cb8505a6ef` matches the recorded SHA. Compared with main `7124c7992e77a95e8ee3d20df51f1be61e7bd766`: merge-base `bde3caae2a25900bf86ce2bedf858932e605d5e5`; branch ahead 6 / behind 45.
- Complete compare file inventory: `tests/backup-archive-acceptance.sh` (+1); `tests/self-hosted-local-acceptance.sh` (+217); `tests/team1-concurrent-pg-dump-acceptance.sh` (+1). The two one-line script changes were previously verified exact-blob matches on main. The candidate self-hosted script is blob `ec6d3c05d1a214ad00f9bee3b89be4fc4263ebf2` (610 lines) vs main `f964d9096c6582aa3c5661c9617e3b3854375537` (730 lines); current main has broader connection/resource checks and the accepted post-restore authenticated transaction path. It is a competing older test variant, not additive harvest value.
- Exact-head runs: 9 total, 7 success / 2 failure. Failures: run `49032131538`, job `150818371117`; run `49032131294`, job `150818369388`. Both terminate with `BOOTSTRAP_FAILED: BOOTSTRAP_DATABASE_ROLE_NOT_ALLOWED` after DNS/network fault probes. This is a failed acceptance execution; do not represent the run set as full acceptance.
- PR #985 closed unmerged 2026-12-12 and comment explicitly says superseded by #987; #987 was separately closed unmerged after additional post-restore failure/fix attempts. No PR review submissions were returned for #985/#987.
- Branch reference remains in main provenance inventory as `AUDIT_PENDING`; external dependencies remain outside the scope of repository indexed search.
- Disposition remains `MAIN_STRONGER / SUPERSEDED`; no extract, merge, or deletion authorization.
