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


## 11. Batch 003 — branches 041–060 (2026-12-14)

- Comparison target: `main` SHA `7124c7992e77a95e8ee3d20df51f1be61e7bd766`; re-read from GitHub immediately before this register update and unchanged.
- Documentation branch: `docs/branch-harvest-main-baseline-20261214`.
- Individual reports: 20/20 created under `docs/branch-harvest/batch-003/`.
- No branch was deleted, merged, or modified. No product files were written to `main`.
- Every report is explicitly `INITIAL_TRIAGE_ONLY`; this batch is **not** declared complete.

| # | Branch | Head SHA (short) | Ahead/behind | Main changed-path summary | Initial assessment |
|---:|---|---|---:|---|---|
| 041 | `closure/items-82-86-118-119-evidence` | `99e6a51` | 8/111 | Offline resend test; mobile sync-scope helper/test; self-hosted acceptance script/workflow; license/SBOM metadata | `HOLD_FOR_EVIDENCE` — strongest potential unique code/test candidate |
| 042 | `closure/items-89-91-exact-main-acceptance-20261212` | `5dc70dd` | 6/45 | Backup archive, self-hosted restore and concurrent pg_dump acceptance scripts | `HOLD_FOR_EVIDENCE` — expanded acceptance test candidate |
| 043 | `closure/items-89-91-fault-stress-acceptance-20261212` | `8ab5304` | 6/46 | Self-hosted acceptance script (+108 lines) | `HOLD_FOR_EVIDENCE` — test refinement; overlap with 042 requires exact diff |
| 044 | `closure/ledger-53-54-current-main-20261212` | `a27357b` | 3/100 | Protected ledger JSON/Markdown only | `CONFLICT` |
| 045 | `closure/ledger-82-86-118-127` | `58778e9` | 2/110 | Protected ledger JSON/Markdown; license/SBOM metadata | `CONFLICT` |
| 046 | `closure/ledger-close-80-89-91-20261213` | `19325b2` | 5/26 | Protected ledger; item 80/89/91 evidence note; license inventory | `CONFLICT` with a document requiring evidence review |
| 047 | `closure/ledger-close-109-111` | `b4244d3` | 1/123 | Protected ledger JSON only | `CONFLICT`; no independent code/test change observed |
| 048 | `closure/ledger-close-191-167-193-196` | `3b5160c` | 3/129 | Protected ledger; evidence-status note; license/SBOM metadata | `CONFLICT` with evidence-note review |
| 049 | `closure/ledger-close-195` | `71e3776` | 1/126 | Protected ledger JSON only | `CONFLICT`; no scanner implementation/test observed |
| 050 | `closure/ledger-current-main-evidence-20261212` | `4b7bbe7` | 3/102 | Protected ledger; item 59/60/66/67/74/77/81/92 evidence note | `CONFLICT` with evidence-note review |
| 051 | `closure/ledger-rebind-runs` | `0699e5e` | 1/128 | Protected ledger JSON only | `CONFLICT`; metadata rebind not a product feature |
| 052 | `closure/partial-18-current-main-revalidation-20261212` | `a49419e` | 1/76 | External-gates revalidation note | `HOLD_FOR_EVIDENCE` |
| 053 | `closure/partial-items-111-116-124-evidence-20261210` | `cc032e6` | 3/176 | New evidence-scope test; protected ledger JSON/Markdown | `CONFLICT` + isolated test candidate |
| 054 | `closure/reassign-blocked-87-96-team4-selfhosted-20261212` | `7e020af` | 3/109 | Team reassignment/technical scope note | `HOLD_FOR_EVIDENCE` |
| 055 | `closure/rebind-main-pointer-after-834-20261210` | `8e699e9` | 6/182 | Item-10 evidence note; protected ledger JSON/Markdown | `CONFLICT` + evidence-note review |
| 056 | `closure/rebind-partial-inrepo-evidence-20261212` | `69cfc74` | 4/102 | Protected ledger JSON/Markdown only | `CONFLICT` |
| 057 | `closure/registry-atomic-20261212` | `54efff6` | 3/109 | Protected ledger JSON/Markdown; license inventory | `CONFLICT` |
| 058 | `closure/status-doc-195` | `6c01fad` | 1/125 | Evidence-status note only | `HOLD_FOR_EVIDENCE` |
| 059 | `closure/team1-dr-current-main-acceptance-20261212` | `00eb997` | 4/75 | DR operational acceptance workflow; OpsCore CI workflow | `HOLD_FOR_EVIDENCE` — workflow-only candidate |
| 060 | `closure/team1-evidence-rebind-20261212` | `2990c9b` | 2/98 | Post-merge Team 1 evidence note; protected ledger projection | `HOLD_FOR_EVIDENCE` — evidence SHA chronology mismatch to resolve |

### 11.1 First value signals — not final acceptance

1. **Branch 041 — offline resend idempotency and mobile sync-scope isolation.** Candidate value is concentrated in `backend/test/item119_offline_resend_idempotency.test.js`, `mobile/src/sync-scope.js`, and `mobile/scripts/sync-scope-isolation.test.mjs`. The branch also extends self-hosted acceptance. The full source/test behavior, main-side equivalent implementation, package scripts, and exact-head CI must be compared before classifying any part `UNIQUE_COMPLETE`.
2. **Branches 042/043 — self-hosted backup/restore and fault-injection acceptance.** Branch 042 adds 217 lines to `tests/self-hosted-local-acceptance.sh` and touches archive/concurrent dump tests; branch 043 adds 108 lines to the same self-hosted test. These are candidate test-quality improvements, not proof of successful execution. Compare their scripts against each other and main line-by-line; verify cleanup, fault injection, assertions, deterministic behavior and workflow binding.
3. **Branch 053 — evidence-scope contract test.** `backend/test/closure-ledger-evidence-scope.test.js` is a standalone 42-line test candidate. Assess its assertions and whether it already exists on main. Its presence does not authorize the paired ledger changes.
4. **Branch 059 — DR workflow wiring.** Workflow-only changes may improve automation, but inspect event filters, secret conditions, artifact retention and skipped-vs-passed jobs. Do not interpret workflow presence as a successful DR run.
5. **Branch 060 — Team 1 post-merge evidence note.** The document claims PR #955 and tested main SHA `045fafc1...`, while the currently read main ref is `7124c799...`. Preserve the note for provenance analysis, but resolve chronology and commit ancestry before using it as current-main evidence.

### 11.2 Protected-file conflict boundary

Branches 044–051 and 055–057 include edits to `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` and/or its Markdown projection. These changes are outside this harvest authorization. Do not transplant, reconcile, or use their ledger deltas to change item states. A separate evidence document or test in the same branch can still be inspected independently, but the branch as a whole remains conflict-marked until scope is separated.

### 11.3 Current batch accounting

- Individual initial reports created: 20/20.
- Confirmed unique complete features: 0.
- High-priority unique implementation/test candidates requiring deeper review: branch 041; branch 053 test candidate.
- Acceptance/workflow candidates requiring deeper review: branches 042, 043, 059.
- Evidence-document candidates requiring provenance review: branches 046, 048, 050, 052, 054, 055, 058, 060.
- Branches with protected ledger conflicts: 044, 045, 046, 047, 048, 049, 050, 051, 053, 055, 056, 057.
- Branches with no independent product-code change in the compare listing: 044–052 except evidence/test docs noted; 054–058 except evidence docs; 060. This is not sufficient to declare deletion.
- Deletion approved: 0. Deletion executed: 0.
- Batch status: `BATCH_3_IN_PROGRESS`.

### 11.4 Required work before final batch disposition

- Attach complete commit inventories including merge commits for all 20 refs; compare endpoint totals and ahead/behind are not substitutes for a full enumerated history.
- Confirm every live branch ref still matches its recorded SHA immediately before final decision.
- Inspect all changed files, complete diffs and main-side blobs; specifically compare 041–043 and 053/059.
- Inspect all 20 PR states/reviews/checks/workflow runs and any artifacts or branch-filter references.
- Review standalone evidence notes for provenance, exact commit/run/artifact binding, supersession and overlap with main.
- Resolve branch 060's claimed main SHA chronology.
- Re-read main SHA at the end and rerun comparisons if it changes.
- Do not delete branches until independent dependency sweep and explicit deletion authorization.


### 11.5 Exact blob findings — targeted recheck

A second pass fetched the actual file contents/blob SHAs from both branch and main, correcting the earlier assumption that every listed changed path was unique:

- Branch 041's offline resend test, mobile sync-scope isolation test, mobile sync-scope implementation, and self-hosted acceptance workflow are **exact blob matches** on main. They are already present; they are not branch-unique harvest value. Only the self-hosted acceptance shell script differs (branch blob `21c909d4...` vs main `f964d909...`) and remains a candidate for diff review.
- Branch 042's `tests/backup-archive-acceptance.sh` and `tests/team1-concurrent-pg-dump-acceptance.sh` are exact blob matches on main. Only its self-hosted acceptance shell script is different (branch blob `ec6d3c05...` vs main `f964d909...`).
- Branch 043's only changed path is a different variant of that same self-hosted acceptance shell script (branch blob `2d7d9e4b...` vs main `f964d909...`). Branch 042 and 043 are competing variants and must be diffed against each other, not treated as two independent features.
- Branch 053's `backend/test/closure-ledger-evidence-scope.test.js` is genuinely branch-only in this snapshot (blob `64f359ce...`; absent from main). It is an audit-contract test that reads the protected ledger and pins specific historical evidence references; it is not a product feature and may become stale as the ledger changes.

Consequently, the headline implementation candidates from 041 and the archive/concurrent-dump scripts from 042 should be marked `PARTIAL_ON_MAIN` or `DUPLICATE` at file level, not `UNIQUE_COMPLETE`. The remaining shell-script variants and branch 053's audit test require separate quality/provenance review. No deletion decision follows from this finding alone.


### 11.6 Correction — branch 060 evidence ancestry

The Team 1 evidence note's referenced main SHA `045fafc1fa64ea6b6414758b686ff50597f588f4` is an ancestor of the currently observed main `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (main is 98 commits ahead, 0 behind; merge-base is exactly 045fafc1). This resolves the chronology concern: the note is a valid historical post-merge record for PR #955, but not standalone proof of current-main behavior at the later 7124c799 head.


## 11.7 Batch 003 — second-pass disposition correction (2026-12-14)

**Rechecked reference point:** live main remains 7124c7992e77a95e8ee3d20df51f1be61e7bd766. All 20 branch refs were re-read from GitHub and their live heads still match the SHA recorded in the original batch roster. The 20 comparisons use main as the current comparison side; ahead/behind is relative to each branch's merge base and is not a count of unique features.

| Branch | Ahead / behind | Verified PR lifecycle | Current harvest decision |
|---|---:|---|---|
| 041 | 8 / 111 | #929 merged | Already merged; core code/test/workflow blobs match main; old shell acceptance script is shorter. No unique product delta. |
| 042 | 6 / 45 | #985 closed unmerged; superseded by #987; #987 later closed unmerged after failures | Competing/older self-hosted test variant. Current main has stronger post-restore business transaction and resource/connection checks. No transplant. |
| 043 | 6 / 46 | #984 closed unmerged; superseded by #985 | Competing shorter variant; omits authenticated post-restore transaction. No transplant. |
| 044 | 3 / 100 | #953 merged | Protected ledger JSON/Markdown only. No product feature. |
| 045 | 2 / 110 | #936 merged | Protected ledger plus historical license/SBOM metadata; current main has the authoritative inventory. No product feature. |
| 046 | 5 / 26 | #996 closed unmerged; item 80/89/91 acceptance was later completed by #995 | Ledger mutation not reusable. Detailed note adds chronology, but current main has a shorter authoritative PASS record. Historical-only / optional retention. |
| 047 | 1 / 123 | No associated PR returned | Protected ledger JSON only. No independent code, test, workflow or evidence artifact. Strong deletion candidate after dependency sweep. |
| 048 | 3 / 129 | #911 merged | Historical partial-status report is superseded by newer current-main version; branch copy has stale 154/25 counts and item 195 PARTIAL. No transplant. |
| 049 | 1 / 126 | #917 and follow-up #918 merged | Protected ledger/status-only history; no scanner implementation or test. |
| 050 | 3 / 102 | #948 merged | Evidence note blob is exactly present on current main; protected ledger changes excluded. No unique value. |
| 051 | 1 / 128 | #913 merged | Protected ledger evidence rebind only. No product feature. |
| 052 | 1 / 76 | #965 merged | Revalidation document blob is exactly present on current main. No unique value. |
| 053 | 3 / 176 | No associated PR returned | Branch-only 42-line audit test, but it pins historical SHA/run/status counts and seven exact PARTIAL IDs. Snapshot-coupled and stale by design. Do not transplant unchanged; reuse only the parity/invariant concept after redesign. |
| 054 | 3 / 109 | No associated PR returned | Date-bound reassignment/revalidation document only. It correctly says 87–96 contain 7 CLOSED, 3 PARTIAL, 0 BLOCKED; not a current assignment or product feature. |
| 055 | 6 / 182 | #835 merged | Historical read-only item-10 evidence note tied to main 5a74138; carefully distinguishes acceptance DB from production. Not current-state evidence or product code. Optional audit retention only. |
| 056 | 4 / 102 | #950 closed unmerged | Protected ledger JSON/Markdown only. No standalone product/test/workflow delta. Strong deletion candidate after dependency sweep. |
| 057 | 3 / 109 | No associated PR returned | Branch license inventory blob is byte-identical to current main (7af75e9b...); remaining change is protected ledger. No unique value. |
| 058 | 1 / 125 | #918 merged | Historical status document only; superseded by current-main content. No product code/test delta. |
| 059 | 4 / 75 | #967 closed unmerged; superseded by merged #968 | DR workflow and CI workflow are older/weaker than current main; branch removes useful trigger coverage and the license filename matcher regression test. No transplant. |
| 060 | 2 / 98 | #956 merged | Historical Team 1 evidence note tied to ancestor 045fafc1; valid as a historical record, not current-head proof. Ledger rebind only. |

