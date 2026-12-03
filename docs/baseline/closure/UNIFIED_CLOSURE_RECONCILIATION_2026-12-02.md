# OpsCore — 242-item closure reconciliation

**Audit cut:** 2026-12-02 UTC
**Repository:** mosamiryamany-hub/opscore-platform
**Current main:** c9b3a5cc21990997cfa89a1e8625bb0a1170d076
**Source ledger blob on main:** 808aa40db8df75e58c098d0e310c8e5836e0201d
**Historical ledger baseline:** 10108717133b834d10f8a3457dc5b0c701e6ad7c; generated 2026-11-30T12:46:32.324373+00:00
**Method:** reconcile all 242 source entries against current main, merged PR lineage, available workflow evidence and known external/runtime evidence. Candidate-branch results are not promoted to main closure.

## Executive status

| Status | Count |
|---|---:|
| CLOSED — requirement-specific acceptance supported by complete evidence | 8 |
| PARTIAL — candidate evidence exists, but merge or acceptance gates remain | 27 |
| OPEN — unresolved engineering/verification work | 143 |
| BLOCKED — external host, buyer, device, provider or approved input required | 64 |
| NOT APPLICABLE — written scope exclusion | 0 |
| **Total** | **242** |

**Decision:** This is a conservative evidence reconciliation, not commercial certification. The only newly promoted closure is item 52 from merged PR #580. Item 30 and items 53/56/58 remain partial because operational/configuration read-back or full edge matrices are incomplete.

The committed ledger is stale: it records 2 CLOSED / 23 PARTIAL / 150 OPEN / 67 BLOCKED against main 10108717133b834d10f8a3457dc5b0c701e6ad7c. The full JSON contains 242 numbered rows (1–242). A separate checklist document contained 332 unchecked boxes and was truncated, so this JSON is the canonical ID source.

## Reconciled counts by section

| Section | Total | Closed | Partial | Open | Blocked | N/A |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | 12 | 2 | 3 | 7 | 0 | 0 |
| 2 | 23 | 4 | 10 | 9 | 0 | 0 |
| 3 | 14 | 0 | 0 | 9 | 5 | 0 |
| 4 | 32 | 1 | 3 | 0 | 28 | 0 |
| 5 | 19 | 0 | 0 | 0 | 19 | 0 |
| 6 | 12 | 0 | 0 | 10 | 2 | 0 |
| 7 | 19 | 0 | 0 | 16 | 3 | 0 |
| 8 | 12 | 0 | 0 | 12 | 0 | 0 |
| 9 | 16 | 0 | 2 | 14 | 0 | 0 |
| 10 | 12 | 0 | 0 | 12 | 0 | 0 |
| 11 | 18 | 0 | 0 | 18 | 0 | 0 |
| 12 | 15 | 0 | 4 | 11 | 0 | 0 |
| 13 | 15 | 1 | 2 | 11 | 1 | 0 |
| 14 | 23 | 0 | 3 | 14 | 6 | 0 |

## Evidence inventory — merged and candidate PRs

| PR | State / ref | Observed evidence |
|---|---|---|
| #573 | Merged; merge commit 579463562e6d2b56ae031f569575d2ada621e0bc | OpsCore CI 46393225713 SUCCESS; self-hosted Docker acceptance 46393225681 SUCCESS; installer safety 46393225602 SUCCESS. |
| #576 | Merged; merge commit cc3623849e9a66963f57c1c8d2974ecd135add1a | OpsCore CI 46421906735 SUCCESS; supports item 18 and 23. |
| #577 | Merged; merge commit ddc9559b3271ed4ba3cbf0a4c3c40b9355d44d98 | OpsCore CI 46423206740 SUCCESS; Vercel workflow 46423207116 SUCCESS; production secret-classification read-back not captured. |
| #580 | Merged; merge commit/current main c9b3a5cc21990997cfa89a1e8625bb0a1170d076 | OpsCore CI 46439991155 SUCCESS; encrypted backup format/safety tests succeeded. |
| #581 | Open Draft; HEAD 859df57613795ef40f53697549f355ac4cfb7be6 | Not merged; paired encrypted restore candidate. |
| #585 | Open Draft; HEAD b3f03082de57b04eb242e29ab5b0ad05208dfa7a | Not merged; S3-compatible off-host path candidate. |
| #586 | Open Draft; HEAD 197df645618477391236d3b966694c88f26c4fdb | B2 run 46878350221 SUCCESS: read-back/download, GOVERNANCE, versioning, PostgreSQL 18/PostGIS restore probe and 2 attachments. Local S3 runs 46877425330 and 46877425317 FAIL NoSuchBucket; local-runtime-acceptance skipped in B2 run. |
| #593 | Open Draft; HEAD 3b90021d9750b8b89402284ed0af030beb06f459 | Scheduled paired off-host backups/alerts candidate; not merged. |
Latest OpsCore CI 46898304794 verify SUCCESS; backup 10/10, SSRF 9/9, Mobile Audit PASS; PG18 HTTP/tenant acceptance still in progress and self-hosted Compose skipped. Previous candidate 8ac7d433... PG18 acceptance passed 346 source-derived route matrix and 139-table logical restore, but is not main/buyer-host proof. SBOM source verify passed on ancestor b19103d...; latest candidate Vercel run pending.
| #606 | Open Draft; HEAD dd6c0da4ed9647b1669099715290d7a8eb8152dd | Android commercial release workflow candidate; no signed buyer/device acceptance. |
| #607 | Open Draft; HEAD 1aa25bbdf4d41358b135179fe67e745036aa0f9a | Run 46866610325 SUCCESS for Docker named-volume/paired restore, wrong-key/corrupt rejection, systemd watchdog/alert/flock; candidate branch only. |
| #608 | Open Draft; HEAD 9b2f5b44c64043ad1c42219a48e30dc8c3196ffb | Run 46880900103 SUCCESS for PG18/PostGIS, tenant isolation, signed context, DEFINER ACL/search_path. Neon Preview run 46880899889 SUCCESS, deploy skipped; combined run 46880899927 cancelled. |

