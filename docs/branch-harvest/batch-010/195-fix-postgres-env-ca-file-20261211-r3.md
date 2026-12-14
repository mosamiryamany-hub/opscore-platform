# Branch 195 — `fix/postgres-env-ca-file-20261211-r3`

> الدفعة: `batch-010` · رقم الحصر: **195** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 195 |
| الاسم الكامل | `fix/postgres-env-ca-file-20261211-r3` |
| SHA الرأس | `6abaeab2fa8da5d0e1cc4d3a9ed4b77c2cf0cb7f` |
| تاريخ آخر commit | 2026-12-11T14:13:02+02:00 |
| Ahead / Behind مقابل `main` | **155 / 3** |
| الـcommits المختلفة | 155 (git cherry: +3 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 3 files changed, 70 insertions(+), 3 deletions(-) |
| PR مرتبط | no PR |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-postgres-env-ca-file-20261211-r3` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `backend/src/adapters/postgres.js` | IDENTICAL |
| `backend/test/postgres-env-ca-file.test.js` | IDENTICAL |
| `backend/test/postgres-ssl-policy.test.js` | IDENTICAL |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Third retry of the same CA-file change

**المشكلة المعالَجة:** Same as 193.

**مواضع التنفيذ:** Identical file set; identical bytes to main.

## 4. المقارنة المباشرة بـ`main`

All three files BYTE-IDENTICAL on main.

## 5. الاختبارات والأدلة

RAN: `node --test test/postgres-env-ca-file.test.js` on this exact head in an isolated worktree → exit 0, `# pass 3`, `# fail 0` (this validates main's shipped bytes, not branch superiority).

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
