# Feature Harvest Decision Matrix — Batches 003–004 (Branches 041–080)

- Repository: `mosamiryamany-hub/opscore-platform`
- Product reference: `main` at baseline `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Documentation branch: `docs/branch-harvest-main-baseline-20261214`
- Scope: compare branch-only value against the recorded main baseline; inventory and decision preparation only.
- Explicit boundary: no main edits, cherry-picks, merges, PR creation, ledger changes, deployments, or branch deletions.

## Executive result

**No branch in Batches 003–004 has yet been established as a unique, complete product feature that is safe to transplant as-is.** The strongest candidates are incomplete or need runtime/security hardening. The rest are already in main, weaker than main, historical evidence, protected-ledger-only, or documentation-only.

This is a feature-harvest classification, not a project-closure or production-acceptance statement.

## Batch 003 — branches 041–060

| Branch | Classification | Unique value relative to main | Decision |
|---|---|---|---|
| 041 | MAIN_STRONGER / ALREADY_MERGED | Existing mobile sync and self-hosted capabilities are already on main; branch harness is older/narrower | No extraction |
| 042 | MAIN_STRONGER / SUPERSEDED | Older/narrower self-hosted acceptance scripts; exact-head checks had DB-role bootstrap failures | No extraction |
| 043 | MAIN_STRONGER / SUPERSEDED | Fault probes exist, but main has stronger acceptance coverage and authenticated post-restore transaction | Preserve no code |
| 044 | MERGED_HISTORY / NO_PRODUCT_VALUE | Protected ledger only | No extraction |
| 045 | MERGED_HISTORY / NO_PRODUCT_VALUE | Ledger and historical inventory already represented on main | No extraction |
| 046 | HOLD_FOR_EVIDENCE | Dated evidence note may have audit value; ledger attempt superseded | Preserve note only if provenance requires |
| 047 | NO_PRODUCT_VALUE | Protected ledger only; no source, test, workflow, or independent evidence delta | Deletion candidate only after dependency sweep |
| 048 | MERGED_HISTORY / NO_PRODUCT_VALUE | Main has newer evidence status and merged history | No extraction |
| 049 | MERGED_HISTORY / NO_PRODUCT_VALUE | Protected ledger only; scanner implementation absent from delta | No extraction |
| 050 | MERGED_HISTORY / NO_PRODUCT_VALUE | Historical note byte-identical to main | No extraction |
| 051 | MERGED_HISTORY / NO_PRODUCT_VALUE | Ledger rebind only | No extraction |
| 052 | MERGED_HISTORY / NO_PRODUCT_VALUE | Historical revalidation note byte-identical to main | No extraction |
| 053 | DO_NOT_TRANSPLANT_AS_IS | Unique audit-invariant test is tied to historical SHA/run/counts and brittle exact-text assertion | Keep concept only; redesign before any future use |
| 054 | HOLD_FOR_EVIDENCE / LOW_PRODUCT_VALUE | Dated team reassignment rationale, not product implementation or acceptance evidence | Archive only if still needed |
| 055 | MERGED_HISTORY / HISTORICAL_AUDIT_ONLY | Old environment snapshot; current state has moved | Historical trace only |
| 056 | NO_PRODUCT_VALUE | Protected ledger JSON/Markdown only; PR closed unmerged | Deletion candidate after dependency sweep |
| 057 | NO_PRODUCT_VALUE | Ledger plus license inventory; inventory blob already byte-identical to main | Deletion candidate after dependency sweep |
| 058 | MERGED_HISTORY / NO_PRODUCT_VALUE | Older status note; main has newer version | No extraction |
| 059 | MAIN_STRONGER / SUPERSEDED | DR/CI workflow-only delta weaker than main | No extraction |
| 060 | MERGED_HISTORY / HISTORICAL_EVIDENCE_ONLY | Evidence note tied to ancestor SHA/PR history | Retain as audit trace only |

**Batch 003 conclusion:** no unique complete product feature identified. The three strongest no-product-value candidates are 047, 056, 057, but deletion is not authorized and remains conditional on dependency/artifact/PR/workflow/external-consumer checks. The 053 idea is not a safe test transplant.

## Batch 004 — branches 061–080

| Branch | Classification | Unique value relative to main | Decision |
|---|---|---|---|
| 061 | MAIN_STRONGER / HISTORICAL_EVIDENCE | Main backup script is stronger; branch evidence note is historical | No code extraction |
| 062 | DUPLICATE / LEDGER_ONLY | Protected ledger rebind only | No extraction |
| 063 | HOLD_FOR_EVIDENCE / LEDGER_STATUS | Reconciliation/status material only | No product extraction |
| 064 | ALREADY_IN_MAIN / MAIN_STRONGER | 12/13 changed blobs byte-identical; remaining workflow is older/weaker than main | No extraction |
| 065 | DUPLICATE | Migration family already represented on main | No extraction |
| 066 | DUPLICATE / SUPERSEDED_REBASE | Rebased duplicate of migration family | No extraction |
| 067 | DUPLICATE / SUPERSEDED_REBASE | Rebased duplicate of migration family | No extraction |
| 068 | DUPLICATE / EVIDENCE_CHECK | Subset/rebase of migration family; no demonstrated unique feature | No extraction |
| 069 | ALREADY_IN_MAIN | Snapshot bundle implementation and test byte-identical to main | No extraction |
| 070 | MAIN_STRONGER / MERGED_HISTORY | Main WAL/PITR workflow is larger and stronger | No extraction |
| 071 | HOLD_FOR_EVIDENCE | Dated blocked-status note only | Archive only if audit provenance requires |
| 072 | EVIDENCE_ONLY / HOLD_FOR_EXTERNAL_PROOF | Valuable DR/backup operational artifacts; B2 round-trip/WORM artifacts exist for items 68–70, but item 71 is internally contradictory (executive summary says closed while item table and EVIDENCE_INDEX mark EXTERNAL-BLOCKED); item 75 lacks alternate custodian; host power-loss acceptance remains unproven | Preserve evidence; do not claim external acceptance |
| 073 | ALREADY_IN_MAIN | DAST disposition document byte-identical to main | No extraction |
| 074 | ALREADY_IN_MAIN | DB collector and PG18 baseline byte-identical to main; disposable DB review is not production migration proof | No extraction |
| 075 | DUPLICATE / SUPERSEDED_REBASE | Rebased duplicate | No extraction |
| 076 | HOLD_FOR_EVIDENCE | Dated hosting status note only | Archive only if audit provenance requires |
| 077 | UNIQUE_PARTIAL | Narrow /api/health behavior returns HTTP 503 on DB probe failure; branch-only source test is regex-based, not live HTTP. Optional resilience drill is weaker than main and contains correctness gaps | Keep only 503 design candidate for runtime integration test; do not transplant harness or server file wholesale |
| 078 | MERGED_HISTORY / DOCS_ONLY | ADR/deployment variance documentation already merged | No extraction |
| 079 | EVIDENCE_ONLY / DEVICE_REQUIRED | Mobile buyer/source/build evidence; 18/18 source/tooling tests and declared 48pt dimensions do not prove rendered/device/screen-reader acceptance. Raw ZIP SHA-256 and all 15 manifest-listed file hashes have since been independently recomputed and matched | Preserve verified CI artifacts; raw ZIP remains unverified; no device acceptance claim |
| 080 | UNIQUE_PARTIAL / HARDENING_CANDIDATE | New device-acceptance packet validator and tests absent from main. Five tests pass locally, but adversarial packet was falsely accepted (invalid buildSha, malformed timestamp, nonexistent log path, fabricated cert hash, implausible metrics) | Retain as redesign candidate only; fail-closed provenance, artifact, signature, and threshold checks required |

### Exact candidate decisions

1. **077 health status:** unique behavior worth a narrow runtime test. Need live HTTP integration tests for healthy and failed DB probe, response status/body, and container healthcheck. The current source-regex test is insufficient. Main's larger resilience harness remains stronger; do not transplant branch harness.
2. **080 device packet validator:** unique source/tooling concept, but demonstrably false-accepting. Require strict build/source linkage, parseable offset-aware timestamps, log/artifact existence and content hashes, cryptographic signature verification, explicit required booleans, units and policy thresholds, plus adversarial negative tests. It cannot certify real device acceptance today.
3. **072 backup/DR evidence:** retain the independently hash-verified CI artifacts and their provenance. They do not prove off-site/WORM or host power-loss acceptance, and the item-71 evidence inventory conflict must remain visible.
4. **079 mobile evidence:** 25 separate workflow artifacts were ZIP-integrity checked and SHA-256 matched to GitHub digest metadata. This does not verify the separate raw evidence ZIP; its declared SHA-256 has now been recomputed from the retrieved 26,324-byte archive and matches exactly; all 15/15 manifest-listed files were individually re-hashed and matched.

## Final harvest status

- Batch 003: 20/20 reports exist; consolidated feature inventory recorded; dependency/artifact/independent-review gates remain open.
- Batch 004: 20/20 reports exist; 25 separate workflow artifacts preserved and digest-verified; raw ZIP, external-proof, runtime-test, validator-hardening, dependency, independent-review and final-ref gates remain open.
- **Combined:** 40/40 per-branch reports exist; the final harvest decision matrix is now recorded. This does not mean either batch is formally complete.
- No feature is authorized for extraction or merge by this document.
- No branch is authorized for deletion by this document.
- No closure-ledger state or main content is changed.

## Remaining closeout work (documentation-only phase)

1. Complete external dependency/consumer checks for every deletion candidate, especially 047/056/057 and other superseded refs.
2. Keep item 71 externally blocked in the harvest assessment until the contradictory summary/table/index are reconciled with item-specific scheduler and alert-delivery evidence; item 75 remains blocked pending a named alternate custodian. The B2 harness is scoped to items 68–70.
3. Raw ZIP 079 SHA-256 and all 15 manifest-listed file hashes are verified against the exact branch head; retain the archive and manifest as verified provenance evidence. This closes archive integrity only, not device/buyer acceptance.
4. Design and run exact-head runtime route tests for 077 if the execution environment permits; otherwise record blocked, not passed.
5. Harden and adversarially test 080 in an isolated review; do not modify main.
6. Obtain an actual independent review record; CI success is not independent human review.
7. Re-read live refs and refresh any moved-head comparisons before sign-off.



## Follow-up source-level verification — 2026-12-14

### Branch 077 — exact source/test review

At branch head `ab3903785a4c1dddf809ce2ec7f5d04bee2e00b7`, the added test is `backend/test/team2_item89_health_fail_closed.test.js`. It reads `backend/src/server.js` and asserts regular-expression/source-text patterns for the health route, Docker HEALTHCHECK, and a readiness helper. It does **not** start the server, inject a failing database probe, make an HTTP request, or assert an actual response over a socket. Thus it is not a route-level integration test. The candidate remains a narrow source behavior worth a real test, but no runtime behavior has been independently demonstrated in this pass. No code or workflow was changed.

### Branch 080 — exact source-level hardening review

At branch head `c4a67ee1b6d3dad5ac292ef36d8e20f95019e67c`, the validator source confirms the gaps already recorded in the Branch 080 report: `buildSha`, `testRunAt`, and `logs` are non-empty-string checks; `debugBuild` and `testCertificate` are rejected only when exactly `true` (missing values are accepted); artifact/certificate digests are syntax-checked but not verified against bytes or signatures; and item 130 checks only positive numeric values, without units or thresholds. The previously recorded adversarial false-acceptance result (8/8 PASS with invalid build ID, malformed date, nonexistent log path, fabricated certificate digest and implausible metrics) is consistent with these source paths. The candidate is not fit to certify acceptance. No validator source was changed in this harvest phase.

### Deletion-candidate consumer sweep — limited result

Searched current-main indexed code for the exact branch-name tokens associated with Batch 003 deletion candidates 047, 056 and 057; no indexed current-main code hits were returned. Exact-name pull-request searches for several Batch 004 no-product-value/rebase branches also returned no PR records. These are useful negative signals only: GitHub code search indexes the default branch and is not a complete scan of all workflow refs, branch-protection settings, external automation, artifact retention links, or consumers on non-default branches. Therefore 047/056/057 remain **conditional deletion candidates**, not cleared for deletion. A full repository/workflow/organization/external-consumer sweep and independent sign-off remain outstanding.

### Current boundary

The verified raw ZIP and 15/15 manifest hashes for 079 close archive-integrity verification only. The 072 item-71 contradiction remains unresolved and item 75 lacks alternate custodian evidence. The 077 runtime HTTP test is not run. The 080 validator is demonstrably false-accepting. These are remaining blockers; do not convert them to PASS based on source inspection or prior CI.


## Feature-only decision (user's requested scope)

This inventory is intentionally limited to branch-only product capabilities, tests/tooling that materially improve product assurance, and demonstrably stronger implementations. It does not treat ledger edits, status notes, PR/CI success, or historical evidence as product features.

| Candidate | What is genuinely branch-only | Is it complete/stronger than main? | Harvest decision |
|---|---|---|---|
| 053 | Concept of a ledger evidence-scope regression test | No. Current test is tied to historical main SHA, run IDs, exact ledger counts/IDs and brittle wording; a CI failure already demonstrated brittleness | Keep the invariant idea only; redesign from scratch against stable invariants; do not transplant the file |
| 077 | Fail-closed HTTP 503 response when database probe fails | Partial. Existing branch test is source-regex inspection, not a live HTTP test; no runtime behavior proved in this pass | Preserve as a narrow candidate; require actual server+DB-failure HTTP integration tests and healthcheck verification |
| 080 | Device-acceptance packet validator and its mobile test integration | Partial and unsafe. Five current tests pass, but an adversarial packet with malformed build ID/date, nonexistent log path, fabricated cert digest and implausible metrics was accepted as 8/8 PASS | Preserve only as a hardening candidate; require fail-closed schema, provenance/file/hash/signature checks, threshold policy and negative tests before any use |
| 072 | DR operational evidence bundle, restore and key-failure evidence | Evidence, not a new product capability; item 71 contradictory and item 75 missing alternate custodian; external/offsite and host power-loss acceptance not proven | Preserve the verified evidence package as audit material; do not describe as a harvested feature |
| 079 | Mobile build/source/device-readiness evidence and raw archive | Evidence only. ZIP and 15 listed file hashes now verify; physical device, screen-reader, commercial signing and buyer acceptance remain unproven | Preserve verified artifacts; do not call it a device acceptance feature |

**No complete branch-only product feature has been demonstrated across branches 041–080.** The only two concrete implementation candidates are 077 and 080, both partial and blocked by missing runtime/security evidence. The 053 invariant idea is a test-design concept, not product functionality. No extraction, merge, or deletion is authorized by this matrix.