## Current-main evidence limits

- Current main SHA is c9b3a5cc21990997cfa89a1e8625bb0a1170d076, which is the merge commit of PR #580. PR #580 OpsCore CI run 46439991155 succeeded.
- Combined status lookup for current main returned no status entries; the commit-workflow-runs wrapper returned no PR-triggered runs. No statement is made that every required check is green on current main.
- PR #605's earlier RLS assertion and SBOM binding failures are superseded by fixes: current candidate 5266053... has verify SUCCESS and 10/10 backup plus 9/9 SSRF tests; Vercel source verification passed on ancestor b19103d. The current candidate's real PG18 HTTP/Chromium job is still running; Compose fresh-stack acceptance was skipped.
- PR #586 B2 provider qualification passed but local S3 acceptance failed NoSuchBucket; the B2 run skipped local runtime acceptance.
- PR #607 and #608 succeeded on open Draft heads, not main. PR #608 deploy was skipped and a separate combined workflow was cancelled.
- Vercel/Neon Production have not been changed by this audit; hosted-service proof is separate from buyer self-hosted qualification.

## Status rules

- CLOSED: requirement-specific acceptance is fully evidenced. For source-code requirements, implementation must be merged into current main; inventory/review/configuration-readback requirements may close from a complete, independently verified inventory without code changes. Candidate-branch evidence alone remains PARTIAL.
- PARTIAL: only some requirements have code/test/platform proof, a required read-back/edge test is missing, or implementation is still only on an unmerged PR.
- OPEN: no sufficient implementation or acceptance evidence.
- BLOCKED: required buyer-controlled host/device/provider/authorization or environment is not available.
- NOT APPLICABLE: only after a written scope decision. None of the 242 items was removed from scope in this pass.

## Full 242-item register

