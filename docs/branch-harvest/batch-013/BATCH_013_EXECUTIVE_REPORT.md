# Batch 013 — Executive Branch Harvest Report (245–258)

**Status: 14/14 individual reports published. Inventory and first-pass feature comparison completed; dependency/deletion gate remains OPEN.**

- Repository: `mosamiryamany-hub/opscore-platform`
- Reference main SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Documentation branch: `docs/branch-harvest-main-baseline-20261214`
- Scope: original entries 245–258 (14 branch refs); main is excluded as the comparison reference.
- All 14 names and full head SHAs were re-resolved against GitHub's live branch refs before comparison; 14/14 matched the original inventory SHAs.
- No main/product branch was modified; no PR was merged/closed/reopened; no branch was deleted; no deployment was triggered; no closure ledger was edited.

## Branch disposition

| # | Branch | Ahead/behind | Changed paths | Classification | Disposition |
|---:|---|---:|---:|---|---|
| 245 | security/strict-github-oidc-host-allowlist-2026-11-13 | 3/1136 | 3 | UNIQUE_PARTIAL / security review | preserve candidate |
| 246 | team-1/blocked-backup-recovery-closure | 7/123 | 109 | MAIN_STRONGER / integrated with evidence gaps | historical only; main has all 124 relevant paths |
| 247 | team-1/security-database-closure | 2/169 | 7 | MAIN_STRONGER / superseded | historical |
| 248 | team-1/security-database-closure-main-20261211 | 3/167 | 9 | MAIN_STRONGER / integrated | historical; PR #863 merged |
| 249 | team-3/white-label-tenant-demo-closure | 1/169 | 3 | MAIN_STRONGER / superseded | historical evidence only |
| 250 | team-4/release-legal-verification-closure | 7/165 | 0 | HISTORICAL_ONLY | dependency sweep |
| 251 | test/dispatcher-map-tenant-b-readiness-diagnostics-20261213 | 1/38 | 1 | UNIQUE_PARTIAL / diagnostic-only candidate | selectively review instrumentation; no whole-file port |
| 252 | test/item53-54-postgres18-archive-acceptance-20261212 | 2/101 | 2 | MAIN_STRONGER / integrated | historical only; no extraction |
| 253 | test/mobile-mission-cache-scope-isolation-20261210 | 1/180 | 1 | MAIN_STRONGER / superseded by #842 | historical only |
| 254 | test/mobile-sync-live-replay-conflicts-20261210 | 1/177 | 1 | MAIN_STRONGER / Section 7 integrated | historical only |
| 255 | test/release-attestation-exact-ref-20261214 | 1/5 | 2 | MAIN_STRONGER / integrated exact blobs | historical only |
| 256 | test/signed-tenant-context-67-operational-http-gate-20261116 | 1/1002 | 1 | MAIN_STRONGER / historical | do not port old gate |
| 257 | verify/live-postgres-acceptance-ci-2026-11-27 | 28/573 | 14 | UNIQUE_PARTIAL pooler guard / MAIN_STRONGER overall | selective guard/test only; no transplant |
| 258 | work/closure-ledger-consistency | 1/152 | 9 | CONFLICT / historical ledger snapshot | do not port ledger changes |

## Classification totals (primary branch disposition)

- UNIQUE_PARTIAL: 3 (245, 251, 257)
- MAIN_STRONGER: 9 (246, 247, 248, 249, 252, 253, 254, 255, 256)
- DOCS_ONLY: 0
- HISTORICAL_ONLY: 1 (250)
- CONFLICT: 1 (258)
- UNIQUE_COMPLETE: 0
- BRANCH_STRONGER: 0 confirmed as a whole-branch product capability.

## Material findings

1. **OIDC host restriction (245):** exact three-host allowlist is narrower than main's constrained subdomain rule. This is a security hardening candidate, but compatibility with regional/rotating GitHub runner endpoints is unproven.
2. **Backup/recovery evidence (246):** all 124 relevant paths are present on main and 120/124 blobs are byte-identical; main's backup script adds stronger `ensureBackupDir` hardening and its root acceptance report is explicitly superseded by live authority. Branch 246 is therefore integrated, not unique. Evidence caveats remain: eight SHA256SUMS binary payloads are absent from both trees; evidence index binds to stale SHA `fdb8ff95...`; item 69 has a same-key control delete that succeeds without retention while retained-version deletes (including bypass) are rejected; this supports version-level Compliance retention, but overwrite creates a new unretained version while the original retained version remains; item 71 remains externally blocked and item 75 lacks an alternate custodian.ntially valuable raw evidence package. Item 71 is contradictory between narrative and evidence index/table; item 75 has an owner/custody blocker. No branch Actions runs were returned.
3. **Team-1 database gates (247/248):** #247 is superseded; #248's PR #863 merged. Preview migration job was skipped, so no production migration application is inferred.
4. **White-label (249):** branch adds docs and contract test, not a missing product implementation; external demo/branding acceptance remains partial.
5. **Team-4 legal/release (250):** no changed paths against the baseline despite seven commits; PR #862 is closed unmerged. Preserve provenance until consumers are checked.
6. **Dispatcher map (251):** branch adds unique tenant-B console/request/readiness failure artifacts, while main has stronger overall E2E, forged-tenant API checks and improved pixel detection. Keep only as a selective diagnostic candidate; no browser run evidence is established.
7. **PostgreSQL archive acceptance (252):** branch workflow and harness are present on current main; main's harness is identical except an explanatory rebind comment and the workflow adds a concurrent-dump trigger. Dedicated main run #48989812886 succeeded; items 53/54 have current-main closure evidence. Branch 252 is integrated and has no remaining unique feature.
8. **Mobile sync tests (253/254):** main's prior mobile audit explicitly supersedes branch 253 via #842 and says replay-conflict coverage from 254 landed through Section 7; no port is needed and no physical-device acceptance is inferred.
9. **Release attestation (255):** both branch test/doc blobs are byte-identical to current main; integrated, no extraction. The test is not production certification.
10. **Signed tenant gate (256):** current main's source-bound route manifest and route-specific proof requirements are stronger than this older script.
11. **Live PostgreSQL CI (257):** broad older CI integration, OpsCore CI failed, and the script references legacy Neon project/branch identities.
12. **Ledger consistency (258):** nine historical audit/ledger files differ; this task prohibits any ledger mutation, regardless of PR #882's merged status.

## Completion boundary

The 14 individual reports and first-pass feature matrix are complete. This is **not** a final deletion or extraction approval. Still open:
- direct blob-level review for every changed path (the ahead-commit inventory is now complete and recorded separately);
- full consumer/dependency sweep across workflows, dispatch inputs, scripts, branch protections, deployment/release/rollback automation, artifacts, PRs and external processes;
- independent review of the six partial candidates;
- raw evidence authenticity/checksum verification for branch 246, including retrieval of all eight missing binary payloads and recomputation of SHA-256;
- exact current-main recheck before any later action.

**No branch is approved for deletion.** No extraction, merge, closure-state update or deployment is authorized by this report.
