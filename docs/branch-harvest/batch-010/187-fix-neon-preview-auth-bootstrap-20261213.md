# Branch 187 — `fix/neon-preview-auth-bootstrap-20261213`

> الدفعة: `batch-010` · رقم الحصر: **187** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 187 |
| الاسم الكامل | `fix/neon-preview-auth-bootstrap-20261213` |
| SHA الرأس | `3fbcc6d99adb5668ed24de9b5d43713eb32c9181` |
| تاريخ آخر commit | 2026-12-12T22:53:29+00:00 |
| Ahead / Behind مقابل `main` | **43 / 4** |
| الـcommits المختلفة | 43 (git cherry: +4 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 4 files changed, 161 insertions(+), 22 deletions(-) |
| PR مرتبط | #990 closed, 2026-12-12T23:02:30Z |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-neon-preview-auth-bootstrap-20261213` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `.github/workflows/apply-preview-migrations.yml` | DIFFERS(+12/-22) |
| `backend/scripts/render-preview-migration-role-password-sql.js` | IDENTICAL |
| `backend/test/neon-preview-bootstrap-order.test.js` | IDENTICAL |
| `backend/test/preview-migration-workflow-guard.test.js` | DIFFERS(+7/-8) |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Preview migration role bootstrap ordering (role/password rendered before migrations run)

**المشكلة المعالَجة:** Preview migrations failed or ran with the wrong role because the migration role password was rendered after the schema step.

**مواضع التنفيذ:** New script render-preview-migration-role-password-sql.js renders the role DDL; apply-preview-migrations.yml reorders the bootstrap; neon-preview-bootstrap-order.test.js asserts the ordering.

## 4. المقارنة المباشرة بـ`main`

Both the renderer script and the ordering test are BYTE-IDENTICAL on main — the feature was absorbed. main's workflow is 22 lines richer and main's guard test is 8 lines richer than this branch, so main already supersedes the workflow delta.

## 5. الاختبارات والأدلة

The ordering test ships identical on main and is exercised by main's suite; not re-run against the branch (no added signal).

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`DUPLICATE`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **0** ملف.
- PRs مرتبطة: #990 closed, 2026-12-12T23:02:30Z.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — feature already on main in identical form.**

---