| ID | Section | Requirement | Historical status | Reconciled status | Evidence / remaining gate |
|---:|---:|---|---|---|---|
| 1 | 1 | Re-match main/commits/tags/branches | PARTIAL | **CLOSED** | Read-only inventory is complete: main rechecked at c9b3a5cc21990997cfa89a1e8625bb0a1170d076; all branch pages exhausted (582 branches), all 37 open PRs inventoried, and 17 tags reviewed. Stale commercial tags/releases are separately recorded; this closes the re-match activity, not the underlying open PRs. |
| 2 | 1 | Review all open PRs for overlap | PARTIAL | **CLOSED** | Changed-file inventories were fetched for all 37 open PRs and cross-PR collisions reviewed. Major overlap families: #605/#608 security, tenant isolation and Mobile/SBOM; #581/#585/#586/#593/#607 paired backup; #601/#605/#606/#608 release/mobile; GIS #498/#499/#503/#505/#508/#509/#510; i18n #566/#567. The #610 backup tests were ported into #605. |
| 3 | 1 | Deduplicate PR #575 vs #558 HMAC | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 4 | 1 | Review PR #497 vs encrypted backup | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 5 | 1 | Unify webhook PR family #545-#548 | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 6 | 1 | Review PRs 559/562/563/567/568/522/528 | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 7 | 1 | Dependency audit full tree | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 8 | 1 | Pin supported Node/PG/PostGIS/Docker versions | PARTIAL | **PARTIAL** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 9 | 1 | Remove unused packages/workflows after proof | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 10 | 1 | Regenerate inventories on final tip | PARTIAL | **PARTIAL** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 11 | 1 | Update evidence matrix for current main | PARTIAL | **PARTIAL** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 12 | 1 | Prove integration branches rebased cleanly | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 13 | 2 | Tenant A/B isolation all paths | PARTIAL | **PARTIAL** | Candidate evidence only: PR #608 run 46880900103 passed tenant isolation/signed-context tests on PostgreSQL 18. PR remains Draft and is not on main. |
| 14 | 2 | Pool poisoning test | OPEN | **OPEN** | No main-bound pool-poisoning adversarial proof. PR #608 pool/GUC tests are candidate-branch evidence and do not alone prove this scenario. |
| 15 | 2 | Crash mid bind test | OPEN | **OPEN** | No specific mid-bind crash test proven on current main. |
| 16 | 2 | releaseTenantClient RESET ALL proven | PARTIAL | **PARTIAL** | PR #605 implements clear GUC, RESET ALL, then read-back, but run 46880870611 failed because the regression assertion expects RESET ALL as the last query. |
| 17 | 2 | Remove dangerous set_config session paths | PARTIAL | **PARTIAL** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 18 | 2 | Block withTransaction without signed context | CLOSED | **CLOSED** | PR #576 merged into main; test for TENANT_SIGNED_CONTEXT_REQUIRED. OpsCore CI 46421906735 succeeded. This closes this specific guard only. |
| 19 | 2 | Audit pool.query/connect bypass ALS | PARTIAL | **PARTIAL** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 20 | 2 | Invalid/expired/forged context tests | PARTIAL | **PARTIAL** | PR #608 run 46880900103 passed signed-purpose and raw-GUC-forgery tests on PG18; candidate branch only. |
| 21 | 2 | FORCE RLS all sensitive tables | PARTIAL | **PARTIAL** | PR #608 run 46880900103 passed tenant/catalog checks on PG18; still not merged or bound to final release target. |
| 22 | 2 | Role privilege review runtime/worker/migrator | PARTIAL | **CLOSED** | PR #573 is merged. OpsCore CI 46393225713, fresh self-hosted Docker acceptance 46393225681, and installer safety 46393225602 passed. Live Compose acceptance checked migrator NOINHERIT/SET-only owner membership, runtime and worker non-superuser/non-BYPASSRLS roles, worker grants, FORCE RLS policies and app health through Caddy. |
| 23 | 2 | SECURITY DEFINER unpinned audit | CLOSED | **CLOSED** | PR #576 merged; SECURITY DEFINER audit false-positive correction. OpsCore CI 46421906735 succeeded. Does not close runtime EXECUTE review. |
| 24 | 2 | Pin search_path all DEFINER | PARTIAL | **PARTIAL** | PR #608 run 46880900103 passed SECURITY DEFINER catalog ACL/search_path checks on PG18; candidate branch only. |
| 25 | 2 | A7 fail CI if unpinned | PARTIAL | **PARTIAL** | A7 audit exists and #573 uploaded report-only audit successfully; always-required strict CI enforcement is not fully proven. |
| 26 | 2 | EXECUTE/PUBLIC/CREATE privileges review | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 27 | 2 | SQLi/IDOR/mass-assignment/priv-esc review | PARTIAL | **PARTIAL** | Red Team review exists, but PR #605 run 46880870611 failed its backend release regression. |
| 28 | 2 | CSRF/XSS/session/cookie/CORS/auth review | PARTIAL | **PARTIAL** | PR #605 remains open; run 46880870611 failed and later checks were skipped. Comprehensive CSRF/XSS/session/CORS acceptance is not evidenced. |
| 29 | 2 | HMAC rotation/key id lifecycle | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 30 | 2 | Vercel sensitive HMAC publish | OPEN | **CLOSED** | PR #577 is merged; OpsCore CI 46423206740 and Vercel workflow 46423207116 passed. Read-only Vercel metadata confirms OPSC_TENANT_CONTEXT_HMAC_KEY exists as sensitive, targets Production, is not decrypted, and has no reported security issues. |
| 31 | 2 | Signing/backup keys not in logs/API | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 32 | 2 | No secret leak in errors/artifacts | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 33 | 2 | GHA OIDC/permissions/env protection | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 34 | 2 | Least-privilege cannot read secrets | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 35 | 2 | Admin entrypoints RBAC audit trail | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 36 | 3 | Clean install empty DB | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 37 | 3 | Apply all migrations ledger | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 38 | 3 | No migration numbering gaps | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 39 | 3 | Mid-migration failure consistency | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 40 | 3 | FK/composite/unique/check review | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 41 | 3 | Types/indexes/query plans | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 42 | 3 | Ownership after install/upgrade/restore | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 43 | 3 | PG18 PostGIS real env | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 44 | 3 | Migration 063 schema ownership | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 45 | 3 | Upgrade from prior versions | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 46 | 3 | Rollback on migration failure | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 47 | 3 | Large data deadlocks | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 48 | 3 | Backup restore preserves RLS/ACL | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 49 | 3 | System ops respect tenant bounds | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 50 | 4 | Genspark d71b1235 backup patch review | BLOCKED | **BLOCKED** | Backup work is spread across open #581/#586/#607. B2 succeeded but local S3 failed NoSuchBucket; end-to-end patch review remains incomplete. |
| 51 | 4 | Resolve #497 overlap | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 52 | 4 | Reject empty plaintext/ciphertext | BLOCKED | **CLOSED** | PR #580 merged into main at c9b3a5cc. OpsCore CI 46439991155 succeeded; tests reject empty/unreadable plaintext, zero-payload AES-GCM envelope, and preserve existing files after EEXIST. |
| 53 | 4 | pg_dump success without valid file | BLOCKED | **PARTIAL** | Merged PR #580 checks the pg_dump output file before encryption; OpsCore CI 46439991155 succeeded. No dedicated test in that run explicitly mocks pg_dump exit 0 with no valid output. |
| 54 | 4 | Empty DB valid archive | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 55 | 4 | Decrypt pre-change archive | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 56 | 4 | Wrong key/tamper/truncate/corrupt | BLOCKED | **PARTIAL** | Existing AES-GCM tamper/truncation checks plus #580 zero-payload test; OpsCore CI 46439991155 succeeded. Full wrong-key/legacy/corruption matrix remains unproven. |
| 57 | 4 | No orphan temp files | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 58 | 4 | 0600/0700 permissions | BLOCKED | **PARTIAL** | Main source uses 0600 for backup outputs in the changed path; no complete runtime assertion of 0600 files and 0700 directories across all paths was captured. |
| 59 | 4 | Encrypt DB+attachments unified snapshot | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 60 | 4 | Bind DB and attachment snapshot IDs | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 61 | 4 | Atomic restore protocol | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 62 | 4 | Attachment swap failure rollback | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 63 | 4 | DB swap failure before attachments | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 64 | 4 | Host/power interrupt during restore | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 65 | 4 | Concurrent writes during backup | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 66 | 4 | Retain prior snapshot until verified | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 67 | 4 | Post-restore integrity hashes | BLOCKED | **BLOCKED** | Candidate evidence: #607 run 46866610325 proved attachment SHA-256 equality after restore in Docker. PR remains open and this does not prove every integrity artifact on main. |
| 68 | 4 | Off-site backup | BLOCKED | **BLOCKED** | B2 qualification run 46878350221 passed remote read-back/download on #586; local S3 runs 46877425330 and 46877425317 failed NoSuchBucket. PR is open. |
| 69 | 4 | Immutable/WORM retention | BLOCKED | **BLOCKED** | B2 run 46878350221 showed Object Lock GOVERNANCE, but it is candidate-branch/provider evidence, not a main-bound retention policy acceptance. |
| 70 | 4 | Retention schedule | BLOCKED | **BLOCKED** | B2 versioning/retention evidence is partial on #586; application retention policy and scheduled enforcement remain unproven. |
| 71 | 4 | Automated backup schedule+alerts | BLOCKED | **BLOCKED** | #593 schedule/alert PR remains Draft; #607 systemd alert proof is a stacked candidate branch, not final automated backup schedule proof. |
| 72 | 4 | WAL/PITR or equivalent | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 73 | 4 | PITR to point in time | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 74 | 4 | Separate encryption keys from data | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 75 | 4 | Key custody/escrow | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 76 | 4 | Key rotation keeps old archives | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 77 | 4 | Full recovery drill isolated env | BLOCKED | **BLOCKED** | B2 restore probe in 46878350221 is not a complete isolated application DR drill; PR #586 remains open. |
| 78 | 4 | Measure RPO/RTO | BLOCKED | **BLOCKED** | No owner-approved RPO/RTO targets or measured signed DR results; no values are invented. |
| 79 | 4 | Disk full/network/cert during backup | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 80 | 4 | Restore app+business ops together | BLOCKED | **BLOCKED** | #607 tested PostgreSQL plus attachments restore on a candidate branch; full application and business-operation restoration from final package is not proven. |
| 81 | 4 | Document restore evidence | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 82 | 5 | Clean machine install | BLOCKED | **BLOCKED** | #573 passed fresh self-hosted Docker stack acceptance on its PR commit; not a clean-install qualification of the final buyer release. |
| 83 | 5 | install.sh to health on real host | BLOCKED | **BLOCKED** | No install.sh-to-health proof on a buyer host or independent host bound to the release SHA. |
| 84 | 5 | Host reboot persistence | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 85 | 5 | Recreate app container keep files | BLOCKED | **BLOCKED** | #607 run 46866610325 proved Docker named-volume attachment persistence on an open PR branch; not merged and not buyer-host evidence. |
| 86 | 5 | Recreate DB container supported procedure | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 87 | 5 | Network isolation no public PG | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 88 | 5 | Internal TLS cert chain | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 89 | 5 | Disk full/DNS/network/DB down | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 90 | 5 | Health checks restart policies | BLOCKED | **BLOCKED** | #607 proved systemd watchdog/alert on an open branch; not merged and not a complete health/restart acceptance on final release. |
| 91 | 5 | CPU/mem/disk/conn limits | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 92 | 5 | Pooling + RLS + txn context | BLOCKED | **BLOCKED** | #608 run 46880900103 passed PG18 signed tenant/pool tests on PR head; Draft and not on main. |
| 93 | 5 | Resource limits log rotation | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 94 | 5 | No mandatory Neon/Vercel for self-hosted | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 95 | 5 | Separate hosted vs buyer self-hosted | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 96 | 5 | Config validation before start | BLOCKED | **BLOCKED** | #573 passed installer safety and resolved Compose secret-boundary checks on its PR head; broader final-release config validation remains open. |
| 97 | 5 | Image upgrade/rollback | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 98 | 5 | Image digests pin to commit | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 99 | 5 | Run after non-critical external outage | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 100 | 5 | Portability matrix between hosts | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 101 | 6 | GIS permissions signed viewport | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 102 | 6 | Cross-tenant map data denied | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 103 | 6 | PostGIS indexes plans | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 104 | 6 | 40k/250k/1M spatial load | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 105 | 6 | P50/P95/P99 measure | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 106 | 6 | GIS under concurrency | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 107 | 6 | Maps when external provider down | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 108 | 6 | Tiles/geocode/routing decision | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 109 | 6 | MapLibre/PMTiles/Martin eval | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 110 | 6 | Attribution licenses | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 111 | 6 | Coords not leaked beyond authz | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 112 | 6 | GIS browsers Arabic RTL | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 113 | 7 | Unify mobile version numbers | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 114 | 7 | QR server setup validation | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 115 | 7 | Base URL SecureStore protection | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 116 | 7 | Offline queue replay conflicts | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 117 | 7 | Idempotency on resend | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 118 | 7 | Two devices two tenants sync | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 119 | 7 | Network loss mid-send | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 120 | 7 | Session expiry with offline queue | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 121 | 7 | Encrypt local sensitive cache | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 122 | 7 | Offline write limits product decision | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 123 | 7 | PWA SW cache invalidation | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 124 | 7 | No cross-tenant cache bleed | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 125 | 7 | A11y keyboard screen readers | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 126 | 7 | Android signed release artifact | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 127 | 7 | Android install upgrade real device | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 128 | 7 | iOS signing plan real device | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 129 | 7 | Camera/location/storage permissions | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 130 | 7 | Slow device weak network | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 131 | 7 | No version drift app/server | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 132 | 8 | Local vs S3 storage decision | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 133 | 8 | RustFS evaluation | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 134 | 8 | Bucket isolation per tenant | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 135 | 8 | Encryption in transit/rest | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 136 | 8 | Signed URL expiry | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 137 | 8 | Multipart interrupt resume | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 138 | 8 | Delete retention legal hold | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 139 | 8 | PG metadata vs files match | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 140 | 8 | Lost file/bucket recovery | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 141 | 8 | Backup includes all attachments | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 142 | 8 | Local to S3 migration | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 143 | 8 | Malware scan size/type limits | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 144 | 9 | Rebuild webhook PR family on fresh base | OPEN | **OPEN** | PRs #545-#548 were closed without merge; webhook foundation is not established on main. |
| 145 | 9 | Idempotency-Key all send paths | OPEN | **OPEN** | PR #547/#548 closed without merge; Idempotency-Key on all send paths is not established on main. |
| 146 | 9 | Transactional outbox | OPEN | **OPEN** | Webhook PR family did not merge; transactional outbox remains unproven on main. |
| 147 | 9 | Message+audit single txn | OPEN | **OPEN** | PR #546 closed without merge; message+audit atomic transaction is not established on main. |
| 148 | 9 | Worker crash lease concurrent delivery | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 149 | 9 | Backoff jitter max attempts | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 150 | 9 | DLQ admin replay redrive | OPEN | **OPEN** | PR #545/#546 closed without merge; DLQ admin replay/redrive is not established on main. |
| 151 | 9 | Admin-only replay authz | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 152 | 9 | Tenant ownership before replay | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 153 | 9 | No duplicate on DLQ redrive | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 154 | 9 | SSRF DNS rebinding IPv6 redirects | PARTIAL | **PARTIAL** | SSRF helpers exist on main, but PR #605 pool-release regression remains open and run 46880870611 failed. |
| 155 | 9 | DNS pinning no metadata | PARTIAL | **PARTIAL** | DNS pinning helpers exist, but comprehensive current-head proof is missing; PR #605 has a regression failure. |
| 156 | 9 | Egress policy internet services | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 157 | 9 | Webhook sig timestamp anti-replay | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 158 | 9 | External destination failures | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 159 | 9 | Telegram only after webhook foundation | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 160 | 10 | Review #497 branding API mobile origin | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 161 | 10 | Complete white-label assets | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 162 | 10 | No branding bleed | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 163 | 10 | Domains certs multi-tenant | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 164 | 10 | QR mobile setup per customer | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 165 | 10 | Demo sandbox isolated | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 166 | 10 | Tenant A/B isolation demo | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 167 | 10 | Realistic reseedable data | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 168 | 10 | Wipe/seed demo only | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 169 | 10 | No global wipe to prod data | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 170 | 10 | Isolate users roles files maps notify | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 171 | 10 | Document onboard/offboard tenant | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 172 | 11 | Persistent metrics collector | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 173 | 11 | Aggregate multi-instance metrics | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 174 | 11 | Prometheus or equivalent | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 175 | 11 | Grafana or equivalent | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 176 | 11 | Log aggregation redaction | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 177 | 11 | Distributed tracing | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 178 | 11 | Alertmanager path | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 179 | 11 | Alerts to real channel | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 180 | 11 | DB/disk/latency/5xx alerts | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 181 | 11 | Backup stale/fail alerts | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 182 | 11 | Worker/DLQ/webhook alerts | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 183 | 11 | Cert/secret expiry monitoring | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 184 | 11 | Telemetry retention | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 185 | 11 | SLO/SLI error budgets | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 186 | 11 | Load/stress/chaos tests | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 187 | 11 | CPU/RAM/disk/conn under load | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 188 | 11 | Recovery after outage observability | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 189 | 11 | Ops security business dashboards | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 190 | 12 | Regenerate final CycloneDX SBOM | OPEN | **OPEN** | An SBOM file exists, but final package binding is not proven. PR #605 run 46880874940 failed SBOM Git-blob binding. |
| 191 | 12 | License NOTICE attributions | OPEN | **OPEN** | NOTICE and attribution legal review is not complete; SBOM alone is not legal clearance. |
| 192 | 12 | SBOM != legal clearance | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 193 | 12 | Components without license expression | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 194 | 12 | Commercial license review maps fonts | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 195 | 12 | Dep + container vuln scan | OPEN | **PARTIAL** | CodeQL/dependency audit succeeded on some PR workflows including #580; no full final-candidate container/package scan is proven. |
| 196 | 12 | CodeQL secret SAST DAST | PARTIAL | **PARTIAL** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 197 | 12 | Signed artifacts provenance | OPEN | **OPEN** | No final signed delivery package/provenance tied to current main; PR #605 provenance steps were skipped after SBOM failure. |
| 198 | 12 | Review #559 attestation key | OPEN | **PARTIAL** | PR #559 was superseded; PR #577 merged the sensitive-HMAC path, but issue #578 records missing attestationVerified/signatureVerified result fields. |
| 199 | 12 | Commit→build→artifact→deploy chain | OPEN | **OPEN** | No current single commit-to-build-to-artifact-to-deployment chain is proven for c9b3a5cc; observed production deployment is older. |
| 200 | 12 | Fresh release manifest | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 201 | 12 | Reproducible/verifiable builds | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 202 | 12 | Download package verify signatures | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 203 | 12 | Release support policy | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 204 | 12 | Remove unproven certified claims | PARTIAL | **PARTIAL** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 205 | 13 | Neon preview acceptance final commit | OPEN | **PARTIAL** | PR #608 run 46880899889 passed isolated Neon Preview migration/HTTP acceptance; deploy was skipped and PR remains Draft. |
| 206 | 13 | Neon PITR if in hosted scope | OPEN | **OPEN** | Conditional on hosted Neon/PITR being in product scope; not marked N/A without written scope decision. |
| 207 | 13 | Neon branch protection limits | OPEN | **BLOCKED** | Last Neon Production inspection showed protected=false and Free plan; paid-plan branch-protection entitlement/compensating controls not approved. |
| 208 | 13 | Compensating controls without protected branches | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 209 | 13 | Vercel domain↔commit binding | OPEN | **OPEN** | Last Vercel Production deployment was on older SHA with no proven binding/alias for current main. |
| 210 | 13 | Vercel env sensitive flags | OPEN | **CLOSED** | Read-only metadata enumerated 49 Vercel env entries: 23 Production-targeted sensitive, 18 encrypted, and 4 plain non-credential settings; no secret values were decrypted. Database credentials, tenant-context HMAC/key JSON and release-attestation keys are sensitive; release identity/policy metadata is encrypted. |
| 211 | 13 | GitHub rulesets required checks | PARTIAL | **PARTIAL** | GitHub protect-main ruleset is present; full matching required-check proof for the final candidate remains outstanding. |
| 212 | 13 | Production env approval policies | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 213 | 13 | OPSC_PRODUCTION_AUTODEPLOY risks | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 214 | 13 | Preview cannot mutate production | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 215 | 13 | Production needs approval gate | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 216 | 13 | Minimize token scopes | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 217 | 13 | Webhooks OIDC env secrets branch protection | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 218 | 13 | All CI on final tip no critical skips | OPEN | **OPEN** | No complete successful required-check matrix was returned for c9b3a5cc; combined status query returned empty and several PR jobs were skipped/cancelled. |
| 219 | 13 | Separate hosted vs self-hosted evidence | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 220 | 14 | Full backend tests | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 221 | 14 | Full mobile/PWA tests | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 222 | 14 | GIS tests real PostGIS | BLOCKED | **BLOCKED** | PR #608 PG18/PostGIS candidate checks succeeded, but relevant GIS PR work is not merged and representative production-shape workload remains unproven. |
| 223 | 14 | Self-hosted fresh install acceptance | BLOCKED | **BLOCKED** | #573 passed fresh Docker stack acceptance on a PR commit; no buyer-host clean install of the final release. |
| 224 | 14 | Docker recreation persistence | BLOCKED | **BLOCKED** | #607 tested volume persistence on candidate branch; not main or buyer-host evidence. |
| 225 | 14 | Backup restore fault injection | BLOCKED | **BLOCKED** | #586/#607 tested selected restore/failure scenarios on candidate branches; full fault-injection matrix on final release remains open. |
| 226 | 14 | Tenant isolation adversarial suite | BLOCKED | **BLOCKED** | #608 passed PG18 tenant isolation on PR head; not merged and does not cover all production/adversarial paths. |
| 227 | 14 | Security regression CodeQL deps | OPEN | **PARTIAL** | CodeQL/security dependency checks pass in some workflows, but final-candidate regression is not green; #605 failed. |
| 228 | 14 | All required checks final candidate | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 229 | 14 | No hide failures via skip | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 230 | 14 | Re-run tests after overlapping fixes | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 231 | 14 | Independent security code review | PARTIAL | **PARTIAL** | Independent Red Team findings exist, but no signed final independent review; #605 regression and SBOM checks failed. |
| 232 | 14 | Buyer env acceptance | BLOCKED | **BLOCKED** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 233 | 14 | Customer-perspective install upgrade restore | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 234 | 14 | Core business flows E2E | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 235 | 14 | Hardware min/recommended measured | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 236 | 14 | Install ops admin recovery guides | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 237 | 14 | Security secrets incident guides | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 238 | 14 | Support matrix SLA if offered | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 239 | 14 | Known limitations residual risks list | PARTIAL | **PARTIAL** | Residuals are documented, but the committed ledger itself is stale and must be reconciled to current main. |
| 240 | 14 | Buyer evidence package tied to commit | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 241 | 14 | Package received == tested package | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |
| 242 | 14 | Final independent review not CI-only | OPEN | **OPEN** | No new item-specific evidence tied to current main was captured in this pass; historical classification retained conservatively. Revalidate against the exact final candidate SHA before closure. |


