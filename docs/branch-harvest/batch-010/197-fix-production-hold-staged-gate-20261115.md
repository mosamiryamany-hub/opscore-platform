# Branch 197 — `fix/production-hold-staged-gate-20261115`

> الدفعة: `batch-010` · رقم الحصر: **197** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 197 |
| الاسم الكامل | `fix/production-hold-staged-gate-20261115` |
| SHA الرأس | `32f2e358959129ddeb1fefd0876bacc71d4d116e` |
| تاريخ آخر commit | 2026-11-15T02:24:56-05:00 |
| Ahead / Behind مقابل `main` | **1103 / 3** |
| الـcommits المختلفة | 1103 (git cherry: +3 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 2 files changed, 22 insertions(+), 1 deletion(-) |
| PR مرتبط | no PR |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-production-hold-staged-gate-20261115` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `.github/workflows/vercel-deploy.yml` | DIFFERS(+99/-1322) |
| `backend/test/vercel-deploy-hold-gate.test.js` | DIFFERS(+24/-186) |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Production deploy hold / staged gate before an authorized release

**المشكلة المعالَجة:** A push to main could deploy to Production without an explicit staged hold and separate release authorization.

**مواضع التنفيذ:** vercel-deploy.yml gains a hold/staged gate; the branch's workflow has NO `workflow_dispatch` run_mode input, NO `AUTHORIZE_PRODUCTION_RELEASE` confirmation token, and a single `concurrency: group: vercel-production` shared by PR verification.

## 4. المقارنة المباشرة بـ`main`

main is STRICTLY STRONGER: it adds `workflow_dispatch` with `run_mode` (CANDIDATE_EVIDENCE_ONLY | AUTHORIZE_PRODUCTION_RELEASE) plus `confirm_production_deployment: I_AUTHORIZE_PRODUCTION_DEPLOYMENT`, and a PR-scoped concurrency group (`vercel-pr-<n>`) so PR verification cannot occupy the production lane. main has 1322 more lines in this file.

## 5. الاختبارات والأدلة

RAN on this head in an isolated worktree: `node --test test/vercel-deploy-hold-gate.test.js` → exit 0, `# pass 6`, `# fail 0` — but that is the branch's 186-lines-smaller suite; main's suite is 172 lines larger. Porting would DELETE the explicit production-authorization gate.

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`MAIN_STRONGER`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **2** ملف.
- PRs مرتبطة: no PR.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — main is the hardened successor. Never regress to the single-lane concurrency or the missing authorization input.**

---
