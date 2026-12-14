# OpsCore Enterprise — Main Baseline & Branch Harvest Register

**Purpose:** Preserve the exact repository state inherited from `main` and maintain an auditable, branch-by-branch comparison record before repository cleanup.

## 1. Baseline identity

- Repository: `mosamiryamany-hub/opscore-platform`
- Default/reference branch: `main`
- Documentation branch: `docs/branch-harvest-main-baseline-20261214`
- Baseline rule: this branch was created directly from `main`. Its parent commit is therefore the authoritative snapshot of the complete tracked repository tree at branch creation.
- Baseline commit (exact `main` parent): `7124c7992e77a95e8ee3d20df51f1be61e7bd766`.
- Baseline tree: the Git tree at that parent commit is the complete machine-readable inventory of all tracked paths, file contents, executable bits, symlinks and subtrees. Do not substitute a hand-written feature list for this tree.
- This documentation branch is a preservation/audit workspace. It is not a replacement for `main`, and nothing here is considered shipped or closed until independently integrated into `main`.

## 2. What is preserved from main

Because the branch starts at `main`, it preserves the complete Git snapshot of `main` at creation, not merely a selected documentation subset. This includes, without limitation:
- application source code and user interfaces;
- backend services, APIs, workers, scripts and configuration;
- database schemas, SQL migrations and seed/reference data tracked in Git;
- web, Android, iOS and shared/mobile source;
- tests, fixtures, mocks and test utilities;
- CI workflows, build/release/deployment automation;
- security, authorization, tenant-isolation and policy code;
- infrastructure, operational tooling and backup/restore assets;
- documentation, closure evidence, baseline records and project metadata;
- all other tracked files and directories present in the baseline tree.

**Important scope limit:** Git does not preserve untracked files, ignored local files, secrets stored outside the repository, external database state, deployed artifacts, or remote service state. Those must be recorded separately when relevant; never imply that the branch snapshot contains them.

## 3. Evidence hierarchy and decision rules

Every candidate branch must be compared against the same recorded `main` SHA for that batch. If `main` moves during the batch, record both the starting and ending SHA and restart/rebase the comparison against the new head where required.

Classify each branch and each material feature separately:

| Classification | Meaning | Required evidence |
|---|---|---|
| `UNIQUE_COMPLETE` | Complete feature absent from main | Full diff, implementation path, tests, migration/runtime dependencies, security and operational review |
| `UNIQUE_PARTIAL` | Unique feature exists but is incomplete | Exact present/missing components, failing or absent tests, blockers and completion steps |
| `PARTIAL_ON_MAIN` | Main contains part of the capability | File/function-level mapping of present vs missing behavior |
| `MAIN_STRONGER` | Main implements the same capability more completely or safely | Direct code/test comparison proving stronger behavior; identify any branch-only value |
| `DUPLICATE` | No material unique change remains | Diff/patch and file comparison plus dependency/evidence checks |
| `INCOMPLETE` | Work is unfinished or unverifiable | Exact gaps, failed checks, missing runtime/device/production evidence |
| `CONFLICT` | Branch change conflicts with main architecture or current policy | Conflict paths and technical rationale |
| `HOLD_FOR_EVIDENCE` | Cannot safely decide | Missing source, CI, PR, deployment, migration or ownership evidence |

Do not classify a whole branch based on one matching file. A feature may be split across SQL, service, API, UI, tests, workflows and documentation. Record each layer independently.

## 4. Required inspection record for every branch

For each branch, record:

1. Branch name, current head SHA, commit date, author/committer where relevant, and upstream/fork status.
2. Base/merge-base against the batch's `main` SHA; ahead/behind counts; complete commit list.
3. Changed paths and per-file status/additions/deletions; rename detection; deleted files; generated/vendor files.
4. Patch-level comparison and equivalent changes already present on main (including cherry-picks, squash merges and equivalent implementations).
5. Feature inventory by domain and user-visible behavior.
6. Backend/API/service, frontend/UI, database/migration, mobile/native, infrastructure and configuration coverage.
7. Tests added/changed, exact commands, CI run IDs, jobs, results, logs and known gaps.
8. Security: authn/authz, tenant boundaries, signed context, secrets, data exposure, input validation and abuse cases.
9. Data safety: migration ordering/idempotency/rollback, backup/restore, retention and compatibility.
10. Runtime evidence: preview/staging/production/device evidence, environment and commit association. Mark unavailable evidence explicitly.
11. PRs/issues/reviews/comments/release references and whether any open automation or deployment still depends on the branch.
12. Documentation/evidence assets and whether their claims are reproducible from the recorded commit.
13. Exact comparison against main: present, absent, weaker, stronger, equivalent, or not verifiable.
14. Recommended action: preserve for merge, cherry-pick selectively, port/reimplement, close PR, retain as evidence, or eligible for deletion.
15. Reviewer, inspection date, evidence links and confidence.