## Reconciliation addendum — 2026-12-02 (second pass)

### Five additional item closures
- **#1 and #2:** all branch pages have been exhausted and changed-file overlap inventories cover all 37 open PRs. Inventory totals: 582 branches, 37 open PRs and 17 tags. This closes the re-match/review activity, not the open PRs themselves.
- **#22:** merged PR #573 and fresh Docker acceptance checked runtime, worker and migrator boundaries, NOINHERIT/SET-only migration-owner membership, worker grants/RLS and application health.
- **#30:** merged PR #577 plus read-only Vercel metadata confirms the Production tenant-context HMAC variable is present and typed sensitive; the value was not decrypted.
- **#210:** read-only metadata review covered all 49 environment entries and classified secret-bearing Production variables as sensitive/encrypted; no value was decrypted.

### PR #605 — current candidate evidence, not main closure
- Current head: 5266053fb9e246f3faf4e1a913237ff1ab9f5d0c; base c9b3a5cc21990997cfa89a1e8625bb0a1170d076.
- OpsCore CI run 46898304794: verify SUCCESS; encrypted backup tests 10/10; SSRF/DNS-rebinding tests 9/9; Mobile Audit PASS (zero unaccepted HIGH/CRITICAL findings).
- The newest head's isolated PostgreSQL 18 HTTP/tenant acceptance was still running at this audit poll; its self-hosted Compose fresh-stack job was skipped.
- On the immediately preceding candidate head 8ac7d433dd098b583ed59fb183f0dda7888f6e83, isolated PG18 job 143518214808 completed successfully: 346 source-derived tenant routes, signed-context and raw-GUC-forgery checks, cross-tenant fixture denials, a 139-table logical restore drill, and real HTTP plus authenticated Chromium Dispatcher Map/PostGIS acceptance. This is disposable CI evidence, not production isolation certification or buyer-host acceptance.
- Vercel source verification run 46897476800 passed on ancestor b19103db5370913eed711f9c5b22e9c559b649c3, including deterministic SBOM serial, package/lock matching, license-inventory blob and source-commit binding. The latest candidate's Vercel run has not returned yet.
- PR #605 remains open and unmerged. Code-dependent rows #13/#16/#17/#20/#21/#24/#27/#28/#53/#56/#58/#154/#155 stay PARTIAL where implementation is still on an unmerged PR, acceptance scope remains incomplete, or independent review is absent.

