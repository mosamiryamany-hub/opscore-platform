# Branch 196 — `fix/production-database-url-fail-closed-20261113`

> الدفعة: `batch-010` · رقم الحصر: **196** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 196 |
| الاسم الكامل | `fix/production-database-url-fail-closed-20261113` |
| SHA الرأس | `96171518b4965e58f5d7c683d8f153befb0f1fc7` |
| تاريخ آخر commit | 2026-11-13T06:17:42-05:00 |
| Ahead / Behind مقابل `main` | **1136 / 2** |
| الـcommits المختلفة | 1136 (git cherry: +2 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 2 files changed, 99 insertions(+), 6 deletions(-) |
| PR مرتبط | no PR |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-production-database-url-fail-closed-20261113` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `backend/src/db-open.js` | DIFFERS(+5/-3) |
| `backend/test/db-open-engine.test.js` | DIFFERS(+14/-17) |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Production must refuse platform-injected DATABASE_URL and fail closed on a missing OPSC_DATABASE_URL

**المشكلة المعالَجة:** Production could silently fall back to a platform-injected DATABASE_URL carrying broader privileges than the least-privilege runtime role.

**مواضع التنفيذ:** resolveDatabaseUrl() throws OPSC_DATABASE_URL_REQUIRED when NODE_ENV=production and OPSC_DATABASE_URL is unset; resolveEngine() resolves the URL before constructing the pool.

## 4. المقارنة المباشرة بـ`main`

Behaviour is present on main. The ±5/3 delta in db-open.js is COMMENT TEXT ONLY (`//` lines reworded); no executable statement differs. db-open-engine.test.js differs by +14/-17 on an 1136-commit-old base.

## 5. الاختبارات والأدلة

RAN in an isolated worktree on this head: `node --test test/db-open-engine.test.js` → exit 0, `# pass 4`, `# fail 0`.

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`DUPLICATE`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **2** ملف.
- PRs مرتبطة: no PR.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — logic identical on main; only comment wording differs.**

---
