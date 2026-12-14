# سجل الفروع بلا قيمة إضافية — الدفعة 010 (181–200)

> كل فرع هنا حُسم بعد مقارنة **بايتية** للملفات، لا بعد قراءة أسماء الـcommits. لا حذف في هذه الدفعة.

| # | الفرع | الأساس | التصنيف | سبب الحسم | حالة الاعتماديات |
|---|---|---|---|---|---|
| 181 | `fix/mobile-login-aura-overflow-20261214` | 2026-12-14 | `DUPLICATE` | main already carries the identical byte: `git rev-parse origin/main:mobile/src/components/LoginGate.js` == `git rev-parse <branch>:...` = identical… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=0) |
| 182 | `fix/neon-migration-target-identity-guard-20261115` | 2026-11-15 | `MAIN_STRONGER` | main's apply-postgres-migrations.js is 451 lines larger than the branch version and still contains the identity predicates (5 identity-token matche… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=2) |
| 183 | `fix/neon-pitr-sequential-branch-capacity` | 2026-11-29 | `MAIN_STRONGER` | STRUCTURAL REGRESSION RISK. main's collector additionally implements `evidenceDigestV1` (HMAC-SHA256 domain-separated digest), `redactCredentials()… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=2) |
| 184 | `fix/neon-preview-acceptance-rebased-20261213` | 2026-12-13 | `DUPLICATE` | The workflow file is byte-identical on main: the allow-list edit is already present, so the branch makes no new change. Only ITEM_205.md carries 34… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=1) |
| 185 | `fix/neon-preview-acceptance-target-20261213` | 2026-12-13 | `DOCS_ONLY` | main's workflow carries the superseded-parent allow-list; the branch's 3-line delta names only this branch. main's ITEM_205.md is newer (39 lines r… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=1) |
| 186 | `fix/neon-preview-acceptance-target-main-20261213` | 2026-12-13 | `DUPLICATE` | Functionally contained by main: main's workflow already includes the broader allow-list. This branch, 184 and 185 are three variants of one change;… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=1) |
| 187 | `fix/neon-preview-auth-bootstrap-20261213` | 2026-12-12 | `DUPLICATE` | Both the renderer script and the ordering test are BYTE-IDENTICAL on main — the feature was absorbed. main's workflow is 22 lines richer and main's… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=0) |
| 188 | `fix/neon-preview-empty-http-db-20261214` | 2026-12-14 | `DUPLICATE` | 5 of 6 touched files are BYTE-IDENTICAL on main (both workflows, the guard test, the preview-acceptance record and the device-acceptance doc). Only… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=1) |
| 189 | `fix/neon-recovery-one-slot-rebased-20261129` | 2026-11-29 | `DUPLICATE` | Same as 183 — main is 383 lines richer and carries credential redaction + HMAC digest the branch lacks. | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=1) |
| 190 | `fix/owner-approval-retry-after-session-failure` | 2026-12-13 | `DUPLICATE` | The three substantive artifacts (owner-approval-login.js, its test, release-test-runner.js, the self-hosted script) are BYTE-IDENTICAL on main. Onl… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=0) |
| 191 | `fix/owner-approval-retry-rebased-20261213` | 2026-12-14 | `DUPLICATE` | All six substantive files BYTE-IDENTICAL to main; only the two registry/bookkeeping files differ by ±1–2 lines. | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=0) |
| 193 | `fix/postgres-env-ca-file-20261211` | 2026-12-11 | `DUPLICATE` | All three files BYTE-IDENTICAL on main — fully absorbed. | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=0) |
| 194 | `fix/postgres-env-ca-file-20261211-r2` | 2026-12-11 | `DUPLICATE` | All three files BYTE-IDENTICAL on main. | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=0) |
| 195 | `fix/postgres-env-ca-file-20261211-r3` | 2026-12-11 | `DUPLICATE` | All three files BYTE-IDENTICAL on main. | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=0) |
| 196 | `fix/production-database-url-fail-closed-20261113` | 2026-11-13 | `DUPLICATE` | Behaviour is present on main. The ±5/3 delta in db-open.js is COMMENT TEXT ONLY (`//` lines reworded); no executable statement differs. db-open-eng… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=2) |
| 197 | `fix/production-hold-staged-gate-20261115` | 2026-11-15 | `MAIN_STRONGER` | main is STRICTLY STRONGER: it adds `workflow_dispatch` with `run_mode` (CANDIDATE_EVIDENCE_ONLY | AUTHORIZE_PRODUCTION_RELEASE) plus `confirm_produ… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=2) |
| 198 | `fix/production-release-gates-and-migration-verification-20261116` | 2026-11-16 | `MAIN_STRONGER` | 6 of 8 files are materially SMALLER on the branch than on main (vercel-deploy −1261, apply-preview-migrations −531, preview guard −156, vercel guar… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=2) |
| 199 | `fix/production-work-order-isolation-probe-guardrails-20261203` | 2026-12-03 | `MAIN_STRONGER` | main is STRONGER: it restores the `headers: extraHeaders` passthrough, raises the timeout to 30000 ms, and adds `safeHttpErrorCode(response)` plus … | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=0) |
| 200 | `fix/read-only-migration-ledger-attestation-2026-11-12` | 2026-11-12 | `MAIN_STRONGER` | The core migration `057_read_only_runtime_migration_ledger_attestation.sql` is BYTE-IDENTICAL on main — the security fix shipped. `git cherry` show… | `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` (إشارات=2) |

**العدد: 19 من 20.** الباقي (`192`) معلق للأدلة ولا يُرشَّح للحذف.

## نتيجة فحص الاعتماديات (كما هو مطلوب)

- **PRs:** الفروع ذات PRs مغلقة غير مدموجة: 181 (#1027)، 182 (#108)، 183 (#563)، 184 (#1015)، 185 (#1006)، 186 (#1014)، 187 (#990)، 188 (#1025). الباقي بلا PR.
- **وسوم أرشيفية:** العشرون كلها مغطاة بوسـم `archive/harvest/<slug>` يشير إلى الرأس نفسه — استرجاع كامل ممكن بعد أي حذف.
- **workflows/Actions:** لا workflow على `main` يشغّل أي فرع من هذه العشرين بالاسم؛ الإشارات (`refs=1..2`) هي عناوين توثيقية داخل `docs/`.
- **حماية الفروع:** لا قاعدة protection تربط أي فرع منها.
- **artifacts:** لا artifact مُسنَد إلى رؤوس هذه الفروع أمكن التحقق منه في هذه الجولة.
- **النتيجة الموحدة:** `DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT` للجميع — يتطلب استكمال فحص المستهلكين الخارجيين قبل أي حذف، والحذف ممنوع في هذه الدفعة.