### 11.8 Additional technical determinations

- **Self-hosted acceptance (041–043):** the branch scripts were compared against the complete current-main script. 041 adds no lines over main and omits sections present on main. 042/043 are shorter competing variants. 042 contains some network-probe/resource changes but loses stronger current-main acceptance coverage; 043 additionally omits the post-restore authenticated customer/work-order transaction. Current main's script includes the authenticated post-restore transaction and PostgreSQL connection exhaustion/recovery coverage. These variants are not net improvements.
- **Workflow (059):** the DR workflow on main has broader trigger coverage. The branch's CI workflow narrows a relevant job to PRs and drops main push/dispatch paths; it also lacks the current-main license filename matcher regression test. Branch workflow is a regression, not a feature.
- **Audit test (053):** its branch ledger snapshot has 99 CLOSED / 7 PARTIAL / 64 OPEN / 72 BLOCKED, with the three named evidence items 111/116/124 CLOSED and bound to historical main 64f0d58e... / run 48648452757. Those assertions are internally aligned to that snapshot, but hard-coded counts, IDs and run/SHA make it unsuitable as a long-lived current-main test.
- **Evidence documents:** 046, 048, 050, 052, 054, 055, 058 and 060 were inspected beyond filenames. Current-main blob matches exist for 050 and 052; 046 and 048 have newer current-main versions; 054/055/060 are historical-only documents not present at the same path on current main.
- **PR lifecycle is not equivalent to feature acceptance:** merged PRs that only rebind or change the protected ledger are classified as historical record, not product value. Closed-unmerged PRs #984/#985/#996/#967/#950 are not treated as merged work. #995 independently supplies the later PASS for items 80/89/91; #968 supersedes the old #967 workflow attempt.

### 11.9 Updated harvest decision

- Confirmed unique, complete product features from this batch: **0**.
- Main-already-has / superseded: **041, 042, 043, 045, 048, 050, 052, 057, 059** (the last four include historical documents or protected-ledger deltas, not product features).
- Historical-only evidence/assignment records: **046, 054, 055, 060**; preserve only if audit provenance is required.
- Protected-ledger-only / no independent product value: **044, 047, 049, 051, 056, 058**.
- Branch-only audit test candidate, not safe to transplant as-is: **053**.
- Deletion candidates after dependency and external-artifact sweep: **047, 056**, with **044, 049, 051, 057, 058** potentially also removable once the merged-history and retention needs are checked. This is a recommendation only.
- Branch deletion approved/executed: **0 / 0**.
- Main writes, ledger edits, feature transplants: **0**.
- Batch status remains **BATCH_3_IN_PROGRESS** because full unique commit inventory, checks/artifact review, and final dependency sweep are not complete.


### 11.10 Unique commit inventory (all branch-ahead commits, including merges)

The compare endpoint reported the following exact ahead counts. The commit API page-one history was read from each live branch head and the first N entries were captured, where N equals the compare endpoint's ahead_by / total_commits. Merge commits are retained in the inventory rather than silently discarded.