## 5. Branch deletion gate — mandatory

A branch is **not eligible for deletion** until all are true:
- its full commit/file diff has been inspected against the recorded main baseline;
- every potentially unique feature has been mapped to main or explicitly rejected with rationale;
- required tests and runtime evidence have been assessed;
- no open PR, workflow, deployment, release, rollback, audit or external process depends on it;
- no evidence-only or recovery purpose would be lost;
- any useful unique work has been integrated and verified on main, or deliberately archived with a durable reference;
- branch head SHA, comparison SHA, decision, reviewer and deletion rationale are recorded here.

A closed PR does not prove its branch is disposable. A branch with no PR is not automatically disposable. Similar names, old timestamps, patch-id matches, or a file existing on main are not sufficient deletion evidence. Never delete `main`, protected release/recovery refs, or a branch whose purpose is unresolved.

## 6. Batch 1 — first 20 branches

The following is the ordered worklist supplied for the first inspection batch. Listing is not evidence that inspection or deletion has occurred.

| # | Branch | Status |
|---:|---|---|
| 1 | `acceptance/restore-ownership-48-20261211` | TRIAGED — whole branch HOLD_FOR_EVIDENCE; cross-cluster restore UNIQUE_PARTIAL; main item-48 implementation MAIN_STRONGER; report [001](batch-001/001-acceptance-restore-ownership-48-20261211.md) |
| 2 | `acceptance/revalidate-docker-224-225-20261211` | INSPECTED — DUPLICATE; PR #893 merged; both trigger docs identical on main; CI 48796554881 and 48796554850 passed; B2 steps skipped; deletion candidate after dependency sweep; report [002](batch-001/002-acceptance-revalidate-docker-224-225-20261211.md) |
| 3 | `audit/blocked-acceptance-20261211-r2` | INSPECTED — DUPLICATE; PR #876 merged; 3 docs identical on main; DR/self-hosted CI passed, B2 skipped; deletion candidate; report [003](batch-001/003-audit-blocked-acceptance-20261211-r2.md) |
| 4 | `audit/blocked-acceptance-20261211` | INSPECTED — DUPLICATE; PR #874 closed unmerged; 3 docs identical on main via branch 003; CI passed, B2 skipped; deletion candidate; report [004](batch-001/004-audit-blocked-acceptance-20261211.md) |
| 5 | `audit/ledger-integrity-final-projection-20261214` | INSPECTED — UNIQUE_PARTIAL integrity audit/test; CONFLICT ledger rewrite (task forbids); stale base 97648d8; PR #1022 closed unmerged; report [005](batch-001/005-audit-ledger-integrity-final-projection-20261214.md) |
| 6 | `audit/ledger-integrity-reclassification-97648d8-20261214` | INSPECTED — DUPLICATE JSON of 007; superseded PR #1020; CONFLICT ledger rewrite; CI failures; report [006](batch-001/006-audit-ledger-integrity-reclassification-97648d8-20261214.md) |
| 7 | `audit/ledger-integrity-reconciliation-final-20261214` | INSPECTED — DUPLICATE of 005 projection; superseded PR #1021; CONFLICT ledger rewrite; CI failures; report [007](batch-001/007-audit-ledger-integrity-reconciliation-final-20261214.md) |
| 8 | `audit/unified-enterprise-baseline-20261214` | INSPECTED — 8 docs identical on main; 3 release/device docs superseded by stronger main versions; no product code; PR #1029 closed unmerged; deletion candidate; report [008](batch-001/008-audit-unified-enterprise-baseline-20261214.md) |
| 9 | `chore/closure-gates-38-40-229-20261210` | INSPECTED — gates 38/229 exact on main; schema parser stronger on main; PR #824/#826 superseded by merged #833; deletion candidate; report [009](batch-001/009-chore-closure-gates-38-40-229-20261210.md) |
| 10 | `chore/closure-ledger-main-rebind-3adf6cf-20261214` | INSPECTED — PR #1019 merged; historical metadata-only pointer change superseded by later main ledger; no product diff; deletion candidate; report [010](batch-001/010-chore-closure-ledger-main-rebind-3adf6cf-20261214.md) |
| 11 | `chore/closure-ledger-post-848-pointer-20261210` | INSPECTED — PR #850 merged; 99/7/64/72 historical pointer snapshot superseded by main 234/8; report [011](batch-001/011-chore-closure-ledger-post-848-pointer-20261210.md) |
| 12 | `chore/internal-cleanup-gaps` | INSPECTED — UNIQUE_PARTIAL i18n native-review JSON (89 keys, no reviewer, Arabic pending); map CSP work merged via #96; mobile/release config stale; HOLD; report [012](batch-001/012-chore-internal-cleanup-gaps.md) |
| 13 | `chore/ledger-main-pointer-rebind-20261213` | INSPECTED — PR #1003 closed unmerged, superseded by #1013; historical 206/14/22 pointer; report [013](batch-001/013-chore-ledger-main-pointer-rebind-20261213.md) |
| 14 | `chore/ledger-main-pointer-rebind-b1d2c2a` | INSPECTED — PR #1013 merged; historical 233/9 pointer superseded by #1031/current main; report [014](batch-001/014-chore-ledger-main-pointer-rebind-b1d2c2a.md) |
| 15 | `chore/ledger-rebind-048d5ffe` | INSPECTED — PR #1031 merged; JSON and Markdown blobs exactly identical to current main; DUPLICATE; report [015](batch-001/015-chore-ledger-rebind-048d5ffe.md) |
| 16 | `chore/ledger-rebind-after-813-20261210` | INSPECTED — PR #814 merged; 77/26/64/75 historical metadata-only snapshot; report [016](batch-001/016-chore-ledger-rebind-after-813-20261210.md) |
| 17 | `chore/main-hygiene-deep-clean-20261214` | INSPECTED — PR #1034 merged; hygiene docs/verifier identical on main; some removed patch/raw files reappeared in current main; deletion candidate with file-retention caveat; report [017](batch-001/017-chore-main-hygiene-deep-clean-20261214.md) |
| 18 | `chore/map-csp-contract-main-followup-20261114` | INSPECTED — PR #93 superseded by merged #96; CSP test and map defaults present on main; DUPLICATE; report [018](batch-001/018-chore-map-csp-contract-main-followup-20261114.md) |
| 19 | `chore/rebind-ledger-main-after-831-20261210` | INSPECTED — PR #832 merged; 95/11/64/72 historical metadata-only snapshot; report [019](batch-001/019-chore-rebind-ledger-main-after-831-20261210.md) |
| 20 | `chore/rebind-mobile-selfhosted-ledger-20261212` | INSPECTED — PR #935 closed unmerged; buyer install + app/DB volume recreation checks present on main; ledger stale; PR #960 merged; report [020](batch-001/020-chore-rebind-mobile-selfhosted-ledger-20261212.md) |