### Remaining boundaries
- #25 A7 remains PARTIAL: main CI still runs the SECURITY DEFINER audit in report-only mode and tolerates its exit; strict enforcement is not established.
- #195/#196/#227 remain PARTIAL: backend/mobile dependency audits and CodeQL workflows have some successful runs, but no complete final-release container + secret-SAST + DAST evidence set was established.
- #204/#231 remain PARTIAL: no final independent legal/security certification or signed review has been obtained.
- #53/#56/#58 have expanded candidate regression coverage, but are not promoted to main closure before PR merge and same-head required checks.
- Current main, Vercel Production, Neon Production and buyer-host acceptance have not been changed or certified by this pass.
## Required next actions, in dependency order

1. Fix PR #605 RLS pool-release regression and SBOM Git-blob binding; rerun same-head checks and verify no critical job is skipped.
2. Fix PR #586 Local S3 bucket provisioning, rerun local S3 acceptance, and retain the B2 provider result as a separate proof.
3. Reconcile #581/#585/#586/#593/#607 dependency chain and rerun the paired backup/restore fault matrix on one candidate SHA.
4. Rerun final candidate workflows after overlapping backup/security changes; do not combine evidence from different heads as one pass.
5. Complete buyer-host clean install, upgrade, reboot, container recreation and independent off-site restore; obtain approved RPO/RTO targets and measured results.
6. Finish GIS real-schema/workload proof, physical mobile acceptance, webhook integration, observability, legal/license clearance and signed release provenance.
7. Freeze one candidate SHA, generate final SBOM/manifest/signature, bind tested package to that SHA, and obtain buyer acceptance on that exact package.

