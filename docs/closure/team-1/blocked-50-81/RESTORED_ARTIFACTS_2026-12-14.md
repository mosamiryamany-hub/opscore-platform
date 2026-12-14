# Restored historical artifacts — 2026-12-14

## Provenance and preservation

The 17 paths below were restored byte-for-byte from the pre-hygiene source tree at commit `b24735835356440aefc693f770eb1feceed397b1`. The restoration reuses the original Git blob objects; no artifact content was regenerated or inferred.

- **14 zero-byte artifacts indexed by** `EVIDENCE_INDEX.json`: these are valid captured outcomes (empty stderr streams and an empty diff where no difference was emitted). Their zero length and SHA-256 are intentional evidence properties, not proof of missing or worthless evidence.
- **1 zero-byte artifact not indexed**: `harness/raw/restore-drill/backup.stderr`. It is documented as an unindexed historical harness output and is not silently inserted into the evidence index.
- **2 non-empty historical reference files**: `mobile/backend-patch/README.md` (1,207 bytes) and `mobile/backend-patch/server.mobile-login.diff` (852 bytes). They remain audit/reference artifacts; the README explicitly states that the mobile-login bridge is already integrated and the diff is not a required manual patch.

## Integrity

The regression test `backend/test/evidence-restoration-17.test.js` asserts the presence, exact byte length, and SHA-256 of all 17 paths. For the 15 zero-byte files the SHA-256 is the standard empty-content digest:
`e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855`.

The non-empty files retain their original contents and have independently pinned SHA-256 values in the test.

## Evidence index policy

`EVIDENCE_INDEX.json` is intentionally unchanged. The 14 indexed empty entries remain exactly as they were; the unindexed harness file is disclosed here rather than retroactively represented as indexed evidence. Historical evidence source files are not rewritten merely to improve index presentation.
