# Branch 194 — `fix/postgres-env-ca-file-20261211-r2`

> الدفعة: `batch-010` · رقم الحصر: **194** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 194 |
| الاسم الكامل | `fix/postgres-env-ca-file-20261211-r2` |
| SHA الرأس | `c67988c245e7063bc9a6550014474de89b69733d` |
| تاريخ آخر commit | 2026-12-11T14:05:46+02:00 |
| Ahead / Behind مقابل `main` | **156 / 3** |
| الـcommits المختلفة | 156 (git cherry: +3 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 3 files changed, 70 insertions(+), 3 deletions(-) |
| PR مرتبط | no PR |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-postgres-env-ca-file-20261211-r2` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `backend/src/adapters/postgres.js` | IDENTICAL |
| `backend/test/postgres-env-ca-file.test.js` | IDENTICAL |
| `backend/test/postgres-ssl-policy.test.js` | IDENTICAL |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Second retry of the same CA-file change

**المشكلة المعالَجة:** Same as 193.

**مواضع التنفيذ:** Identical file set and identical bytes to main.

## 4. المقارنة المباشرة بـ`main`

All three files BYTE-IDENTICAL on main.

## 5. الاختبارات والأدلة

Same tree family as 195 where the suite was executed: exit 0, 3 pass, 0 fail.

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`DUPLICATE`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **0** ملف.
- PRs مرتبطة: no PR.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — duplicate of 193.**

---