For each row, add a dedicated report under `docs/branch-harvest/batch-001/` named with a stable ordinal and sanitized branch slug. Do not overwrite prior reports; append dated addenda when new evidence appears.

## 7. Previously observed partial comparisons — not final verdicts

These are leads from earlier spot checks only. They must be revalidated against the baseline SHA and expanded to all changed files before decisions:

- Global Supply: `backend/sql/postgres/090_supply_chain_customer_marketplace.sql` and `backend/web/supply-chain.html` were previously observed matching main; `091...`, `enterprise-supply-chain.js` and service tests differed. Do not call the full feature duplicate or complete without full layer-by-layer review.
- Enterprise Complete: `backend/web/executive-command-room.html`, `backend/web/decision-simulation-room.html` and `backend/test/contact-center-first-response-sla.test.js` were previously observed matching main; `backend/src/financial-portfolio-report.js` differed.
- Buyer Delivery: `backend/scripts/backup-postgres-encrypted.js` and `backend/src/branding-config.js` were previously observed matching main; this does not prove delivery tracking, proof-of-delivery, notification or permission flows are complete.
- i18n/pricing: detailed file-level comparison remains outstanding.
- Signed Tenant Context: main has related security architecture; exact branch-only changes and post-fix CI evidence remain to be reviewed.