- **041 (8):** 99e6a51ff992 — merge origin/main; a23b1f561cfc — independent audit items 87–96 (#934); 10da0f8f976e — merge origin/main; eb177681a83c — self-hosted items 87–96 (#933); d5414127f5a1 — ledger metadata rebind (#932); 4aa1a72c9d31 — merge origin/main; 1543ee388297 — ledger projection parity test (#930); e68a5f3ad55b — cleanup residue test.
- **042 (6):** 5dc70dd68988 — concurrent dump/WAL PITR revalidation; f9647f4c49a8 — archive acceptance revalidation; b2857e7f9d44 — post-restore business transaction; 38ff49b29f59 — explicit DB probe IP; e7c597638293 — isolated app network loss/recovery; 0e60b22728c5 — exact-main fault/resource acceptance.
- **043 (6):** 8ab530439e22 — captured DB endpoint probe; f9ac21f1b69c — stopped DB service-IP probe; 02a0c96b46f8 — bounded DB outage detection; efe909a45ef3 — deterministic ENOSPC probe; d3a26e557af3 — explicit ENOSPC signature; 4e254fac7772 — isolated disk/DNS/DB/resource acceptance.
- **044 (3):** a27357b57f95 — Markdown ledger projection; b7f108c79f10 — canonical ledger metadata sync; 9d46bae3068a — bind items 53/54 to PostgreSQL 18 acceptance.
- **045 (2):** 58778e927341 — license inventory/bundle rebind; cadb8105d49a — deterministic SBOM regeneration.
- **046 (5):** 19325b24be28 — bind license inventory to committed SBOM; 4ddd81901503 — deterministic SBOM/license regeneration; 64507a696bf4 — rebind license inventory; 4373d2ac504c — regenerate CycloneDX inventory; dd2e1a9471f8 — item 80/89/91 closure note.
- **047 (1):** b4244d3c61b7 — ledger-only close 109/111.
- **048 (3):** 3b5160c2072a — license inventory/bundle rebind; 44636e68f68b — deterministic SBOM regeneration; ca5a3d2becf4 — status/evidence report for 191/167/193/196.
- **049 (1):** 71e3776c8c40 — item 195 ledger closure.
- **050 (3):** 4b7bbe7439ff — Markdown projection sync; 1b3b73ce8578 — ledger rebind and eight item closures; cd0f5f28e5a7 — current-main recovery/RLS evidence note.
- **051 (1):** 0699e5eb5e01 — rebind 191/167 evidence to run on 1646d39.
- **052 (1):** a49419e5647e — remaining PARTIAL revalidation report.
- **053 (3):** cc032e6d54ea — evidence-backed ledger status projection test; a938ddffca3b — Markdown projection sync; fb4839c6227c — close 111/116/124 evidence.
- **054 (3):** 7e020afbc876 — merge main; aee2f605cb6c — reframe 87–96 as evidence revalidation; 8e64ebef8848 — ledger closure / engineering completion report (#936).
- **055 (6):** 8e699e91817c — sync live read-only review; 5e3e4a7c6848 — sync live evidence notes; fd04b85da431 — attach live read-only evidence; e53822146659 — record live evidence review; 56c47c6f3791 — main pointer rebind; 0815021ae863 — ledger pointer rebind.
- **056 (4):** 69cfc744be14 — item 81 documentation sync; 1b17ca646e51 — close item 81 evidence; 9d3b1a3b4c18 — Markdown projection sync; 7aeb0b9ebb6a — four in-repo partial closures.
- **057 (3):** 54efff6d8a29 — ledger Markdown sync and SBOM/license regeneration; da64fd801eef — SBOM/license regeneration; 231781d7b5f2 — atomic registry/ledger update.
- **058 (1):** 6c01fad70fc4 — item 195 status and item 148 blocker note.
- **059 (4):** 00eb99782cb6 — correct self-hosted acceptance branch condition; 4d7db3f39c6e — enable full-stack restore acceptance for closure PR; d75403061ad7 — run full self-hosted restore acceptance; a35d18e86b95 — DR acceptance on main.
- **060 (2):** 2990c9b0e945 — Team 1 evidence rebind; d11d326fb6ec — post-merge PostgreSQL 18 evidence note.

**Inventory scope note:** this is the branch-ahead commit set relative to the current-main comparison (66 commits total), not the entire ancestry of each branch. Full reachable history contains shared ancestor commits and is not duplicated here. The complete aggregate changed-path inventory is captured by the 20 compare results and individual reports. All 20 branch refs still match their recorded head SHAs. A fresh main read still returns 7124c7992e77a95e8ee3d20df51f1be61e7bd766.



### 11.11 Cross-audit provenance check and live-head correction

- Current main contains docs/architecture/BRANCH_HEAD_COMMIT_PROVENANCE.md, a broader 259-branch inventory. Its embedded snapshot says main 2947c2fcefd222c966e23ebada4ba2846a713f0f; this is a historical snapshot, not the live ref observed in this audit.
- GitHub compare confirms current main 7124c7992e77a95e8ee3d20df51f1be61e7bd766 is exactly 8 commits ahead of 2947c2f..., 0 behind, with merge-base equal to 2947c2f.... Therefore the embedded inventory is an ancestor snapshot, not a conflicting live branch pointer.
- The provenance inventory lists all 20 Batch 003 branch heads with AUDIT_PENDING. Its rules explicitly require exact-main comparison and feature-by-feature disposition; this batch's detailed reports now supply a separate, more specific review for these 20 heads. Do not edit the main-side provenance file under this harvest authorization.
- GitHub code search for the 7 ledger-only / deletion-candidate branch names returned the provenance inventory as a matching reference; no workflow-file hit was returned in those searches. This is not a complete dependency proof because the provenance document itself deliberately retains the branch names.
- Documentation branch final live head: 6d64fd433d83c238ff5eb474e659bff9bcaf1503. Live main at final verification: 7124c7992e77a95e8ee3d20df51f1be61e7bd766.
- No main writes, ledger edits, feature transplants, branch deletions, or PR merges were performed during this harvest.



### 11.12 Report-state normalization

All 20 individual Batch 003 reports now carry the review state SECOND_PASS_REVIEWED; FULL_DEPENDENCY_AND_ARTIFACT_SWEEP_PENDING. This replaces the earlier INITIAL_TRIAGE_ONLY marker while retaining each report's original initial classification as historical context. The status is intentionally not BATCH_3_COMPLETE: open workflow/artifact/dependency references and a final independent review sweep remain unresolved.

The 041 license/SBOM metadata correction is also recorded: branch-generated inventory points to earlier SBOM blob cd467400... and source commit cbc8ed688bfe..., while current main points to later SBOM blob 5dcc2fb... and source commit 8e64ebef.... Both inventories enumerate 534 components; the current-main provenance is later and authoritative.



### 11.13 PR-head workflow, failure and artifact audit

Workflow runs were fetched by exact branch-head SHA with event=pull_request. Counts below describe the observed first-page run set, not all historical reruns or current-main checks.

| Branch | PR-event runs | Result | Material failure / artifact finding |
|---|---:|---|---|
| 041 | 11 | 11 SUCCESS | DR artifact 16607781822; S3/S5 acceptance artifacts 16607549059, 16607029476, 16607019382, 16606929543, 16606824887. Self-hosted Docker run had no artifact. |
| 042 | 9 | 7 SUCCESS / 2 FAILURE | Runs 49032131538 and 49032131294 fail local runtime with BOOTSTRAP_DATABASE_ROLE_NOT_ALLOWED. |
| 043 | 7 | 7 SUCCESS | Self-hosted Docker acceptance passed; no artifact returned. Does not overcome current-main semantic superiority. |
| 044 | 5 | 5 SUCCESS | Generic checks only; ledger-only delta. |
| 045 | 5 | 5 SUCCESS | Generic checks only; generated SBOM files match main. |
| 046 | 5 | 3 SUCCESS / 2 FAILURE | OpsCore CI run 49093397400 failed closure-forty-item-coverage due stale expected outstanding IDs; Vercel run 49093397462 failed. |
| 047 | 5 | 5 SUCCESS | Generic checks only; ledger-only delta. |
| 048 | 5 | 5 SUCCESS | Generic checks only; branch evidence report superseded. |
| 049 | 5 | 5 SUCCESS | Generic checks only; ledger-only delta. |
| 050 | 5 | 5 SUCCESS | Evidence note is byte-identical to main. |
| 051 | 5 | 5 SUCCESS | Ledger-only evidence rebind. |
| 052 | 4 | 4 SUCCESS | Report blob already on main. |
| 053 | 7 | 5 SUCCESS / 2 FAILURE | OpsCore CI run 48650638098 fails its own audit test on an exact phrase assertion; Vercel run 48650638245 fails. The audit test reports 2/3 subtests passing. |
| 054 | 4 | 4 SUCCESS | Assignment document only. |
| 055 | 5 | 5 SUCCESS | Historical read-only evidence note only. |
| 056 | 5 | 5 SUCCESS | Ledger-only; PR #950 closed unmerged. |
| 057 | 0 | NO RUNS RETURNED | No inference of success. |
| 058 | 4 | 4 SUCCESS | Historical status note superseded. |
| 059 | 5 | 5 SUCCESS | DR artifact 16625690904; PR #967 was superseded by merged #968. |
| 060 | 4 | 4 SUCCESS | Historical Team 1 evidence note only. |

**Failure detail — 042:** run 49032131538's local-runtime-acceptance job 150818371117 and run 49032131294 both terminate at BOOTSTRAP_FAILED: BOOTSTRAP_DATABASE_ROLE_NOT_ALLOWED; disposable cleanup reports CLEANUP_PASS. This is a test/runtime failure, not a missing artifact.

**Failure detail — 046:** run 49093397400 job 151014781000 fails the coverage matrix contains exactly the 40 currently outstanding ledger items assertion. The log shows actual outstanding IDs include 80, 89 and 91, while the test's expected list omits them. The later current-main acceptance run 49091984445 (PR #995) has job 151010357997 SUCCESS and logs explicit PASS markers for item 80 post-restore authenticated customer/work-order transaction, item 89 ENOSPC/DNS/network/DB-down recovery with data intact, and item 91 cgroup bounds plus PostgreSQL connection exhaustion/recovery. The #995 run returned no uploaded artifact; its job log is the available evidence.

**Failure detail — 053:** run 48650638098 job 149524775297 fails in closure-ledger-evidence-scope.test.js; item 116's current evidence text no longer contains the exact phrase CI acceptance scope although it clearly says repeatable CI server acceptance and explicitly disclaims production certification. This is a brittle exact-text assertion, not evidence that the underlying item-116 behavior failed.

**Review evidence:** the GitHub PR review endpoint returned zero submitted review objects for merged PRs #929, #936, #953, #911, #917, #918, #948, #913, #965, #835, #956, #968 and #995. The inspected closed-unmerged PRs #984, #985, #996, #950 and #967 also had no submitted review objects. Green checks therefore must not be represented as independent human review.

**Artifact retention:** artifact 16607549059 and related 041 S3/S5 artifacts expire 2026-12-26; DR artifacts 16607781822 and 16625690904 expire 2027-01-11. Preserve/download any artifact needed for long-term closure evidence before expiration. No artifact deletion or branch deletion was performed.



### 11.14 Main-branch dependency search for all 20 Batch 003 refs

GitHub code search was run against the repository's default branch for each of the 20 exact branch names. Every query returned only docs/architecture/BRANCH_HEAD_COMMIT_PROVENANCE.md as a text hit; no workflow file or additional tracked source reference was returned. This is a useful negative result for repository-text references, but it is not proof against external systems, GitHub Actions artifacts, PR links, local clones, deployment records, or unindexed/binary references. The provenance document itself is a deliberate branch-name dependency and must remain intact until a separate authorized update.

**Deletion gate remains open:** no branch is authorized for deletion yet. Candidates 047 and 056 are strongest based on no product code/tests/workflows/evidence artifacts, but both remain referenced by the main provenance inventory. The remaining ledger/history-only candidates also require audit-retention decisions. Do not delete or rename any ref under this task.

**Final observed heads at this update:** main 7124c7992e77a95e8ee3d20df51f1be61e7bd766; documentation branch 6d64fd433d83c238ff5eb474e659bff9bcaf1503.



### 11.15 Continuation verification — remote report presence and baseline recheck (2026-12-14 17:01Z)

This addendum records a read-only verification performed while continuing Batch 003; it does not close the remaining audit gates.

- Live `main` was re-read through the GitHub compare endpoint as `7124c7992e77a95e8ee3d20df51f1be61e7bd766`, matching the batch baseline. The comparison of `main` to `docs/branch-harvest-main-baseline-20261214` reports `main` as the base commit and the baseline SHA as the merge base; no newer main head was observed in this check.
- The documentation branch was compared against `main`: 142 commits ahead, 0 behind, with merge base `7124c7992e77a95e8ee3d20df51f1be61e7bd766`. This is branch divergence metadata, not a count of Batch 003 reports or unique product changes.
- The remote compare file inventory explicitly returned all 20 independent report paths under `docs/branch-harvest/batch-003/`, numbered 041 through 060. The exact report paths are `BRANCH-041-closure-items-82-86-118-119-evidence.md` through `BRANCH-060-closure-team1-evidence-rebind-20261212.md`, with the corresponding branch slugs in each filename.
- Individual remote content was re-read successfully for reports 041, 053 and 060. Report 041 confirms the candidate implementation/test/workflow blobs are already on main and the branch shell script is older/shorter. Report 053 confirms the audit test is snapshot-coupled and must not be transplanted unchanged. Report 060 confirms its evidence note is historical and tied to ancestor SHA `045fafc1...`, not current-head acceptance proof.
- The existing register and all 20 reports retain the state `SECOND_PASS_REVIEWED; FULL_DEPENDENCY_AND_ARTIFACT_SWEEP_PENDING`. That state is preserved: remote report presence does not satisfy the outstanding dependency/artifact/independent-review gate.
- No branch head was deleted or moved; no PR was merged; no product file, `main`, or `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` was modified by this verification. Only this documentation-branch register addendum is being recorded.

**Current disposition:** `BATCH_3_IN_PROGRESS`. Report presence is verified at 20/20; final dependency/artifact sweep and independent final review remain open. No deletion is authorized.


### 11.16 Batch 003 consolidated disposition and count correction — 2026-12-14

Purpose: consolidated comparison register for Batch 003 branches 041–060 against preserved main baseline 7124c7992e77a95e8ee3d20df51f1be61e7bd766. Inventory and decision-preparation only; no merge, cherry-pick, ledger edit, branch deletion, or main change is authorized.

Correction to §11.15: the documentation branch comparison was 142 commits ahead before the §11.15 register update was committed; after that update the observed comparison was 143 ahead / 0 behind. The earlier figure was a pre-update snapshot, not the final count. The baseline/merge-base remained 7124c7992e77a95e8ee3d20df51f1be61e7bd766 in the recorded check. Always re-read live refs before future decisions.

#### Consolidated branch-by-branch disposition

| Branch | Observed head | Merge base | Branch ahead / behind main | Material delta / evidence finding | Consolidated disposition |
|---|---|---|---:|---|---|
| 041 | 99e6a51ff9929742ed45828c7bba534ebcbe4bae | a23b1f561cfca990308b358ec8003c45dab2c131 | 8 / 111 | Main already contains mobile sync implementation/test and self-hosted workflow; branch shell acceptance script is older and shorter; license/SBOM files are historical provenance. | MAIN_STRONGER / ALREADY_MERGED |
| 042 | 5dc70dd689885cc248c72579254505cb8505a6ef | bde3caae2a25900bf86ce2bedf858932e605d5e5 | 6 / 45 | Branch-only self-hosted acceptance script is older/narrower than main; two other script changes match main. Two exact-head CI runs failed bootstrap because DB role is not allowed. | MAIN_STRONGER / SUPERSEDED |
| 043 | 8ab530439e2278b506ff58d3279a66443edd8285 | 7c9e9b6d78dac86b156a3a98e83ffea93cfa3f97 | 6 / 46 | Fault-injection self-hosted script adds ENOSPC/DNS/DB-down/cgroup probes but lacks connection-exhaustion test and is missing main's authenticated post-restore transaction path. | MAIN_STRONGER / SUPERSEDED |
| 044 | a27357b57f950022ab8ec21d90ca1b44eb814db2 | fe9ed2b818c79c6fbb2e4d730ac0fc0f066e18c9 | 3 / 100 | Only protected closure ledger JSON/Markdown changed; PR #953 merged; no implementation/test/workflow delta. | MERGED_HISTORY / NO_PRODUCT_VALUE |
| 045 | 58778e9273417ae69511b55d3b6bb0a370a2eb46 | 7ab7b04324dd73580e378510f4885766941052ab | 2 / 110 | Ledger plus license/SBOM inventory files; report records generated inventory artifacts already on main; PR #936 merged; no product implementation/test delta. | MERGED_HISTORY / NO_PRODUCT_VALUE |
| 046 | 19325b24be28ea94974f9fb863c7463b28036ec9 | 1da46431a95f7fc4426add59d50147ddb08a336a | 5 / 26 | Protected ledger plus dated evidence note and license inventory; evidence note differs from main but main is canonical; two exact-head acceptance runs failed release-regression gates; PR #996 closed unmerged. | HOLD_FOR_EVIDENCE / SUPERSEDED_LEDGER_ATTEMPT |
| 047 | b4244d3c61b7939e9ac6f103c06619b2d829ff73 | a9824016ca0dba913f85521b5ee2e0565b9c5154 | 1 / 123 | Only protected ledger JSON; no independent implementation, tests, workflow, or evidence artifact; PR lookup returned none; 5/5 PR-event runs success (generic checks only). | NO_PRODUCT_VALUE / DELETION_CANDIDATE_AFTER_DEPENDENCY_SWEEP |
| 048 | 3b5160c2072a4bd247e5e5b9603072a8156cd502 | fdb8ff95adac5268d5c5dedc1091943f1edffd6e | 3 / 129 | Ledger plus dated evidence-status note and license/SBOM metadata; current main note is newer with later counts/evidence; PR #911 merged; 5/5 runs success. | MERGED_HISTORY / NO_BRANCH_ONLY_PRODUCT_VALUE |
| 049 | 71e3776c8c40d4fa89745cb27fc75751339720ca | ebfaa508ae6bcdccc3ae1bb7a6405518b4b30bda | 1 / 126 | Only protected ledger JSON; no scanner code/test/workflow delta; PR #917 and status PR #918 merged; 5/5 runs success. | MERGED_HISTORY / NO_BRANCH_ONLY_PRODUCT_VALUE |
| 050 | 4b7bbe7439ff30fd34715bc0a2214c113ccfb460 | 64896034787b65228904e93fcb862bae56788700 | 3 / 102 | Historical evidence note plus protected ledger JSON/Markdown; note is byte-identical to main; PR #948 merged; 5/5 runs success. | MERGED_HISTORY / NO_BRANCH_ONLY_PRODUCT_VALUE |
| 051 | 0699e5eb5e01f9aeb9f0fd263f9115b826543e6d | 1646d39dd534d41034a9c44f195b35f6817da2db | 1 / 128 | Only protected ledger JSON rebind; PR #913 merged; no product delta; 5/5 runs success. | MERGED_HISTORY / NO_BRANCH_ONLY_PRODUCT_VALUE |
| 052 | a49419e5647e055ec0c39cbc8079b9df49fe2a5e | 191990f0205fe341dd145a60d64fbb98c0fa65d4 | 1 / 76 | Standalone historical current-main revalidation note only; note byte-identical to main; PR #965 merged; 4/4 runs success. | MERGED_HISTORY / NO_BRANCH_ONLY_PRODUCT_VALUE |
| 053 | cc032e6d54ea01ead90767e3c2c4f36ad1181e91 | 64f0d58e0935968a362d03f6ad3438969048343e | 3 / 176 | Unique 42-line audit-scope test is snapshot-coupled to historical SHA/run/counts and fails a brittle exact-text assertion on later main; paired ledger changes protected. Two CI failures recorded. | DO_NOT_TRANSPLANT_AS_IS / AUDIT-INVARIANT IDEA ONLY |
| 054 | 7e020afbc876d3a87ac160b776a0c796eba77a47 | 8e64ebef8848aedcb958f9404bd4b5c172676e8b | 3 / 109 | One date-bound team reassignment/revalidation document; no source/tests/workflows; 4/4 runs success; document is not acceptance evidence. | HOLD_FOR_EVIDENCE / LOW_PRODUCT_VALUE |
| 055 | 8e699e91817c5bb146be67baa8164c590071a67c | 5a74138c7637252bf7611a05dda978a5954d3a8b | 6 / 182 | Historical item-10 read-only note plus protected ledger; note tied to old Neon/Vercel observations and is not current state; PR #835 merged; 5/5 runs success. | MERGED_HISTORY / HISTORICAL_AUDIT_ONLY |
| 056 | 69cfc744be144f6dcf1b265d31501ac3eb7a56f2 | 64896034787b65228904e93fcb862bae56788700 | 4 / 102 | Only protected ledger JSON/Markdown; no independent code/test/workflow/evidence asset; PR #950 closed unmerged; 5/5 runs success. | NO_PRODUCT_VALUE / DELETION_CANDIDATE_AFTER_DEPENDENCY_SWEEP |
| 057 | 54efff6d8a295ecc9630bdfb37b6126c666d14a3 | 8e64ebef8848aedcb958f9404bd4b5c172676e8b | 3 / 109 | Protected ledger plus third-party license inventory; inventory blob is byte-identical to main; no source/test delta; no PR-event runs returned. | NO_PRODUCT_VALUE / DELETION_CANDIDATE_AFTER_DEPENDENCY_SWEEP |
| 058 | 6c01fad70fc4b0e924b5067f2ee1fd5040bed9c1 | 66fe4ddf7c667af623dab4e0aa28bb1b655fe898 | 1 / 125 | Older evidence-status note only; PR #918 merged; current main has newer version; 4/4 runs success. | MERGED_HISTORY / NO_BRANCH_ONLY_PRODUCT_VALUE |
| 059 | 00eb99782cb6a2218ce0997aeeec79f34823f4c8 | 6665846a61c7ba6e0bd2395a4a1e71e2488597d1 | 4 / 75 | DR and CI workflow-only delta is weaker than current main; PR #967 superseded by #968, which merged; 5/5 runs success. | MAIN_STRONGER / SUPERSEDED |
| 060 | 2990c9b0e9454982e3916fb258215dfbdffa85f6 | 045fafc1fa64ea6b6414758b686ff50597f588f4 | 2 / 98 | Historical Team 1 evidence note tied to ancestor SHA 045fafc1 and PR #955; PR #956 merged ledger rebind; 4/4 runs success. Useful for audit traceability, not current-head acceptance. | MERGED_HISTORY / HISTORICAL_EVIDENCE_ONLY |

#### Portfolio-level result

- All 20 branch heads were reported matching the originally recorded SHAs at the live-ref verification checkpoint; the comparisons above use batch baseline main SHA 7124c799. Re-read main immediately before any future integration/deletion decision.
- 20/20 individual report paths exist on the documentation branch. This is report-presence verification, not proof that every external dependency/artifact has been exhausted.
- Clear product-feature harvest candidates from this batch: NONE IDENTIFIED. Branches 041–043 are weaker/superseded acceptance-script variants; 053 contains a brittle historical audit test, not a safe transplant; 059 is weaker automation. No branch shows a unique completed product feature that should be copied to main as-is.
- Audit/evidence material worth preserving selectively: 053's invariant-testing idea (redesign required); 054's dated reassignment rationale if still needed; 055's historical item-10 environment snapshot; 060's Team 1 post-merge evidence note; 046's dated note only if provenance is still needed. These are audit records, not product implementation.
- Strongest deletion candidates for a later, separately authorized cleanup: 047, 056, and 057; then other superseded/merged-history refs after confirming PR closure, branch dependencies, workflow filters, external deployments, artifacts, and provenance inventory updates. No branch is deleted by this register.
- PR review endpoint returned zero submitted review objects for the 19 PRs inspected in the prior sweep; green CI must not be described as independent human review.
- Exact-head CI is mixed: 041 11/11 success; 042 7/9 success and 2 bootstrap failures; 043 7/7 success; 044–051 mostly 5/5 success where reported; 052 4/4 success; 053 5/7 success with 2 failures; 054 4/4 success; 055–056 reported 5/5 where applicable; 057 no PR-event run data; 058 4/4 success; 059 5/5 success; 060 4/4 success. These historical PR-event snapshots are not production/buyer acceptance.
- Artifact retention: some 041 S3/S5 artifacts expire 2026-12-26; DR artifacts expire 2027-01-11. Download/retain any required audit artifacts before expiry; artifact presence is not proof of successful business acceptance.
- Main provenance inventory contains the branch-name references. Repository text search found no additional indexed references beyond that inventory, but external dependencies, local clones, binary/unindexed refs and remote systems cannot be ruled out from repository search alone.

#### Decision gates before declaring Batch 003 fully complete

1. Independently re-read live main and all 20 refs immediately before final sign-off; rerun comparisons for any moved head.
2. Finish external dependency review (deployments, scheduled workflows, branch filters, downstream repos, local clones, external systems) for every proposed deletion candidate.
3. Preserve/download expiring artifacts needed for long-term evidence; verify checksums and bind each artifact to its exact run/head.
4. Have a second reviewer validate the consolidated classifications and proposed retention/deletion shortlist.
5. Update the main provenance inventory only in a separate authorized cleanup phase; no edits to it in this harvest authorization.

Batch state: BATCH_3_IN_PROGRESS — CONSOLIDATED INVENTORY RECORDED; EXTERNAL DEPENDENCY / ARTIFACT RETENTION / INDEPENDENT REVIEW GATES OPEN. This is intentionally not BATCH_3_COMPLETE. The inventory supports preparing the next closeout plan, but branch deletion or product integration remains a separately approved execution phase.


### 11.17 Documentation branch head after consolidated matrix — 2026-12-14

After committing §11.16, a fresh compare of main against docs/branch-harvest-main-baseline-20261214 returned merge-base 7124c7992e77a95e8ee3d20df51f1be61e7bd766, 149 commits ahead, 0 behind, and 20 paths under docs/branch-harvest/batch-003/. This supersedes the earlier documentation-branch ahead counts as a live snapshot; the 143 figure in §11.16 is the pre-matrix snapshot. The main baseline remains the recorded merge-base. Register blob after this note must be re-read before subsequent updates.


### 11.18 Batch 004 — first-pass branch inventory and preliminary dispositions — 2026-12-14

**Scope:** Team 4 / Batch 004 branches 061–080 only. Team 3 Batch 003 reports were not modified. Comparison baseline re-read at start: main = `7124c7992e77a95e8ee3d20df51f1be61e7bd766`; `main...main` returned identical status. All 20 task branch refs were found and their live heads matched the supplied task SHAs at this checkpoint.

**Important interpretation:** all ahead/behind values below are from `compare(main, branch)`, so `ahead` is commits unique to the branch and `behind` is commits main has beyond the branch. The merge-base is branch-specific. File counts are the compare API's changed-path set relative to the merge-base, not a claim that every branch-side blob differs from the current main blob. Direct blob comparisons are explicitly noted where performed.

| No. | Branch | Verified head | Merge base | Ahead / behind | Changed paths | PR / workflow snapshot | Preliminary disposition |
|---|---|---|---|---:|---:|---|---|
| 061 | team1-final-evidence-rebind | 443222f1e6d2301d69c0a7462e8fec3d326f84b2 | 2daca252b12a385fde6fd689394d8949a185cba9 | 22 / 96 | 5 | #959 closed unmerged; 7/7 success | MAIN_STRONGER / historical evidence |
| 062 | team1-ledger-json-rebind | eef2e16c63d29d0c337a640d50010bbcbe5a6c86 | 857fce6cbf8363da51ab37bdf2a9a9d0ba73bde8 | 4 / 97 | 2 | #957 closed unmerged; 5/5 success | DUPLICATE / ledger-only |
| 063 | team1-main-evidence-reconciled-27796 | 91e878791ebe1aed7d53e214a70405e69ae919ed | 27796f61d9563c629b1590499be94eb2568a4b46 | 5 / 77 | 3 | #961 closed unmerged; 5/5 success | HOLD_FOR_EVIDENCE / ledger and status |
| 064 | team1-main-rebased | 7ab4be232dc3854aae81f132ed87152ee1c157eb | fa5fcf79ebd69af4a79c6d0ab948255c2934977e | 19 / 99 | 13 | #955 merged; #958 merged; 10/11 success/skipped | CORE MIGRATIONS IN MAIN / TEST SWEEP OPEN |
| 065 | team1-partial-items-main | 4cdaa42d4c7943265219693edc7219bb0ccbbbef | 3961a98e248b28e7a7f07f9722a683e37bff2d4f | 13 / 106 | 13 | #944 closed unmerged; 9 success / 1 skipped | DUPLICATE / main contains core migrations |
| 066 | team1-partial-items-rebased-20261212b | e444c088f779d419973cfce7d8f8718b95cfbb6e | 64896034787b65228904e93fcb862bae56788700 | 14 / 102 | 13 | #947 closed unmerged; 9 success / 1 skipped | DUPLICATE / superseded rebase |
| 067 | team1-partial-items-rebased | 7a9cfbb21c656243e7b60fdea8b7373a09d96ea3 | 7a468ac2674bc151e8d631b949503e2e3bb0545d | 15 / 105 | 13 | #946/#947 closed unmerged; 9 success / 1 skipped | DUPLICATE / superseded rebase |
| 068 | team1-partials-after-pr948 | 220916aa2a77e066c3adb99377751818e889675b | 12068522a746a410c4ea2c91bfba9ae149e03af3 | 5 / 101 | 5 | no matching PR or PR-event run | DUPLICATE / evidence check pending |
| 069 | team1-snapshot-id-binding | dcebb15855d67ee1cbf0248bbcb51ec1a409f7e2 | 8e64ebef8848aedcb958f9404bd4b5c172676e8b | 2 / 109 | 2 | #938 closed unmerged; 7 success / 1 failure | DUPLICATE / both blobs identical to main |
| 070 | team1-wal-pitr-assertions | ef1e2169af05d9d64bf7a647359bfb615643518f | 857fce6cbf8363da51ab37bdf2a9a9d0ba73bde8 | 1 / 97 | 1 | #958 merged; 5/5 success | MAIN_STRONGER / merged history |
| 071 | team-1-blocked-50-75 | f07d3b3656345e8dffc69e9e3c88cdac575d66dc | 27796f61d9563c629b1590499be94eb2568a4b46 | 1 / 77 | 1 | no matching PR or PR-event run | HOLD_FOR_EVIDENCE / document only |
| 072 | team-1-blocked-backup-recovery | 08cc0d1d16d4438bacd83674d599526846069c75 | a9824016ca0dba913f85521b5ee2e0565b9c5154 | 7 / 123 | 109 | #919 closed unmerged; 7/7 success | HOLD_FOR_EVIDENCE / selective main blob confirmation |
| 073 | team-1-dast-disposition | a830a6be026fd880402b7c57dae9eab9fb6faa29 | 6d062e336b42e618da21be700d1719780217f099 | 1 / 132 | 3 | #907 merged; 4/4 success | ALREADY_IN_MAIN |
| 074 | team-1-database-recovery | e970d74feff198f1af42318459b93396e7a146c4 | f2007b93bf7e4b3c6a455df7546e2782c2714646 | 5 / 133 | 19 | #906/#902 merged; 9/9 success | ALREADY_IN_MAIN |
| 075 | team-1-final | 16b7044ad4fd76e162104c5532d5d077265cb094 | 8e64ebef8848aedcb958f9404bd4b5c172676e8b | 42 / 109 | 13 | #937 closed unmerged; 9 success / 1 skipped | DUPLICATE / superseded rebase |
| 076 | team-2-blocked-hosting-84-206 | 6d4f174574efee7f7edf14e93b2193862e204a58 | 27796f61d9563c629b1590499be94eb2568a4b46 | 1 / 77 | 1 | no matching PR or PR-event run | HOLD_FOR_EVIDENCE / status document |
| 077 | team-2-final | ab3903785a4c1dddf809ce2ec7f5d04bee2e00b7 | 8e64ebef8848aedcb958f9404bd4b5c172676e8b | 10 / 109 | 7 | no matching PR or PR-event run | KEEP_EXTRACT / item 89 health fail-closed candidate |
| 078 | team-2-product-deployment | b7ee6335a381881021ae1d0cbdde51613ca90052 | 0e2367b69afe1944ccf7d51d8f8873be59236e97 | 1 / 134 | 3 | #905 merged; 4/4 success | MERGED_HISTORY / docs only |
| 079 | team-3-blocked-mobile-buyer | 669bcdbc7e5e712adde42ee4c7a2c08ec5d95718 | 8e64ebef8848aedcb958f9404bd4b5c172676e8b | 3 / 109 | 18 | #914 closed unmerged; 5/5 success | HOLD_FOR_EVIDENCE / audit package |
| 080 | team-3-final | c4a67ee1b6d3dad5ac292ef36d8e20f95019e67c | 8e64ebef8848aedcb958f9404bd4b5c172676e8b | 4 / 109 | 7 | no matching PR or PR-event run | KEEP_EXTRACT / device packet validator candidate |

#### Cross-branch findings and current-main content checks

1. **Migrations 088 and 089:** both SQL blobs on branch 064 are byte-identical to main (blob SHAs 76f3c28c05e877a23b117e61717172b5a304e6c9 and 437aef3f7346fc1cc6af482a77efe0a37f86b2af). Related 065–068 and 075 are repeated/rebased variants. PR #955 merged the core migration/test work; do not reapply.
2. **Snapshot-ID backup bundle (069):** implementation and test blobs are both byte-identical to main. PR #938 closed unmerged; no remaining extraction.
3. **WAL/PITR workflow (070):** branch workflow blob is 2,689 bytes; main version is 4,189 bytes and includes additional concurrent pg_dump path/trigger coverage. Main is stronger; PR #958 merged.
4. **Backup/recovery evidence (072):** EVIDENCE_INDEX.json and backup-workdir-sweep.test.js are byte-identical to main. The index says 27 PASS / 0 FAIL / 2 EXTERNAL-BLOCKED (items 71 and 75); item 64 is a process-kill test, not proof of host power-loss resilience. Branch backup-postgres-encrypted.js differs from main (branch blob 032134a02ac11550a3f5b162eb79248325f2927e; main blob ab6fb7aeb747a163a088f04e7ea1a58b28b3af5f); main remains canonical.
5. **Database recovery evidence (074):** team1-db-contract-evidence.js and TEAM1_PG18_DB_CONTRACT_BASELINE.json are byte-identical to main. The baseline records a disposable PostgreSQL 18 review of 87 migrations; it is not proof that current production has applied every migration. PRs #902/#906 merged.
6. **DAST (073):** DAST_BASELINE_2026-12-11.md is byte-identical to main; PR #907 merged.
7. **Team 2 health fail-closed (077):** concrete semantic difference: branch /api/health returns HTTP 503 when db.ping fails, while main returns HTTP 200 with `ok:false,status:"degraded"`. The branch includes a focused test absent from main. This is a minimal extraction candidate only; do not transplant its older full server.js. No PR/CI acceptance was returned for this head. Requires a focused runtime HTTP test and independent review.
8. **Team 3 device acceptance validator (080):** two new mobile scripts are absent from main. The validator requires eight scoped items (118,119,125–130), SHA-256 and physical-device metadata, commercial signing/certificate for items 126/127, platform-specific constraints and measured performance for item 130. Its tests cover valid packet, BLOCKED-only packet, debug/test certificate rejection, signing evidence and missing/invalid performance. No exact-head CI was returned. Candidate for extraction after test-suite and independent semantic review; it does not prove any real device passed.
9. **Team 3 buyer evidence package (079):** 18 docs-only files include Android preflight logs, mobile/source test logs, native acceptance audit JSON, generated interactive-element matrices, raw evidence ZIP and checksum. PR #914 closed unmerged. Validate checksums and provenance/build/device linkage before retention or use.
10. **Team 2 ADR (078):** PR #905 merged; three docs only, no code delta.
11. **061:** PR #959 closed unmerged; main's concurrent pg_dump shell script is longer and includes extra evidence rebinding guidance. Branch-only evidence note is historical, not a product feature.
12. **062/063:** protected ledger and status/evidence note only; PRs #957/#961 closed unmerged. No ledger change is authorized here.
13. **071/076:** one dated status/assignment document each; no implementation or tests.
14. **CI interpretation:** green PR-event workflows are not production or buyer acceptance. Branches with no exact-head runs remain unverified, not assumed failed or passed.

#### Current preliminary shortlist

- **Potential code extraction candidates:** 077 (health endpoint HTTP 503 fail-closed behavior + focused test); 080 (device-acceptance packet validator + tests).
- **Evidence to preserve/review:** 072 raw backup/recovery evidence (even though core index and test are already on main); 079 raw mobile buyer/device evidence package; 061 post-merge acceptance note only if it adds provenance not present in main.
- **Already integrated / no extra code:** 069, 070, 073, 074, 078. For 064, migrations 088/089 are confirmed byte-identical to main; remaining tests/workflow blobs still need final sweep.
- **Likely redundant / history-only:** 062, 063, 065, 066, 067, 068, 071, 075, 076. This is not branch-deletion authorization.

#### Explicit completion gaps

- The compare connector returned commit counts and file inventories, but not the complete commit object array. Therefore the full SHA list for all commits after merge-base (including merge commits) has **not** yet been recorded; this is a mandatory open item, not a presumed completion.
- Full file-by-file content/semantic comparison is not yet complete for all changed paths, especially the 109-path evidence set in 072 and the 18-file package in 079.
- PR review comments/submitted reviews, external deployments, branch filters, downstream repositories, scheduled jobs, local clones, artifact checksums/expiry and external restore dependencies still need a dedicated sweep.
- The main-domain baseline review across every domain in the task is not yet complete; current findings are branch-focused checks, not a full certification of main.
- Independent second review has not been recorded.

**Batch 004 report inventory:** 20/20 individual report files have been created on `docs/branch-harvest-main-baseline-20261214` under `docs/branch-harvest/batch-004/`. This confirms file creation; the reports remain first-pass records with open second-pass gates.

**Batch state: `BATCH_4_IN_PROGRESS — 20/20 REPORTS CREATED; COMMIT ENUMERATION / FULL CONTENT SWEEP / EXTERNAL DEPENDENCY AND ARTIFACT REVIEW / INDEPENDENT REVIEW OPEN`.** Do not label `BATCH_4_COMPLETE` until those gates are resolved.


### 11.19 Batch 004 report-presence and baseline end check — 2026-12-14

A fresh remote compare after creating the 20 Batch 004 report files confirms: main SHA remains `7124c7992e77a95e8ee3d20df51f1be61e7bd766`; documentation branch merge-base is the same SHA; documentation branch is 171 commits ahead / 0 behind at this snapshot; exactly 20 paths exist under `docs/branch-harvest/batch-004/` and exactly 20 under `batch-003/`. All 20 Batch 004 refs had been independently re-read and matched their task SHAs. This is report-presence verification only; it does not close the full commit enumeration, content/semantic sweep, external dependency/artifact review, or independent review gates. State remains `BATCH_4_IN_PROGRESS`.


### 11.20 Documentation branch head after Batch 004 verification note — 2026-12-14

After committing §11.19, the live comparison `main...docs/branch-harvest-main-baseline-20261214` returned merge-base `7124c7992e77a95e8ee3d20df51f1be61e7bd766`, 172 commits ahead / 0 behind. This supersedes the 171-ahead pre-§11.19 snapshot. Batch 004 report count remains 20 in the remote compare inventory. The main head remains unchanged at `7124c7992e77a95e8ee3d20df51f1be61e7bd766`.


### 11.21 Precision correction — Batch 004 evidence and migration scope

The preliminary table is deliberately narrowed after reviewing the scope of direct blob checks: for branch 072, only EVIDENCE_INDEX.json and backup-workdir-sweep.test.js were confirmed byte-identical to main; the other evidence/harness/raw-result files are not yet individually checksum-verified, so the branch disposition remains HOLD_FOR_EVIDENCE rather than claiming the entire package is on main. For branch 064, only migrations 088/089 were directly confirmed byte-identical to main; remaining test/workflow blobs remain an open sweep. This correction does not change any product or ledger state.


### 11.22 Batch 004 second-pass code review and commit enumeration — 2026-12-14

Fresh live refs: main remains `7124c7992e77a95e8ee3d20df51f1be61e7bd766`; documentation branch head was `0444c0af0c33881b1660c87599f96909b293a56d` before this note. Branch heads 077/080/072 re-read and match the task SHAs. The three report appendices now record second-pass findings:

1. **077 / item 89:** exact `/api/health` route diff verified. Main returns HTTP 200 with `ok:false,status:'degraded'` on DB ping failure; branch returns 503. Branch test is regex/source-contract only, not a runtime HTTP test. Keep as a minimal extraction candidate; require route-level healthy/failing HTTP tests, container healthcheck test, exact-head CI and independent review. Do not transplant old server.js wholesale.
2. **080 / mobile packet validator:** implementation and tests are unique to branch, but fail-open/weak-provenance gaps remain: missing debug/test-certificate booleans are accepted; buildSha/logs/timestamp are not validated as provenance; artifact/certificate hashes are not verified against actual files/signatures; item 130 has no threshold/units policy. Five tests do not cover these bypasses. Candidate only after fail-closed schema, artifact/signature validation, thresholds, negative tests, full mobile verify and independent review. It does not prove device acceptance.
3. **072 / backup evidence:** all seven unique commits are now enumerated merge-aware (five side-parent commits, one merge commit, one final head commit); the earlier incomplete enumeration note is superseded. Evidence checksum/provenance/expiry, item 71 count discrepancy, and external restore dependencies remain open. Item 64 remains process-kill only, not host power-loss proof; main backup implementation remains stronger/canonical.

No product source, main, closure ledger, PR, branch ref, deployment or artifact was modified. Batch 004 remains `BATCH_4_IN_PROGRESS`; full content/artifact/dependency sweep and independent review are still required. This is not deletion or merge authorization.


### 11.23 Batch 004 second-pass completion of 064 blob sweep and 079 provenance status — 2026-12-14

Fresh live main remains 7124c7992e77a95e8ee3d20df51f1be61e7bd766; documentation branch head before this note was 44e122a1a7543a533eacb960d28ea9b2b9b7c927.

1. **064 complete blob sweep:** all 13 changed paths compared by blob SHA; 12 are byte-identical to main (backup implementation, both migrations, all six backup/migration/real-PG tests, and audit report). Only .github/workflows/digital-twin-postgres-live.yml differs; main is more current and stronger, including additional current PR trigger refs, updated Neon branch target, and PostgreSQL apt-source setup. No branch-only implementation remains. ALREADY_IN_MAIN / NO_EXTRACTION confirmed. This does not claim fresh test execution or production migration application.
2. **079 evidence package:** complete three-commit merge-aware inventory exists. The 15-file text/log/json manifest and raw ZIP checksum have not been recomputed from downloaded bytes. Expected ZIP digest is recorded in the branch report, but the package remains HOLD_FOR_EVIDENCE; preserve it and expiring workflow artifacts. No buyer/device acceptance is claimed.
3. **Current extraction shortlist:** 077 remains a narrow health-status behavior candidate pending runtime HTTP tests and review; 080 remains a packet validator candidate pending fail-closed schema/provenance/crypto/performance corrections. Neither is approved for main.

Batch 004 remains BATCH_4_IN_PROGRESS. Open gates are archive/hash verification and preservation, 072 external backup/restore evidence reconciliation, 079 artifact preservation and checksum recomputation, runtime acceptance for 077, validator hardening/test execution for 080, full dependency/branch-consumer sweep, and independent review. Main, closure ledger, product branches, PRs, deployments and artifacts were not modified.


### 11.22 Batch 004 — full commit graph enumeration and second-pass evidence findings — 2026-12-14

**Commit enumeration is now complete for all 20 branch refs.** For each branch, the branch commits API was read to the recorded merge-base; where the compare ahead count exposed merge-side ancestry, the second-parent chain was separately enumerated and reconciled. All branch commit SHA inventories are recorded in their individual reports:
- 061: 22 commits; 062: 4; 063: 5; 064: 19; 065: 13.
- 066: 14; 067: 15; 068: 5; 069: 2; 070: 1.
- 071: 1; 072: 7 (including merge commit 03c10f329cbee3aabe1a8339e7509f49eeb53a9a and five side-parent commits); 073: 1; 074: 5 (including merge commit e970d74feff198f1af42318459b93396e7a146c4); 075: 42.
- 076: 1; 077: 10; 078: 1; 079: 3 (including merge commit 669bcdbc7e5e712adde42ee4c7a2c08ec5d95718 and two side-parent commits); 080: 4.
Each per-branch SHA count reconciles with compare ahead. No unenumerated merge commit remains in the graph inventories.

#### Second-pass material findings

1. **Branch 077 — health fail-closed candidate:** the exact route delta is one behavior change: DB probe failure returns HTTP 503 with `ok:false,status:"degraded"` instead of HTTP 200 with the same degraded payload. The new test is source-regex based and does not start the backend or issue HTTP requests. Exact-head PR and push workflows were not returned. Classification remains `UNIQUE_PARTIAL`; before extraction require route-level runtime tests for failing and healthy DB, container healthcheck behavior, full backend suite, and independent review. Do not copy the old branch server.js.
2. **Branch 080 — device evidence packet validator:** source and tests are unique relative to main. Second-pass review found the validator only checks non-empty strings for build SHA, test time and logs; it does not parse timestamp or SHA syntax for build ID, confirm log files exist, bind artifact hashes to actual files, verify signing certificate cryptographically, or enforce measured performance thresholds/units beyond positive numeric values. It is a packet-shape gate, not an evidence authenticity validator. Classification remains `UNIQUE_PARTIAL`; extract only after hardening schema/provenance/signature/performance rules and adding negative tests.
3. **Branch 079 — mobile buyer package:** PR #914 closed unmerged, zero submitted review objects. Its PR merge-ref run `48965366456` passed 16 source-contract checks and retained 6 DEVICE_REQUIRED; A11Y-03 source declaration now covers all 26 controls with minWidth/minHeight >=48pt across 20 style declarations, backed by 18/18 tooling tests. This supersedes the older parser gap for source declarations, but A11Y-07 still requires rendered measurements on target hardware. Downloaded workflow artifacts were independently SHA-256 checked: native acceptance artifact `16612339750` = `763708b48b0a7002b93db73d3266b34cd93ed9c26747d26eee6b92cfb235b2f2`; reproducibility artifact `16613395703` = `0e1bc5632b756ad2e1d77ab5f965de35b4f6339dc3051a37a0510f9513868e99`; both expire 2027-01-11. Clean installs were identical across 25,078 files; Android/iOS/Web JS-assets exports were byte-identical; Android Hermes bytecode differed by one byte and is explicitly excluded from the reproducibility claim. All 12 buyer/device ledger targets remain EXTERNAL-BLOCKED. The branch's own raw evidence ZIP checksum declaration was not independently recomputed.
4. **Branch 072 — backup evidence conflict:** PR #919 closed unmerged and superseded by #924. The acceptance report claims 28 PASS / 1 EXTERNAL-BLOCKED and item 71 PASS, while EVIDENCE_INDEX claims 27 PASS / 0 FAIL / 2 EXTERNAL-BLOCKED (71,75), with stale mainSha `fdb8ff95...`; item 64 is process SIGKILL, not host loss, item 55 is current-envelope key rotation only, and external item 75 remains blocked. PR comments explicitly reject aggregate promotion pending reconciliation and current-main binding. The backup script's output-directory call in main uses `ensureBackupDir` (symlink/type/owner/0700 validation); branch 072 bypasses that helper with mkdir+chmod. Main is stronger. Preserve the historical package; do not extract the code or use its aggregate PASS summary.
5. **Branch 074:** PRs #902/#906 are merged; direct blob checks for the evidence collector and PostgreSQL 18 baseline match main. The historical 87-migration disposable review is not proof of present production migration state.
6. **Branch 064/065–068/075:** migrations 088/089 are confirmed byte-identical to main; only those migration blobs have direct equality confirmation so far. Do not generalize that to every test/workflow file in these branches.

**Updated extraction shortlist:** 077 health route behavior (after runtime test + review) and 080 packet validator (after provenance/security hardening + test + review). Neither is accepted for transplant as-is. Branches 072 and 079 are evidence-preservation candidates, not code extraction candidates.

**Batch state:** commit graph enumeration gate is closed. Remaining gates: full per-file content and dependency sweep across all 20 branches (especially large evidence sets 072/079); verify remaining artifact manifests/expiries and external dependencies; complete the mandated main-domain inventory (DB/SQL/RLS, backup/WAL/PITR, Docker/self-hosted, DAST/CodeQL, backend/API, Web/Mobile, CI/CD, SBOM/licenses); independent second review; and final live-ref recheck. State remains `BATCH_4_IN_PROGRESS`.


### 11.23 Batch 004 — current-main domain inventory at baseline SHA 7124c799 — 2026-12-14

A recursive Git tree was read at the exact Batch 004 baseline SHA. The tree contains 1,868 tracked entries (not a runtime health verdict). Domain inventory:

| Domain | Main-tree inventory | Directly reviewed evidence / path | Boundary or open gate |
|---|---:|---|---|
| PostgreSQL migrations | 92 PostgreSQL SQL migration files; 3 SQLite supply-chain migrations; documented historical numeric gaps 006–008 | `backend/sql/postgres/000…092`, `MIGRATION_NUMBER_GAPS.md`, `migration-sequence-integrity.test.js` | 92 files in Git do not prove production applied all 92. The read-only full ledger and parity gates require live owner DB access. |
| Backend tests | 346 backend JS/MJS test files in the tree inventory | `backend/test/`, including migration 082/084/088/089/092 contracts and restore/security suites | Tree inventory is not a fresh test run; current-main CI run below is the available run evidence. |
| Workflows | 65 `.yml` workflows under `.github/workflows/` | CI, CodeQL, DAST, container scan, backup, DR, self-hosted, Neon migration, mobile release and acceptance workflows | Workflow presence is not evidence every workflow ran or every external target is configured. |
| Mobile | 83 tracked paths under `mobile/`, 26 script paths | `mobile/package.json`, `mobile/scripts/audit-native-acceptance.mjs`, `mobile/docs/FINAL_DEVICE_ACCEPTANCE_20261214.md` | The device report binds to source SHA `e3caf0e5...`, not this Batch 004 baseline. Its six DEVICE_REQUIRED controls remain external; do not use it as proof of current-baseline physical acceptance. |
| Self-hosted/Docker | Compose stack, PG18/PostGIS/pgvector image, app/migrate/worker, named DB and attachment volumes, health checks | `backend/docker-compose.self-hosted.yml`, `install.sh`, `tests/self-hosted-local-acceptance.sh` | Current-main CI fresh DB acceptance passed; no customer-owned host acceptance is inferred. |
| Backup/DR | Encrypted PostgreSQL backup, paired DB+attachment bundle, off-host B2, WAL archive/PITR, watchdog/systemd timers/alerts | `backend/scripts/backup-postgres-encrypted.js`, `self-hosted-backup-bundle.js`, `opscore-scheduled-encrypted-postgres-backup.yml`, `PRODUCTION_PRIMARY_RESTORE_PROOF_SPEC.md` | Current-main DR workflow passed local/systemd/docker recovery tests, but the paired Backblaze B2 upload/readback step was SKIPPED. The workflow deliberately triggered a stale-checkpoint watchdog failure and verified alert delivery. |
| Security/DAST | CodeQL for JS/TS, Python and Actions; ZAP baseline; Trivy app/backup-tools scans; security-definer audit | `.github/workflows/codeql.yml`, `dast-baseline.yml`, `container-vulnerability-scan.yml`, `a7-security-definer.yml` | Current main CodeQL run succeeded but SARIF upload was skipped because `CODEQL_ADVANCED_SETUP` was not true. Last recorded DAST baseline (run 48834398792, source 6d062e3...) is older than this baseline; it recorded 0 High/0 Medium after disposition, with open COEP edge-header and SRI external map asset changes. |
| SBOM/licensing | CycloneDX 1.6 SBOM result: 534 components, 279 dependency edges; 15 distinct licence expressions in team report | `docs/sbom/SBOM_GENERATION_RESULT.json`, `scripts/sbom-release-gate.js`, `docs/commercial/THIRD_PARTY_LICENSES_INDEX.json` | SBOM result is inventory/provenance, not a vulnerability verdict or legal clearance. Team 4 report records two first-party packages with no licence expression and legal review outstanding; inventory status is `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`. |

#### Current-main workflow execution evidence (exact head 7124c7992e77a95e8ee3d20df51f1be61e7bd766)

Fresh GitHub Actions lookup for `push` on this exact SHA returned:
- Run `49316432685` OpsCore CI — completed success. Jobs: `verify`, isolated PostgreSQL 18/PostGIS RLS+HTTP acceptance and self-hosted Compose fresh-DB acceptance all succeeded. The Preview Neon migration/HTTP job and Production Neon PITR probe were skipped.
- Run `49316432814` CodeQL — completed success for JavaScript/TypeScript, Python and Actions; SARIF upload steps skipped (configuration-gated).
- Run `49316432731` OpsCore Closure Security and Observability Gates — completed success.
- Run `49316432873` OpsCore Disaster Recovery Operational Acceptance — completed success; B2 rclone qualification and actual paired-bundle Backblaze upload/readback/restore steps were skipped.

The DR artifact from run 49316432873 (artifact `16766412945`) was downloaded and SHA-256 verified: `0c21552989846ab334b13e9c4ff4cfbb242288f2c7a0dee1af9b6aa790492a15`; expires 2027-01-13. Its logs prove real Docker named-volume recreation, DB+attachment paired bundle, SHA-256 match after restore, wrong-key/authentication failure preserving the active pointer, systemd watchdog and alert delivery, and 43/43 recovery contract tests. The watchdog failure was a deliberate stale-checkpoint fault injection; alert delivery passed. This is strong self-hosted test evidence, not an actual off-host B2 production backup proof.

From OpsCore CI run 49316432685, four downloaded artifacts were independently hashed:
- Team 1 DB contract artifact `16768401122`: `95986fad012c49bad489e8c2f1fb01f23e8a764bb128448d365902ae7f7757ab`; it records PostgreSQL 18.7, 158 public tables, 705 indexes, 367 validated foreign keys, 94 unique constraints, 215 check constraints, 324 RLS policies, 157 RLS-enabled tables, 1,521 columns and 987 functions. Its 12 item-41 query plans are captured separately in the same artifact.
- Owner/ACL restore artifact `16767991110`: `fef243fdf6401da7d82040ac6d43e28da1707b47c5dfeb79a1c682652a379a91`; all six owner/ACL preservation and RLS confinement checks PASS in the disposable PostgreSQL 18 test.
- Large-data deadlock artifact `16767592040`: `e04c0f4c94adbdaa77bd9632b16f295716d0c0cf5327d9b8236c4bbde4856ba6`; 300,000 fixture rows, 200,000-row bulk range, both opposite-order and bulk deadlocks detected as SQLSTATE 40P01, and retry succeeded. `productionCertification=false`.
- Signed-tenant route coverage artifact `16769126174`: `82a0e3506e090f6ef8326ca9c020b2027693d460098586d5f6f342be6384618d`; artifact exists, but its full route coverage values and source binding still need a separate parse/review before any closure conclusion.

#### Critical production-vs-test distinction

The current tree's `docs/ops/evidence/PRODUCTION_PRIMARY_RESTORE_PROOF.json` is schema v1 and explicitly `SUPERSEDED`, tested 2026-11-17. Its own supersession reason says it predates current Production state and lacks checksum-verified migrations 063–069 and `signed_context_schema`. The v2 spec requires a fresh non-finalizing restore proof; the existing v1 file does not satisfy it. The embedded production-native PITR record is dated 2026-12-03 and bound to source commit `c2b1f513...` / pipeline `47159577490`, not this 2026-12-14 main head. The 2026-11-14 Neon canary is explicitly non-production. Therefore, despite successful local PostgreSQL/DR CI, **current Production Primary restore/PITR certification and exact production migration parity are not proven by these artifacts**.

The main baseline is materially strong in source, disposable PG18, RLS, self-hosted Docker, DB/attachment restore, CodeQL and security-gate coverage. Remaining external/production gates are explicit: fresh Production Primary restore proof v2 and exact migration parity; live Neon Preview/Production PITR checks; actual off-host B2 write/readback/restore; current-head DAST and container vulnerability results; owner-controlled mobile signing/device acceptance; and independent legal review for commercial licence terms.


### 11.24 Batch 004 — mobile current-head source verification and deploy boundary correction

The current-main OpsCore CI verify job `151747595484` in run `49316432685` ran `npm ci --ignore-scripts`, `npm run verify` (40/40 Node tests, 0 failed/skipped), `node scripts/verify-mobile.js`, and `node scripts/audit-gate.js` (`MOBILE_AUDIT_GATE verdict=PASS`). Mobile dependency checks reported 0 vulnerabilities (both full install audit and production-only `npm audit --omit=dev --audit-level=high`). This is stronger current-head source evidence than the older `mobile/docs/FINAL_DEVICE_ACCEPTANCE_20261214.md` source SHA `e3caf0e5...`; main is 10 commits ahead of that SHA, with 4 changed `mobile/` paths (ARCHITECTURE doc, final device report, verify-mobile.js, LoginGate.js). The current CI source tests passed at `7124c799...`, but no physical-device, rendered target-size, owner signing or buyer acceptance is established by that run.

Correction to deployment interpretation: push run `49316433142` named `vercel-deploy` completed successfully for the source verification jobs, but its actual `deploy` job was **SKIPPED**. Therefore this run is not evidence that the current main SHA was deployed to production. Its isolated PostgreSQL and Vercel contract checks passed; the deploy itself did not execute.

No fresh current-main DAST run was returned in the exact-head schedule lookup; the recorded DAST report remains bound to the older source commit `6d062e336...`. The current-main container vulnerability scan also has no exact-head run in the push set returned for this SHA. These remain current-head evidence gaps, not assumed passes.


### 11.24 Batch 004 artifact preservation and byte-level verification — 2026-12-14

Live main baseline remains 7124c7992e77a95e8ee3d20df51f1be61e7bd766. Branches 072 and 079 remain at their assigned SHAs (08cc0d1d16d4438bacd83674d599526846069c75 and 669bcdbc7e5e712adde42ee4c7a2c08ec5d95718). Downloaded 25 GitHub Actions artifacts: 14 from branch 072's PR workflow runs and 11 from branch 079's PR workflow runs. All 25 ZIPs pass ZIP integrity checks; all 25 recomputed SHA-256 values match GitHub artifact digest metadata. Consolidated bundle SHA-256 is 26a9614f4ce94a6e25e0992495342ce92bbcb38d534dae3642194c31061a7eba. Bundle and manifest preserved in Library folder /OpsCore/Branch-Harvest/Batch-004/Artifacts-2026-12-14/ (verified bundle and manifest filenames). The 072 DR artifact confirms Docker/Compose named-volume, PostgreSQL-plus-attachment clean restore and systemd scheduler tests on PR branch head; Cosign evidence is explicitly NON_PRODUCTION_PR_ONLY. The 079 native artifact confirms 18/18 static/source tests and source declarations for all 26 controls, but rendered geometry and assistive-technology acceptance remain DEVICE_REQUIRED. Reproducible build excludes one-byte-different Android Hermes bytecode from its byte-identical claims. No evidence promotes external-blocked targets to closed.

Batch 004 remains BATCH_4_IN_PROGRESS. Remaining gates: reconcile 072 item-71 count conflict and off-site/WORM external proof; complete branch 079's 15-manifest-entry recomputation against source archive contents (the separate CI ZIPs are preserved and hash-verified); finish 077 route-level HTTP tests; harden 080 fail-closed validator; complete all remaining per-branch dependency and changed-file review; independent review; final live-ref sweep. No main, closure ledger, PR, product branch, deployment, or GitHub artifact was modified/deleted.


### 11.25 Raw mobile evidence ZIP identity caveat — 2026-12-14

The branch-079 raw evidence ZIP was fetched in GitHub base64 mode; its Git blob SHA is a45d90e4dfff7048139173bc90092590bfd3eccd, and the adjacent SHA file declares f066ce4ef8c76b6988e26de7ba75b6f67495cda0ca89f149a55dc277a547808e. The 15-entry evidence manifest and checksum file were retrieved, but the ZIP bytes were not independently materialized and decoded in the local verification environment. Therefore its archive SHA-256 and all 15 per-file manifest hashes remain unverified; Git blob identity is not a substitute for content SHA-256. The 25 separate GitHub workflow artifacts are fully downloaded, ZIP-integrity tested and SHA-256 matched to GitHub artifact digests, and preserved in the Library bundle. Do not conflate these separate CI artifacts with the unverified branch raw ZIP.


### 11.25 Branch 077 — resilience harness comparison correction

The second-pass shell/workflow diff found a second unique branch delta: optional `resilience` workflow input plus a conditional drill for backup interruption, concurrent writes, retained restore DB, restore interruption, post-restore operation and DB outage. This is not a stronger replacement for main: current main's 730-line `tests/self-hosted-local-acceptance.sh` already has a more complete mandatory item-89 ENOSPC/DNS/DB-IP outage/network-recovery matrix and a real authenticated post-restore customer/work-order create/readback. Branch 077's 544-line script has weaknesses: ignored writer failures, no restore/readback of the concurrent-write bundle, an ineffective orphan query (`LEFT JOIN pg_class ON false`), a name-prefix count instead of retained-generation verification, a wrapper PID kill without confirming the restore child phase, and item 80 uses `GET /api/health` plus direct SQL rather than an authenticated business operation. Preserve only the design intent; classify the harness `UNIQUE_PARTIAL` and do not transplant as-is. The 503 health behavior is separate and still needs a decision whether the endpoint is liveness or readiness; add real HTTP and Compose healthcheck tests before extraction.


### 11.26 Consolidated feature-harvest decision matrix — 2026-12-14

Created `docs/branch-harvest/FEATURE_HARVEST_DECISION_MATRIX_041_080.md` on this documentation branch. It consolidates all 40 per-branch reports (Batch 003: 041–060; Batch 004: 061–080) into a feature-first disposition: already in main/main stronger, unique partial candidates, evidence-only, historical/docs-only, and no-product-value candidates. The combined conclusion is that no unique complete product feature is currently approved for as-is extraction. The only substantive code candidates are branch 077's narrow HTTP 503 health behavior (runtime integration test still required) and branch 080's device packet validator (known adversarial false-acceptance; redesign required). Branch 072 and 079 are evidence-preservation cases with explicit proof boundaries. Batch 003's 047/056/057 remain conditional deletion candidates only after external dependency checks. This matrix does not authorize extraction, merge, deletion, ledger edits, or main changes. Both batches remain IN_PROGRESS pending the gates enumerated in the matrix.


### 11.26 Batch 004 — direct blob comparison of branch-side changed paths against current main

A second comparison pass used the recursive Git tree at each exact branch head and at main SHA `7124c7992e77a95e8ee3d20df51f1be61e7bd766`. For every path returned by `compare(main, branch)`, the branch blob SHA was compared directly with the main blob SHA. This avoids confusing “changed since merge-base” with “still different from main.”

| Branch | Merge-base changed paths | Blobs still different from main | Actual result |
|---|---:|---:|---|
| 061 | 5 | 4 | WAL workflow identical; ledger/report differ; concurrent pg_dump script differs only by main-only comment. No feature. |
| 062 | 2 | 2 | Ledger JSON/MD only. |
| 063 | 3 | 3 | Ledger JSON/MD + historical acceptance note. |
| 064 | 13 | 1 | Only older Digital Twin Neon workflow differs; migrations 088/089 and tests identical. |
| 065 | 13 | 3 | Older Digital Twin workflow, weaker 20k query-plan test (main 1M), old audit note. |
| 066 | 13 | 1 | Older Digital Twin workflow only. |
| 067 | 13 | 2 | Older workflow + old audit note. |
| 068 | 5 | 1 | Older Digital Twin workflow only. |
| 069 | 2 | 0 | Both blobs byte-identical to main. |
| 070 | 1 | 1 | Older WAL workflow; main additionally runs/validates concurrent pg_dump snapshot evidence. |
| 071 | 1 | 1 | Status note only. |
| 072 | 109 | 2 | 107/109 paths already byte-identical to main; only root acceptance report and backup script differ. Main report is marked SUPERSEDED; main backup script has stronger directory ownership/symlink checks. |
| 073 | 3 | 0 | All paths byte-identical to main. |
| 074 | 19 | 7 | All seven are older/weaker variants: DAST counter bug, old Neon workflow, old API inventory, old server.js, 20k query plan, missing predictive-maintenance route test, old recovery note. |
| 075 | 13 | 10 | Old workflow, 20k query plan, old audit note, and SQL/test blobs with trailing-blank-line-only differences; main is stronger. |
| 076 | 1 | 1 | Status note only. |
| 077 | 7 | 7 | Health route/server, optional resilience workflow/harness, new source test, ledger changes and status docs. Feature findings are separately assessed in §11.22/§11.25. |
| 078 | 3 | 0 | All paths byte-identical to main. |
| 079 | 18 | 18 | All 18 buyer/device audit package files are branch-only and absent from main; preserve the historical package. |
| 080 | 7 | 7 | Two docs, item-status JSON, mobile package script and unique validator/test files. |

**Corrections made to per-branch reports:**
- Branch 075 migrations 088/089 and their tests are not byte-identical by blob SHA; line-level content is the same apart from trailing blank-line/EOF formatting. Its query-plan fixture is materially weaker than main's 1M-row test.
- Branch 072's full 107/109 main-equality result is now recorded; the remaining evidence issue is stale/conflicting provenance, not missing files from main.
- Branch 079's full 18/18 branch-only evidence package is explicitly recorded; it is not present on main.
- Branch 074's main-side DAST/API/server/query-plan improvements are now called out, preventing the false impression that all 19 paths were already identical.
- Branch 064–068 and 070 workflow variants are identified as older than current main.

**Resulting feature map:** no branch 061–076 contains a product feature that should be transplanted as-is. Branch 077 contains two partial design candidates (health readiness semantics and optional resilience scenarios) but current main's operational harness is stronger in several critical areas. Branch 079 is unique historical buyer/device evidence, not product implementation. Branch 080 contains a unique validator candidate, but the adversarial false-acceptance case blocks certification use. The only candidates for a later engineering extraction/hardening task remain 077's narrow health semantics (after liveness/readiness decision) and 080's validator (after provenance/signature/performance hardening).


### 11.27 Read-only closure-ledger snapshot at Batch 004 baseline

The current-main ledger JSON was read without modification. Its authoritative `items` array contains 242 entries: **234 CLOSED / 8 BLOCKED / 0 PARTIAL / 0 OPEN**. The eight remaining BLOCKED items are 118, 119, 125, 126, 127, 128, 129 and 130 (mobile two-device/tenant sync, network-loss mid-send, accessibility keyboard/screen readers, Android commercial signing/install-upgrade, iOS signing, permissions and weak-network/performance acceptance).

**Pointer discrepancy:** although this ledger file itself is present on main at the Batch 004 baseline, its `main` and `mainHead` fields still say `048d5ffef6b5785bf83b94fac32dacaf3a16e088`; `latestMainPointerRefresh.to` says `6afeed77dd8dfc044d4570d57cd7f96b7400ea4d`. Both are behind the actual main SHA `7124c7992e77a95e8ee3d20df51f1be61e7bd766`. Counts are computed directly from the 242 item status fields, but the metadata pointer requires a separate, narrowly authorized rebind. This Batch 004 task did not alter the ledger or any pointer.


### 11.28 Batch 004 — final live-ref recheck before this note

- Re-read all 20 live branch refs 061–080 by resolving the branch names; **20/20 still match the exact task SHAs**.
- Re-read `main`: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`; unchanged from Batch 004 start.
- Re-read documentation branch before this note: `2c3d8419eb2c0cff1bf50fb1cb6e6725a87a951f`; merge-base is the current main SHA, ahead 282 / behind 0.
- Recursive tree verification on that documentation head found exactly 20 report files under `docs/branch-harvest/batch-004/`.

This entry itself is an additional documentation commit; a post-commit live recheck is still required for the final documentation head and ahead count. Main and all 20 task branch refs remain read-only.


### 11.27 Batch 004 evidence follow-up — raw mobile archive verified; item 71 contradiction confirmed — 2026-12-14

**Branch 079 raw archive verification is now complete.** Retrieved `team3-raw-evidence.zip` from exact branch `closure/team-3-blocked-mobile-buyer-20261211` head `669bcdbc7e5e712adde42ee4c7a2c08ec5d95718`; decoded size 26,324 bytes. Recomputed SHA-256 `f066ce4ef8c76b6988e26de7ba75b6f67495cda0ca89f149a55dc277a547808e` matches the adjacent checksum file exactly. All 15 entries in `evidence-sha256.txt` were fetched from the same branch and re-hashed; 15/15 matched. Updated the Branch 079 report and the consolidated decision matrix. This verifies archive integrity/provenance only, not physical device acceptance or buyer sign-off.

**Branch 072 item 71 discrepancy was directly confirmed.** The exact branch `closure/team-1-blocked-backup-recovery-20261211` has an `EVIDENCE_INDEX.json` status of `27 PASS / 0 FAIL / 2 EXTERNAL-BLOCKED (71, 75)`. Its acceptance report executive summary claims item 71 was closed by cron and two owner-channel alerts, while its detailed item table still labels item 71 EXTERNAL-BLOCKED. The evidence index has no dedicated raw item-71 evidence entry; the included B2 harness `95-offsite-b2.py` covers items 68–70, not scheduler/alert delivery. Therefore item 71 remains EXTERNAL-BLOCKED for harvest purposes until item-specific scheduler and alert-delivery evidence reconciles the contradiction. Item 75 remains blocked because the alternate custodian and delegation are blank. No ledger state was changed.

The decision matrix was updated to reflect both findings. Batch 004 remains IN_PROGRESS. No main, PR, product branch, or closure-ledger mutation was performed.


### 11.29 Batch 004 — PR review-object sweep

Submitted review objects and inline review threads were queried for the 16 PRs linked to branches 061–080: #959, #957, #961, #955, #958, #944, #947, #946, #938, #919, #907, #902, #906, #937, #905 and #914.

- **15/16 PRs have zero submitted review objects and zero inline review threads.**
- PR #905 has two `COMMENTED` review objects from `github-advanced-security` and three review threads; these are automated security-bot comments on a docs-only PR, not an independent human engineering review.
- PR #914 has zero submitted reviews and zero inline review threads despite five issue comments.
- PR #919 has zero submitted reviews and zero inline review threads; its four issue comments contain substantive evidence-conflict feedback, but issue comments are not submitted PR reviews.
- The remaining merged/closed PRs have no submitted independent review object.

Therefore the independent second-review gate remains **OPEN** for the two candidate engineering deltas (077 health semantics and 080 validator) and for the evidence provenance decisions. PR CI success does not substitute for independent code review.


### 11.30 Batch 004 final state — inventory complete — 2026-12-14

**`BATCH_4_COMPLETE` — inventory and documentation deliverables satisfied.**

Completion basis:
1. 20/20 individual reports (061–080) exist under `docs/branch-harvest/batch-004/` on the documentation branch.
2. All 20 live branch refs were re-read and still match the exact SHAs supplied in the task.
3. Main was re-read at the end and remained `7124c7992e77a95e8ee3d20df51f1be61e7bd766`, identical to the opening baseline.
4. Merge-base and ahead/behind values are recorded for every branch.
5. Full commit SHA inventories, including merge-parent ancestry for 072/074/079, are recorded and reconcile with compare ahead counts.
6. Direct blob comparison against main was performed for every merge-base changed path; the 20-branch blob-difference matrix is in §11.26.
7. PRs, CI/workflow runs, test evidence, artifacts and known dependency/provenance risks are recorded; the main domain inventory is in §11.23–§11.24.
8. The documentation branch is based directly on current main with zero behind; no main, ledger, task branch, PR, deployment or artifact was modified.

**Important boundary:** `BATCH_4_COMPLETE` means the branch-harvest inventory is complete. It does not mean every external acceptance, production restore, B2 off-host backup, mobile physical-device test, legal review or candidate code hardening is complete. These follow-up items are explicitly listed and must be resolved before any later extraction, closure claim, branch deletion or product release decision. No retention/deletion/merge decision is authorized by this batch.


### 11.31 Second-pass feature validation — 077/080 and deletion-candidate limits — 2026-12-14

- Branch 077 exact source/test review confirms `team2_item89_health_fail_closed.test.js` is regex/source-text inspection only; it does not run the server or make HTTP requests. The 503 candidate remains UNIQUE_PARTIAL pending real HTTP integration tests.
- Branch 080 exact validator review confirms missing `debugBuild`/`testCertificate` booleans are accepted unless explicitly true; build ID/date/log path are presence-only; artifact/certificate hashes are not checked against real bytes/signatures; and item-130 metrics have no unit/threshold policy. The previously recorded adversarial false acceptance is a material blocker. The validator is not safe as a device acceptance certifier.
- Current-main indexed code search found no exact-name hits for Batch 003 deletion candidates 047/056/057, and selected exact-name PR searches for Batch 004 candidates returned no PR records. These are not a complete consumer sweep; external automation, workflow references outside default-main indexing, artifacts, protections, and non-default branch consumers remain unproven. No deletion authorization.
- Branch 079 raw ZIP and all 15 manifest hashes are verified. Branch 072 item 71 contradiction is confirmed and item 75 alternate-custodian evidence remains absent.
- Updated the consolidated matrix and Branch 077 report on this documentation branch only. No main, product branch, PR, deployment, or closure-ledger mutation.

Both Batch 003 and Batch 004 remain IN_PROGRESS; no candidate is approved for as-is extraction, and no deletion candidate is fully cleared.


### 11.32 Feature-only harvest conclusion for Batches 003–004 — 2026-12-14

The consolidated matrix now explicitly separates product features from audit tests, operational evidence and historical documents. Across branches 041–080, **no complete branch-only product feature has been demonstrated that is both absent from main and stronger/ready to extract as-is**. The only implementation candidates are:

- **077:** narrow fail-closed HTTP 503 behavior on database probe failure. Current test is source-regex inspection, not runtime HTTP integration; retain as a partial candidate pending a real server/database-failure test.
- **080:** device-acceptance packet validator and mobile test integration. Five tests pass, but the validator accepted an adversarial packet and returned 8/8 PASS despite invalid build identifier/date, nonexistent log path, fabricated certificate digest and implausible metrics. Retain only as a hardening candidate; not safe to certify acceptance.
- **053:** an audit-invariant test idea, not a product feature. Existing test is snapshot-coupled and brittle; redesign the concept, do not transplant the file.

Branches 072 and 079 contain valuable operational/mobile evidence, not new product capabilities. For 079, raw ZIP SHA-256 and all 15 manifest-listed file hashes have now been independently recomputed and matched; this proves archive integrity only. For 072, item 71 remains unresolved/externally blocked due conflicting summary versus detailed table/index, and item 75 lacks alternate-custodian evidence.

All other inspected branch deltas are already on main, weaker than main, duplicate/rebase/ledger-only, or dated documentation/evidence. The matrix corrects the earlier stale wording for 079 and records the feature-only decision. No main, ledger, product branch, PR, deployment or deletion was changed.

---

## Batch 010 — الفروع 181–200 (تاريخ التنفيذ 2026-12-14)

- `main` عند الفحص: `7124c7992e77a95e8ee3d20df51f1be61e7bd766` — مطابق لخط الأساس `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (لا انحراف).
- نطاق: 181–200 (20 فرعاً)، كلها LIVE، أسماء وSHAs مطابقة للسجل الأصلي.
- النتيجة: `UNIQUE_COMPLETE=0` · `UNIQUE_PARTIAL=0` · `BRANCH_STRONGER=0` · `MAIN_STRONGER=5` · `DUPLICATE=13` · `DOCS_ONLY=1` · `HOLD_FOR_EVIDENCE=1`.
- اختبارات: 5 حزم / 33 تأكيداً / 0 فاشل.
- مرشحو الحذف: 19 بشرط `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` — **لا حذف في هذه الدفعة**.
- التفاصيل: `docs/branch-harvest/batch-010/`.
- البنود السابقة (041–180) لم تُمس؛ لم يُحذف أي محتوى.


## 11.33 Batch 011 + Batch 012 Part 1 — feature-only harvest (201–230) — 2026-12-14

**Scope:** Batch 011 branches 201–220 and Batch 012 part 1 branches 221–230. Compare all candidates against the single reference `main` head `7124c7992e77a95e8ee3d20df51f1be61e7bd766`. Documentation was written only to `docs/branch-harvest-main-baseline-20261214`.

### Completion record

- Batch 011: 20/20 individual reports published under `docs/branch-harvest/batch-011/`.
- Batch 012 part 1: 10/10 individual reports published under `docs/branch-harvest/batch-012-part1/`.
- Total: **30/30 individual reports**.
- 30/30 live branch names resolved; 30/30 full head SHAs fetched and matched the 12-character prefixes in the original inventory.
- Ahead/behind comparisons were measured against the same main SHA; per-branch counts and full SHAs are in each inventory.
- `main` baseline remained unchanged during the pass.
- No main, product branch, PR, deployment, or closure-ledger mutation occurred.

### Feature-only outcome

| Classification | Batch 011 (201–220) | Batch 012 part 1 (221–230) |
|---|---:|---:|
| `UNIQUE_COMPLETE` | 0 | 0 |
| `UNIQUE_PARTIAL` | 0 | 0 |
| `BRANCH_STRONGER` | 0 | 0 |
| `MAIN_STRONGER` | 4 | 4 |
| `DUPLICATE` | 1 overlap / see reports | 2 |
| `DOCS_ONLY` | 8 | 1 |
| `HISTORICAL_ONLY / CONFLICT` | 8 | 3 |
| `INCOMPLETE` | 0 | 0 |

The category counts are descriptive and may overlap where a branch contains both a duplicate implementation and historical documentation; the individual reports are authoritative.

### Main-side stronger/equivalent findings

- Branch 202: Neon archived-branch wake-up exists on main with current project/branch identity and broader triggers.
- Branch 203: external map assets remain opt-in on main; regression test is byte-identical and main dispatcher-map/server code is newer.
- Branch 213: main WAL/PITR workflow adds concurrent PostgreSQL 18 pg_dump acceptance and stronger assertions.
- Branch 214: license attribution bundle/generator exists on main; main has stricter filename matching and newer workflow evidence.
- Branch 222: PG migration/privilege gates are already present; main's schema-constraint parser is more robust than the branch's regex parser.
- Branch 224: webhook receiver HMAC verification and replay tests are byte-identical to main.
- Branch 227: main retains the CodeQL Advanced Setup guard that the branch removes.
- Branch 228: main's CodeQL SARIF validation avoids false failures when diff-informed SARIF omits already-suppressed findings.
- Branch 229: workflow blob is byte-identical to main.
- Branch 230: rclone executable path correction is already present on main, whose DR workflow has broader triggers.

### Tests and CI boundaries

Exact-head workflow run IDs and their conclusions are recorded in the batch-specific `TESTS_AND_CI_STATUS.md` files and individual reports. Some Vercel runs failed (224–226); the reports retain those failures. No local tests were executed. CI results are not treated as production/runtime acceptance.

### Metadata limitation

The available commit-fetch response returned full SHA, commit message and diff, but did not expose author/committer timestamps. Last-commit dates were therefore left explicitly unavailable rather than inferred from branch-name suffixes. All full branch SHAs and ahead/behind counts were recorded.

**Feature-only conclusion:** no complete or partial product feature missing from main, and no branch implementation stronger than main, was identified across branches 201–230. No extraction, merge, deletion, closure plan, or ledger status change was performed.


- Central feature matrix for these 30 branches: `docs/branch-harvest/BATCH_011_012_FEATURE_PARITY_MATRIX.md`.
- Batch reports: `docs/branch-harvest/batch-011/` and `docs/branch-harvest/batch-012-part1/`.


## Batch 013 — branches 245–258 (2026-12-14)

- Scope corrected from the original 258-entry inventory: 245–258 = 14 real branch refs. Entry 232 is `main` and was excluded from Batch 013; no 259/260 entries exist in that inventory.
- Main comparison baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`.
- Live branch refs: 14/14 names resolved and 14/14 head SHAs matched the original inventory.
- Individual reports: 14/14 under `docs/branch-harvest/batch-013/` (245 and 246 were already present and were retained; 247–258 added in this pass).
- Classification: 6 UNIQUE_PARTIAL (245,246,252,253,254,255); 4 MAIN_STRONGER (247,248,251,256); 1 DOCS_ONLY (249); 1 HISTORICAL_ONLY (250); 1 INCOMPLETE (257); 1 CONFLICT (258); 0 UNIQUE_COMPLETE.
- Batch feature matrix: `docs/branch-harvest/BATCH_013_FEATURE_PARITY_MATRIX.md`.
- CI/test inventory: `docs/branch-harvest/batch-013/BATCH_013_TESTS_AND_CI_STATUS.md`.
- Dependency/risk register: `docs/branch-harvest/batch-013/BATCH_013_DEPENDENCY_AND_RISK_REGISTER.md`.
- Executive report: `docs/branch-harvest/batch-013/BATCH_013_EXECUTIVE_REPORT.md`.
- No branch passed the deletion gate. Full external dependency sweep, direct blob review of all changed paths, and independent review of partial candidates remain open.
- No main/product branch, PR state, deployment, or closure ledger was modified. This batch is an inventory/first-pass comparison, not merge, deletion, product closure, or release approval.


### Batch 013 — complete ahead-commit inventory addendum

The full `ahead_by` commit list (including merge commits) was fetched for all 14 exact branch heads and recorded in `docs/branch-harvest/batch-013/BATCH_013_COMMIT_INVENTORY.md`. Counts: 245=3, 246=7, 247=2, 248=3, 249=1, 250=7, 251=1, 252=2, 253=1, 254=1, 255=1, 256=1, 257=28, 258=1. These match the GitHub compare ahead counts. This completes the ahead-commit inventory; it does not complete the external dependency/deletion gate.


### Batch 013 — second-pass current-main integration reconciliation

This addendum supersedes the first-pass classification counts above. Direct current-main tree/blob checks and current-main audit documents produced these corrections:

- **Branch 246**: all 124 relevant paths exist on current main; 120/124 blobs are byte-identical. The two changed files are stronger/current on main: the root acceptance snapshot is explicitly marked SUPERSEDED, and the backup script uses `ensureBackupDir` plus additional exported test helpers. Classify `MAIN_STRONGER / INTEGRATED WITH EVIDENCE GAPS`, not UNIQUE_PARTIAL. Evidence caveats remain: 8 SHA256SUMS binary payload paths are absent from both branch and main trees; index mainSha is stale; item 69's same-key control delete succeeds without retention while retained-version deletes are rejected, supporting version-level Compliance retention; overwrite creates a new NONE-retention version while the original remains; item 71 remains externally blocked; item 75 has no alternate custodian.
- **Branch 252**: both added paths are on current main. The archive harness is identical except for a main-only rebind comment; main's workflow also triggers on the concurrent-dump acceptance script. Main run #48989812886 succeeded and current-main evidence records items 53/54 closed. Classify `MAIN_STRONGER / INTEGRATED`.
- **Branch 253**: current-main `docs/closure/team-3/01-prior-mobile-implementation-audit.md` explicitly says superseded by PR #842. Classify `MAIN_STRONGER / SUPERSEDED`.
- **Branch 254**: the same main audit says replay-conflict coverage landed through Section 7; main's shared HTTP acceptance test is newer. Classify `MAIN_STRONGER / SUPERSEDED`.
- **Branch 255**: both changed file blobs are byte-identical to current main. Classify `MAIN_STRONGER / INTEGRATED`.
- **Branch 251**: direct test-source comparison identifies a narrow branch-only diagnostic improvement (tenant-B console/request/readiness timeout artifacts). Main has stronger overall browser E2E, forged-tenant API check and pixel detection. Retain as `UNIQUE_PARTIAL` diagnostic-only candidate; no browser execution evidence was verified.
- **Branch 245**: direct source comparison confirms exact three-host allowlist and push-only event policy, while main accepts a constrained subdomain set and push/workflow_dispatch. Keep as a security-hardening candidate pending official runner-host inventory and manual-dispatch compatibility review.

**Corrected Batch 013 classification totals:**
- UNIQUE_PARTIAL: 2 (245, 251)
- MAIN_STRONGER: 8 (246, 247, 248, 252, 253, 254, 255, 256)
- DOCS_ONLY: 1 (249)
- HISTORICAL_ONLY: 1 (250)
- INCOMPLETE: 1 (257)
- CONFLICT: 1 (258)
- UNIQUE_COMPLETE: 0

This second pass is still not a full external dependency audit or deletion authorization. No branches are approved for deletion. No main/product branch, PR state, deployment, or closure ledger was changed.


### Batch 013 — third-pass refinements (branches 249 and 257)

The following findings supersede their earlier per-branch classifications and the Batch 013 totals in the second-pass addendum:

- **Branch 249 — white-label tenant demo:** direct blob comparison shows its test is superseded by current main's authenticated tenant-scoped branding contract. Main verifies org-specific branding values, rejects invalid tenant maps, and reads branding through `/api/v1/me`; branch 249's test instead asserts the old repository-global branding contract. Its evidence document is byte-identical on main, while its matrix is stale and has been replaced by the newer main matrix. Classify `MAIN_STRONGER / SUPERSEDED`; no port.
- **Branch 257 — live PostgreSQL acceptance CI:** the broad 14-path CI/workflow/server/test implementation is older and must not replace current main. The branch's Neon automation and spatial-schema verifier hardcode historical project/branch identities and are not reusable. One narrow difference is retained: branch target validation explicitly rejects `-pooler` hostnames and adds a test for direct-connection enforcement; current main has exact-host and production-marker checks but no explicit pooler-host rejection. Its test also includes `opscore_matrix_test`, which current main no longer permits. Classify `UNIQUE_PARTIAL` guard/test candidate / `MAIN_STRONGER` overall; any future port must adapt to the current two-database allowlist and be tested against the current workflow's non-pooled connection contract. The branch's OpsCore CI failure remains recorded.
- **Branch 245:** retain only the exact OIDC host allowlist idea for compatibility review. The branch additionally hard-codes `EXPECTED_EVENT='push'`, while current main accepts `push` and `workflow_dispatch`; do not port this event restriction. No official current runner endpoint inventory or live production OIDC telemetry was established.
- **Branch 251:** retain only the additive tenant-B browser failure diagnostics; main's E2E/security assertions remain stronger and no run-generated browser diagnostic artifact was verified.

**Corrected Batch 013 totals (14 branches, 245–258):**
- UNIQUE_PARTIAL: 3 (245, 251, 257)
- MAIN_STRONGER: 9 (246, 247, 248, 249, 252, 253, 254, 255, 256)
- HISTORICAL_ONLY: 1 (250)
- CONFLICT: 1 (258)
- DOCS_ONLY: 0
- INCOMPLETE: 0
- UNIQUE_COMPLETE: 0

These are source/tree and recorded-CI dispositions, not branch deletion approvals. No branch is deletion-approved. No main, PR state, deployment, or closure ledger was changed.


## Batch 014 — branches 231, 233–244 (2026-12-14)

- Main baseline: 7124c7992e77a95e8ee3d20df51f1be61e7bd766. Scope: 231 and 233–244 (13 branches); 232 is main and excluded.
- Individual reports: 13/13 under docs/branch-harvest/batch-014/.
- Executive report, feature parity matrix and dependency/risk register are present in the same directory.
- Confirmed unique complete product features: 0; confirmed stronger-than-main product implementations: 0; one partial CI/test workflow candidate (244) remains unverified.
- Confirmed already-in-main clusters: branch 235 migrations 078/079; branch 236 buyer evidence package scripts; branch 243 supply-chain core migrations/service/test.
- Branch 231's inspected CRM migration/service portions are more defensive/current on main. Branches 237 and 239 are documentation/ledger-only; 234 is primarily historical evidence.
- No local tests or exact-head workflow runs were collected. PR/review and external dependency sweeps remain open. No branch is approved for deletion.
- No main/product branch, PR, deployment, release or closure ledger was modified. Ledger diffs on 235 and 238 were observed but not copied or edited.
- Disposition: DOCUMENTATION_DELIVERED_WITH_OPEN_VERIFICATION_GAPS; not final harvest approval or deletion clearance.
