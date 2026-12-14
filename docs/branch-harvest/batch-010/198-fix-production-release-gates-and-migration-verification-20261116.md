# Branch 198 — `fix/production-release-gates-and-migration-verification-20261116`

> الدفعة: `batch-010` · رقم الحصر: **198** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 198 |
| الاسم الكامل | `fix/production-release-gates-and-migration-verification-20261116` |
| SHA الرأس | `67ce5083b2bc2faee8580f3d0860cdfeca40b964` |
| تاريخ آخر commit | 2026-11-16T03:32:53-05:00 |
| Ahead / Behind مقابل `main` | **1054 / 12** |
| الـcommits المختلفة | 1054 (git cherry: +12 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 8 files changed, 301 insertions(+), 167 deletions(-) |
| PR مرتبط | no PR |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-production-release-gates-and-migration-verification-20261116` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `.github/workflows/apply-preview-migration-068.yml` | DIFFERS |
| `.github/workflows/apply-preview-migrations.yml` | DIFFERS(+88/-531) |
| `.github/workflows/apply-production-migration-068.yml` | DIFFERS(+1/-2) |
| `.github/workflows/collect-production-isolation-evidence.yml` | DIFFERS(+12/-93) |
| `.github/workflows/vercel-deploy.yml` | DIFFERS(+194/-1261) |
| `backend/test/preview-migration-workflow-guard.test.js` | DIFFERS(+9/-156) |
| `backend/test/production-migration-068-readonly-workflow.test.js` | IDENTICAL |
| `backend/test/vercel-deploy-hold-gate.test.js` | DIFFERS(+40/-172) |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Bundle: release gates + migration-068 verification workflows + isolation-evidence collection

**المشكلة المعالَجة:** Release and migration verification were ad-hoc across five workflows with no single gate set.

**مواضع التنفيذ:** Touches five workflows and three guard tests to add migration-068 read-only paths and isolation-evidence collection.

## 4. المقارنة المباشرة بـ`main`

6 of 8 files are materially SMALLER on the branch than on main (vercel-deploy −1261, apply-preview-migrations −531, preview guard −156, vercel guard −172, isolation evidence −93). Only one file (production-migration-068-readonly-workflow.test.js) is byte-identical. This is a 1054-commit-old snapshot, not an improvement.

## 5. الاختبارات والأدلة

NOT RUN. 1054 commits behind; the workflows reference migration numbers and jobs main has since restructured. Running them would test a schema that no longer matches. Gap recorded.

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`MAIN_STRONGER`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **2** ملف.
- PRs مرتبطة: no PR.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT as a bundle. No single-file delta in this branch is newer than main's copy.**

---