These leads do not describe the first 20 branches unless a direct branch identity/path match is established.

## 8A. Audit completeness boundary — mandatory before final batch closure

The first 20 branches have received an initial branch-level triage and an individual report. This is **not** the final exhaustive inspection or deletion approval.

Still required before `BATCH_1_COMPLETE`:
- Attach the complete branch-only commit list (all commits after the exact merge-base, including merge commits) to each report. Head SHA, merge-base and ahead/behind were captured; the complete commit enumeration has not yet been attached.
- Complete the cross-reference sweep for each candidate against open/closed PRs, workflow branch filters and dispatch inputs, deployment/release/rollback references, automation and recovery procedures.
- Finish any deeper per-file/runtime/security/migration review explicitly left as a hold in reports 001, 005 and 012.
- Recheck the branch head and main SHA immediately before any deletion decision.
- Obtain a separate review of each deletion decision; delete none during this triage stage.

Until those steps pass, branch-level “deletion candidate” means **candidate for the final gate only**, not eligible or approved for deletion. No branch has passed the deletion gate. Do not announce `BATCH_1_COMPLETE`.

## 8. Batch summary — fill only from verified reports

- Batch main start SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Batch main end SHA (last verified snapshot): `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Branches triaged: 20 / 20 (full commit inventories and dependency sweep still pending)
- Unique complete features: 0 confirmed
- Unique partial features: 3 (branch 001 cross-cluster role/database restore acceptance; branch 005 ledger-integrity audit/test candidate; branch 012 native i18n review workflow)
- Features partially present on main: 1 overlap (branch 001's object-level ownership/ACL coverage overlaps main; its cross-cluster role/database restore path remains branch-unique)
- Main-stronger comparisons: 12 (001, 008, 009, 010, 011, 012, 013, 014, 016, 017, 019, 020)
- Exact duplicates: 7 branch-level candidates (002, 003, 004, 006, 007, 015, 018; deletion still gated); branch 008's architecture docs are duplicate while its three release docs are superseded
- Incomplete/conflicting branches: 3 ledger-projection branches (005, 006, 007) require separate authorization/revalidation; branch 005 also contains a unique partial audit/test candidate
- Hold-for-evidence branches: 3 (001, 005, 012); deletion candidates pending dependency sweep: 002/003/004/006/007/008/009/010/011/013/014/015/016/017/018/019/020
- Branches approved for deletion: 0 (none until evidence gate passes)
- Branches actually deleted: 0
- Batch disposition: `BATCH_1_TRIAGE_COMPLETE_NOT_FINAL` (20/20 initial reports created; complete commit lists/dependency sweep pending; no deletion approved or executed)

## 9. Integrity rules

- Do not edit `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` as part of branch harvesting.
- Do not change closure states or rebind ledger pointers through this audit.
- Do not treat this register as product/runtime evidence.
- Preserve exact SHAs and immutable URLs for every source.
- Separate verified facts, historical observations, hypotheses and recommendations.
- Any deletion decision must cite the report that satisfies every deletion gate.
- Final closure is based on evidence present on `main` at a specific SHA, not on this documentation branch.

---

## الدفعة الثانية — الفروع 021–040 (2026-12-14)

- مرجع المقارنة: `main` = `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (تحقق قبل الجولة وبعدها: مطابق، لم يتحرك).
- عدد التقارير: 20 (مجلد `docs/branch-harvest/batch-002/`).
- لم يُحذف ولم يُدمج أي فرع في هذه الجولة.

