<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Batch 007 — Work already present on main

Eleven features are fully on main. For each, the deciding evidence is content/patch identity, not the commit message.

| Feature | Branch | Decisive evidence |
|---|---|---|
| F7-001 restore owner/ACL proof | 121 | `git cherry` marks the single non-merge commit as `-` (patch-equivalent); `backend/test/postgres-restore-owner-acl.test.js` exists on main |
| F7-005 enterprise control systems blueprint | 123 | added file exists on main; 39/40 sampled lines verbatim |
| F7-009 accessibility violations | 125 | 40/40 lines verbatim; policy test present on main; branch test 5/5 |
| F7-011 ReDoS repair + B2 versioning | 127 | `license-file-pattern.test.mjs` present **and referenced** by main; fixed regex form on main; branch test 5/5 |
| F7-014 CI merge-base ref | 130 | both added lines verbatim; `OPSC_BASE_REF` in 7 main files |
| F7-016 SBOM forward repair | 132 | 18/20 lines verbatim; main carries a later SBOM regeneration |
| F7-020 webhook replay refusal + outbox atomicity | 136 | `git cherry` `-`; `webhook-verify.js` and `outbox-atomicity.test.js` both on main; branch test 4/4 |
| F7-021 migration 087 covering indexes | 137 | migration file present on main; ladder 085–092 confirmed on main |
| F7-022 release evidence items 200/202 | 138 | `git cherry` `-`; ledger-only |
| F7-023 restore drill item 42 | 139 | `git cherry` `-`; 6/8 verbatim |
| F7-024 testing evidence items 33/190/220/227/228 | 140 | 35/40 verbatim; main ledger ahead |

## Consequence

For these eleven rows the answer to "what still needs harvesting?" is **nothing**. Merging them would either be a no-op or roll main backwards.

## A caution about this conclusion

"On main" here means *the same text/patch is reachable from the main commit*. It does **not** mean the behaviour was re-validated in this batch. Only F7-009, F7-011, F7-020 and F7-003 had a test executed by me, and only against the branch checkout.
