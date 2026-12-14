# Branch 255 — test/release-attestation-exact-ref-20261214

- Batch: 013 · Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Head: `5e5ed80e1759bd875acd330f650f8e5715293e3b` · Ahead/behind: **1 / 5**.
- Classification corrected after direct current-main blob comparison: **MAIN_STRONGER / INTEGRATED**.
- The two changed paths in the branch, `backend/test/release-artifact-attestation.test.js` and `docs/security/PRIVATE_RELEASE_ARCHIVE_SIGNATURE.md`, have exactly the same Git blob SHAs on current main as on this branch:
  - test blob: `15836af079debbf927738dce9d7418f01e150ce9`
  - documentation blob: `e713bacc0e0871adf8d1c466f7d9954324b3fb07`
- The tests assert exact artifact digest/size, source commit and pipeline identity, and explicitly keep production acceptance, license grant and distribution authorization separate from build-time attestation. Main already contains this exact test and contract.
- The branch therefore has no remaining unique test or documentation delta. Its narrow regression coverage is integrated; no transplant is needed.
- Action: historical provenance only until dependency sweep is complete. Do not treat successful CI or the attestation test as production release certification.
- No main, PR, deployment, or closure ledger changes were made by this harvest.