| # | الفرع | SHA | a/b | القرار |
|---|---|---|---|---|
| 021 | chore/revalidate-items-29-on-main-20261210 | 7a64933 | 2/188 | DELETE_CANDIDATE |
| 022 | chore/wave2-evidence-workflow-branch-hygiene-20261214 | 7788d97 | 4/1 | DELETE_CANDIDATE |
| 023 | chore/ws01-close-7-8-10-20261202 | 13c45a6 | 5/571 | HOLD_FOR_EVIDENCE |
| 024 | ci/container-vuln-scan-195-20261211 | e369954 | 4/140 | DELETE_CANDIDATE |
| 025 | ci/mobile-mainline-platform-builds-20261214 | a677cd9 | 19/2 | KEEP_EXTRACT |
| 026 | ci/run-observability-runtime-evidence-main-sync-20261210 | c61a1d0 | 1/185 | DELETE_CANDIDATE |
| 027 | ci/run-observability-runtime-evidence-on-main-20261210 | efd81e1 | 1/186 | DELETE_CANDIDATE |
| 028 | closure/close-5-partials-main-evidence-20261212 | — | 3/102 | KEEP_EXTRACT |
| 029 | closure/current-main-restore-fault-acceptance-20261213 | — | 5/44 | DELETE_CANDIDATE |
| 030 | closure/direct-close-29-partial-20261211 | — | 4/95 | DELETE_CANDIDATE |
| 031 | closure/direct-close-63-blocked-three-teams-20261211 | — | 5/94 | DELETE_CANDIDATE |
| 032 | closure/final-blocked-22-item-205-evidence | — | 1/73 | DELETE_CANDIDATE |
| 033 | closure/final-blocked-22-live-status-20261212 | — | 3/66 | DELETE_CANDIDATE |
| 034 | closure/final-blocked-22-single-team | — | 1/74 | DELETE_CANDIDATE |
| 035 | closure/item60-snapshot-id-evidence-20261212 | — | 2/102 | DELETE_CANDIDATE |
| 036 | closure/item189-grafana-runtime-20261210 | — | 3/183 | DELETE_CANDIDATE |
| 037 | closure/item-109-111-external-map-default | — | 1/124 | HOLD_FOR_EVIDENCE |
| 038 | closure/item-193-licence-metadata | — | 9/130 | MAIN_STRONGER (مع بند معلق) |
| 039 | closure/item-195-container-vulnerabilities | — | 4/127 | DELETE_CANDIDATE |
| 040 | closure/items-80-89-91-current-main-revalidation-20261212 | — | 43/29 | MAIN_STRONGER (مع بند معلق) |

**الحصيلة:** 14 مرشح حذف · 2 احتفاظ للاستخراج · 2 معلق لأدلة · 2 main أقوى مع بند معلق. **المحذوف فعليًا: 0.**


## 10. الدفعة الثانية — ملحق النتائج التفصيلية المؤكدة من تقارير 021–040

**حالة التوثيق:** `BATCH_2_COMPLETE` — تم التحقق من وجود 20 تقريرًا مستقلًا في `docs/branch-harvest/batch-002/` على فرع التوثيق. هذا اكتمال تسليم التقارير، وليس تصريح حذف أو ادعاء اجتياز كل اختبارات التشغيل.