**Commercial closure: HOLD.** This reconciliation did not merge PRs, edit main, deploy Vercel Production, change Neon Production, or alter secrets.


---

# Evidence addendum — 2026-12-03

**This addendum supersedes the PR/evidence inventory above where later evidence is available.** The 2026-12-02 item-level distribution and all 242 historical row classifications remain a historical snapshot. They have **not** been recomputed row-by-row against the newer main SHA below; do not reuse the old totals as a current-main reconciliation.

- **Current main SHA (read-only recheck):** `8045015f335a9f97c13da5a0120fa80a71aa5877`
- **Main mutation in this work period:** none
- **PR merges/deployments in this work period:** none
- **Open PR inventory:** 45 total; 8 target the exact current main SHA, 26 target stale main SHAs, 11 are stacked on other branches. Open PR count is not equivalent to unresolved requirement count.

## New candidate evidence — not promoted to main closure

| PR | Exact candidate head | Evidence observed | Remaining boundary |
|---|---|---|---|
| #617 | `ad6287a64aca143393b661d1b89f8fbda22bdf8f` | OpsCore CI and Neon Preview dry-run passed. On isolated Neon project `sweet-union-58466913`, branch `br-muddy-pine-bbrexgxx`, DB `opscore_acceptance`, migration 079 ledger SHA is `09e707c41ef5b97fc2986b7c366fb926a768c10982ee94e6794462d9e176ed40`. Read-only catalog inspection found 14 non-system SECURITY DEFINER functions, each with pinned search_path; an ACL expansion query returned 28 EXECUTE entries and zero PUBLIC grantees. | 079 is applied only on the isolated acceptance branch. No Demo/Production migration or main merge. |
| #618 | `51d6350ea0a2043c8d32ca63a4255be011610f66` | OpsCore CI passed with typed manual approval required before Neon Demo mutations. | No Demo write or merge. |
| #619 | `fa289e5ca8037fca5a782bab31b9a7555d3dfd21` | OpsCore CI passed. Live PostgreSQL 18 tenant pool/RLS/DEFINER acceptance step passed, including the new PgDatabase exception rollback and same-backend reuse assertion. | Disposable CI DB only; Neon Preview and Production PITR probes skipped. |
| #620 | `6ce2d972508b6be7d9e2cc261cca54f4f05655a9` | Vercel source/contract and PostgreSQL 18 acceptance passed; webhook SSRF negative suite 12/12 passed, including IPv4/IPv6 special-use and transition ranges, DNS pinning, redirect rejection and permanent error classification. | No external webhook was contacted; no production deploy. |
| #621 | `4408d5a6b7abe5c1aaf58e6c7211eec38d5d04c1` | Source verification passed: release-proof 19/19 (including actual archive-byte SHA/HMAC binding), backend regression 59/59, platform proof 5/5, self-hosted proof 16/16; CodeQL passed. | PostgreSQL 18 authenticated Dispatcher Map acceptance is still running; detached Sigstore verification remains NOT_VERIFIED / not implemented. No production release. |
| #607 | `c001c0822c0f52a7a39e6172e64183fc72f19979` | Current head DR acceptance passed 46/46; 4 B2 manual-gate/no-delete/no-push contract tests passed; `DISASTER_RECOVERY_OPERATIONAL_ACCEPTANCE=PASS`; CodeQL passed. Previous exact head `5c2b5c52...` also passed OpsCore CI. | Fresh OpsCore CI is still running on current head. Paired B2 bundle upload/download/restore is prepared behind typed manual dispatch, but has not been run. Workflow file is not yet on default branch. |
| #614 | `bc46eb35dac925f784c6a1498930f7fd75f3e377` | Earlier real B2 probe run 46947927235 uploaded 4,096 bytes, verified GOVERNANCE retention, full SHA-256 readback and listing; governance-bypass delete was blocked. Workflow was subsequently changed to manual-only, typed confirmation, read-only GitHub permissions, artifact evidence and no delete attempt. Exact-head CI/CodeQL passed. | This proves a single small B2 object only, not a paired PostgreSQL+attachments backup. No new B2 write after the safety correction. |

