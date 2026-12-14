# Branch 255 — test/release-attestation-exact-ref-20261214

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `5e5ed80e1759bd875acd330f650f8e5715293e3b` · Ahead/behind: **1 / 5** · 2 modified files / 7 line changes.
- Classification: **UNIQUE_PARTIAL (NARROW REGRESSION TEST) / HOLD_FOR_REVIEW**.
- Exact-head runs: #49273185193 Closure Security/Observability SUCCESS; #49273185234 DR Operational Acceptance SUCCESS; #49273185259 CodeQL SUCCESS.
- The only new commit is a rebase of an exact-ref release-attestation regression onto latest main. It touches `backend/test/release-artifact-attestation.test.js` and `docs/security/PRIVATE_RELEASE_ARCHIVE_SIGNATURE.md`; the test validates artifact digest/size, source commit, pipeline identity, and explicitly prevents build-time output from claiming production acceptance or distribution authorization.
- Main has the broader attestation implementation and most of the test body; the remaining seven-line difference is narrow. The branch is close to current main (behind 5) but this does not establish that the exact assertions are absent from later main code without direct test-level diff review.
- Action: preserve as a small regression-test candidate; port only if the assertion is still missing from main. Do not treat successful CI as a production release certification.
- Dependencies: release artifact writer, CI identity variables, signature/attestation verification and legal authorization.
- No changes to main, PR state, deployment, or closure ledger.