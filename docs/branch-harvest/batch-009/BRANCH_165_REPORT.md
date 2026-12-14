# Branch 165 — closure/team1-snapshot-id-binding-20261212

- **Live head:** `dcebb15855d67ee1cbf0248bbcb51ec1a409f7e2` (inventory prefix matches)
- **Main:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/behind:** 2 / 109; **merge base:** `8e64ebef8848aedcb958f9404bd4b5c172676e8b`
- **Files (2):** `backend/scripts/self-hosted-backup-bundle.js`; `backend/test/self-hosted-backup-bundle.test.js`.

## Finding

The branch's dedicated snapshot ID binding test is byte-identical to main (blob `c45bea8415fb6f03c2036487c9682a632612ca79`). Main also contains the test and the later paired-backup implementation. No branch-only capability is proven.

**Classification:** `FULLY_ON_MAIN` / `DUPLICATE`.

**CI:** paired B2 acceptance, paired off-host acceptance, DR operational acceptance, OpsCore CI, S3-S5, Security and CodeQL SUCCESS; Vercel FAILURE. **Local tests:** not run. Do not transplant older backup code.