## Merge-order and branch hygiene

- #618 is the safety prerequisite before any migration PR that touches the Neon Demo workflow; its explicit mutation gate must land first.
- The backup stack is #581 → #586 → #593 → #607. #607 is based on #593, not main. Its manual B2 paired-bundle workflow becomes dispatchable only after the workflow is present on the default branch.
- #610's two pg_dump/permissions regression tests were ported into #607 and passed in the 46/46 recovery suite. #610 itself remains an open stale-base PR; do not merge duplicate tests separately.
- #614's prior B2 write is historical evidence. The corrected workflow is manual-only and no longer pushes evidence commits or attempts governance-bypass deletion.
- The #617/#618/#619/#620/#621 candidates are still Draft/open and are not main closure.

## Remaining commercial blockers evidenced at this cut

1. **Main integration:** no candidate above is merged. The 45-PR inventory requires explicit deduplication/rebase and an approved merge order; 26 PRs still target stale main SHAs and 11 are stacked.
2. **Paired off-site recovery:** the real B2 probe is only 4 KiB. The full paired database+attachments artifact must be uploaded, downloaded with exact SHA pin, and restored from the downloaded object under the explicit manual gate. The test object will remain under 1-day Governance retention.
3. **Production recovery certification:** Production PITR/read-only probes were skipped in the latest candidate runs. No Production restore drill, RPO/RTO attestation, or production certification is claimed.
4. **Detached release signature:** HMAC attestation verification is covered; detached Sigstore signature verification is not implemented and must remain false until actually verified.
5. **Mobile commercial release:** a debug/preview artifact is not a signed production APK/AAB. Keystore custody, signed release artifact, update/rollback and physical-device acceptance remain external gates.
6. **Legal/SBOM:** inventory generation is not legal clearance. Third-party license review, NOTICE completeness and final buyer-facing SBOM/license decision remain unresolved.
7. **Customer Demo qualification:** tenant A/B dataset, work-order/technician population, isolation proof and demo-only wipe/restore acceptance remain outstanding.
8. **GIS/provider qualification:** production tile/geocoding/routing provider choice, credentials/licensing and self-hosted service acceptance remain distinct from local PostGIS/Chromium CI.