### مرجع main وسلامة المستودع
- SHA المقارنة وبداية/نهاية الجولة المبلغ عنها: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`.
- تحقق GitHub API الحالي أثناء تسجيل هذا الملحق: main ما زال عند SHA نفسه.
- رأس فرع التوثيق الذي أبلغت به الجولة: `279ea65adc2371f82d47225f802c1a1d1bc7af24`. هذا رأس سابق موثق في تقرير الجولة؛ commit هذا الملحق سيصبح أحدث منه.
- لم يجر حذف أو دمج أي فرع في الجولة الثانية.
- وفق تقرير الجولة، commit رفع التقارير غيّر 21 ملفًا ولم يتضمن `UNIFIED_CLOSURE_LEDGER_242.json` (`LEDGER_IN_COMMIT=0`).

### المؤشرات المجمعة
| المؤشر | النتيجة | التفسير |
|---|---:|---|
| تقارير الفروع | 20/20 | الملفات 021–040 موجودة على الفرع |
| ميزات فريدة مكتملة | 4 | كلها في الفرع 025، ولم تُدمج بعد في main |
| ميزات فريدة جزئية | 3 | واحدة في 025 واثنتان موثقتان ضمن 028 |
| وظائف جزئية على main | 3 | منها بوابة الخادم وعلم dispatcher في 037، وbootstrap في 040 |
| مقارنات main أقوى | 5 | 024 و029 و031 و032/033 و038/040 وفق التقرير التفصيلي |
| فروع مكررة | 12 | حسب مطابقة blobs أو وصول المحتوى عبر squash |
| مرشحو الحذف | 14 | توصية أولية فقط؛ ليست موافقة حذف |
| فروع تحتاج أدلة إضافية | 4 | 023 و037 و038 و040 |
| المحذوف/المدمج في الجولة | 0/0 | لا حذف ولا دمج |

### القرارات الفردية — 021 إلى 040
| # | الفرع | SHA مختصر | ahead/behind | PR | القرار |
|---:|---|---|---:|---|---|
| 021 | `chore/revalidate-items-29-on-main-20261210` | `7a64933` | 2/188 | #827 مغلق | `DELETE_CANDIDATE` |
| 022 | `chore/wave2-evidence-workflow-branch-hygiene-20261214` | `7788d97` | 4/1 | #1035 مغلق | `DELETE_CANDIDATE` |
| 023 | `chore/ws01-close-7-8-10-20261202` | `13c45a6` | 5/571 | #611 مغلق | `HOLD_FOR_EVIDENCE` |
| 024 | `ci/container-vuln-scan-195-20261211` | `e369954` | 4/140 | #894 مغلق | `DELETE_CANDIDATE` |
| 025 | `ci/mobile-mainline-platform-builds-20261214` | `a677cd9` | 19/2 | #1032 مفتوح | `KEEP_EXTRACT` |
| 026 | `ci/run-observability-runtime-evidence-main-sync-20261210` | `c61a1d0` | 1/185 | #831 مغلق | `DELETE_CANDIDATE` |
| 027 | `ci/run-observability-runtime-evidence-on-main-20261210` | `efd81e1` | 1/186 | #830 مغلق | `DELETE_CANDIDATE` |
| 028 | `closure/close-5-partials-main-evidence-20261212` | — | 3/102 | #949 مغلق | `KEEP_EXTRACT` |
| 029 | `closure/current-main-restore-fault-acceptance-20261213` | — | 5/44 | #988 مغلق | `DELETE_CANDIDATE` |
| 030 | `closure/direct-close-29-partial-20261211` | — | 4/95 | #908 مغلق | `DELETE_CANDIDATE` |
| 031 | `closure/direct-close-63-blocked-three-teams-20261211` | — | 5/94 | #912 مغلق | `DELETE_CANDIDATE` |
| 032 | `closure/final-blocked-22-item-205-evidence` | — | 1/73 | #970 مغلق | `DELETE_CANDIDATE` |
| 033 | `closure/final-blocked-22-live-status-20261212` | — | 3/66 | #971 مغلق | `DELETE_CANDIDATE` |
| 034 | `closure/final-blocked-22-single-team` | — | 1/74 | #969 مدموج | `DELETE_CANDIDATE` |
| 035 | `closure/item60-snapshot-id-evidence-20261212` | — | 2/102 | #951 مغلق | `DELETE_CANDIDATE` |
| 036 | `closure/item189-grafana-runtime-20261210` | — | 3/183 | #834 مغلق | `DELETE_CANDIDATE` |
| 037 | `closure/item-109-111-external-map-default` | — | 1/124 | #920 مغلق | `HOLD_FOR_EVIDENCE` |
| 038 | `closure/item-193-licence-metadata` | — | 9/130 | #910 مغلق | `MAIN_STRONGER` مع بند معلق |
| 039 | `closure/item-195-container-vulnerabilities` | — | 4/127 | #915 مغلق | `DELETE_CANDIDATE` |
| 040 | `closure/items-80-89-91-current-main-revalidation-20261212` | — | 43/29 | #987 مغلق | `MAIN_STRONGER` مع بند معلق |

### أهم حصاد الميزات — الفرع 025
التقرير 025 يحدد أربع قدرات غير موجودة على main عند SHA المقارنة:
1. `mobile/scripts/patch-expo-modules-jsi.js` مع اختبار `patch-expo-modules-jsi.test.js` لمعالجة توافق ExpoModulesJSI مع Swift 6 concurrency.
2. Workflow `.github/workflows/mobile-ios-archive-validation.yml` للتحقق من أرشفة iOS على macOS/Xcode/Swift المحددة في التقرير.
3. تشغيل Android commercial release workflow على push إلى main.
4. ربط `postinstall` في `mobile/package.json` بسكربت التصحيح.

هذه العناصر مصنفة `UNIQUE_COMPLETE` من حيث وجود ملفات/تكوين واختبار مرافق بحسب التقرير، لكنها **لم تُختبر محليًا في جولة الحصاد** ولم يثبت تنفيذ أرشفة iOS فعلية. كما أن PR #1032 كان مفتوحًا وقت الفحص. يوجد اختبار إضافي `patch-expo-network.test.js` بلا سكربت تنفيذ مرافق، وتصنيفه `UNIQUE_PARTIAL`. القرار: `KEEP_EXTRACT`، لا حذف ولا دمج تلقائي؛ يلزم تقييم واختبار ثم PR مستقل إلى main.

### فجوات الأدلة التي تمنع الحذف النهائي
1. **023:** قراءة `mobile/package.json` على main للتحقق من minimatch 11.0.10؛ لا يُحذف حتى حسمها.
2. **037:** مقارنة diff كامل لـ`backend/web/dispatcher-map.js` و`backend/scripts/pwa-map-browser-audit.js` لتحديد ما إذا كان منطق منع الأصول الخارجية وتدقيق المتصفح مكتملاً على main.
3. **038:** مقارنة `scripts/generate-sbom.js` نصيًا بين الفرع وmain.
4. **040:** مقارنة `scripts/generate-sbom.js` و`install.sh` و`backend/scripts/bootstrap.js` نصيًا.
5. لم تُشغّل اختبارات محلية على فروع الدفعة الثانية في هذه الجولة؛ بيانات CI وحدها لا تثبت نجاحًا وظيفيًا محليًا.
6. ملفات Artifacts الثنائية القديمة، ومنها صور Grafana المشار إليها للبند 189، لم تكن قابلة للاسترجاع وقت الفحص؛ لا يُدعى امتلاكها لمجرد وجود وثائق نصية.

### بوابة الحذف
- عدد `DELETE_CANDIDATE` لا يعني أن الشروط السبعة للحذف اجتازت.
- لا فرع من الدفعة الثانية معتمد للحذف بموجب هذا الملحق.
- يجب إعادة فحص SHA الفرع وSHA main، ثم إتمام PR/workflow/deployment/restore dependency sweep، وحفظ الأدلة، والحصول على مراجعة مستقلة قبل حذف أي ref.
- لا تغيير لحالات السجل أو `UNIFIED_CLOSURE_LEDGER_242.json` ضمن الحصاد.

### روابط تقارير الدفعة الثانية
- [021](batch-002/021-chore-revalidate-items-29-on-main-20261210.md) · [022](batch-002/022-chore-wave2-evidence-workflow-branch-hygiene-20261214.md) · [023](batch-002/023-chore-ws01-close-7-8-10-20261202.md) · [024](batch-002/024-ci-container-vuln-scan-195-20261211.md) · [025](batch-002/025-ci-mobile-mainline-platform-builds-20261214.md)
- [026](batch-002/026-ci-run-observability-runtime-evidence-main-sync-20261210.md) · [027](batch-002/027-ci-run-observability-runtime-evidence-on-main-20261210.md) · [028](batch-002/028-closure-close-5-partials-main-evidence-20261212.md) · [029](batch-002/029-closure-current-main-restore-fault-acceptance-20261213.md) · [030](batch-002/030-closure-direct-close-29-partial-20261211.md)
- [031](batch-002/031-closure-direct-close-63-blocked-three-teams-20261211.md) · [032](batch-002/032-closure-final-blocked-22-item-205-evidence.md) · [033](batch-002/033-closure-final-blocked-22-live-status-20261212.md) · [034](batch-002/034-closure-final-blocked-22-single-team.md) · [035](batch-002/035-closure-item60-snapshot-id-evidence-20261212.md)
- [036](batch-002/036-closure-item189-grafana-runtime-20261210.md) · [037](batch-002/037-closure-item-109-111-external-map-default.md) · [038](batch-002/038-closure-item-193-licence-metadata.md) · [039](batch-002/039-closure-item-195-container-vulnerabilities.md) · [040](batch-002/040-closure-items-80-89-91-current-main-revalidation-20261212.md)

**الخلاصة التنفيذية:** `BATCH_2_COMPLETE` من ناحية وجود التقارير العشرين وتوثيق نتائجها. أما نقل ميزات 025 والحسم النهائي للفروع الأربعة ذات فجوات الأدلة والحذف، فهي أعمال مستقلة لم تُنفذ بعد.