**Decision:** candidate test evidence improved materially, but the project is still **NOT READY for commercial production handoff**. Do not mark any new 242-item row CLOSED solely from these candidate PR results. Recompute the complete 242-row ledger against the exact post-merge main SHA after the user authorizes the merge sequence and after all external acceptance gates are exercised.


## Merge-train map — 2026-12-03 (do not auto-merge)

| Track | Dependency order / decision | Gate before promotion |
|---|---|---|
| Current-main security | #618 first; then #617. #619, #620 and #621 are independent current-main candidates. | Exact-head CI already passed on recorded heads; re-run after any rebase. #617's Demo workflow safety dependency must remain satisfied. |
| Paired self-hosted recovery | #581 → #586 → #593 → #607. | #607's Docker/systemd acceptance passed; real B2 paired-object upload/download/restore remains unrun and is gated by typed manual dispatch after the workflow is on default branch. |
| Standalone S3 backup | #585 is a separate DB-only path; #586 contains a different paired-bundle adapter. | Decide whether standalone DB-only backup is a supported independent product path or superseded. Do not merge both adapters without a file-level reconciliation. |
| B2 credential probe | #614 is independent and now manual-only. | Its earlier 4 KiB probe passed, but it is not the paired backup qualification. Its workflow needs to land on default branch before another manual dispatch. |
| Android commercial | #606 is a current-main candidate; #615 is stacked on `opscore/stage7-stage8`, not directly on #606. | Reconcile the branch lineage; signed keystore custody, signed artifact, update/rollback and physical Android+iOS acceptance are still external gates. |
| GIS / Digital Twin | #496 → #498 → #499 → #503 → #505 → #508 → #509; #510 is a separate validation-only branch. | Reconcile the entire stack to current main; issue #501/#504/#506 still require actual application GIS schema, signed tenant GiST plan and live Dispatcher Map integration. |
| i18n | #566 and #567 are competing locale/pricing candidates. | Select one only after official registry mapping, locale completeness and machine-draft disclosures are verified. |
| Accessibility | #522 and #568 overlap but target different historical bases. | Compare exact findings and test evidence against current main before choosing/merging. |
| Legacy security supersets | #605, #608 and #601 are stale broad branches. | Focused remediations now live in #617–#621; do not merge the old broad branches wholesale. |
| Dependency automation | #587, #588 and #590 target exact current main; #589/#592 target stale bases. | Run exact-head checks and review lockfile/package compatibility before promotion. |
| Documentation / inventory | #569–#571, #582–#584, #604 and #609 are historical documentation candidates. | Reconcile each document's main SHA and evidence references; do not merge stale counts as current. |

**Branch hygiene rule:** the 26 stale-main PRs and 11 stacked PRs must be reviewed individually. Do not mass-retarget, rebase, merge, close, or delete branches based only on their titles. First compare each branch's changed files and dependency chain to current `main`, then select the smallest surviving patch and rerun exact-head CI.
