# Branch 182 — `fix/neon-migration-target-identity-guard-20261115`

> الدفعة: `batch-010` · رقم الحصر: **182** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 182 |
| الاسم الكامل | `fix/neon-migration-target-identity-guard-20261115` |
| SHA الرأس | `ffc5ad3f099871ba81bd2225c9cbb1354945aea0` |
| تاريخ آخر commit | 2026-11-15T02:41:00+02:00 |
| Ahead / Behind مقابل `main` | **1103 / 20** |
| الـcommits المختلفة | 1103 (git cherry: +20 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 3 files changed, 455 insertions(+), 25 deletions(-) |
| PR مرتبط | #108 closed, not merged |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-neon-migration-target-identity-guard-20261115` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `.github/workflows/digital-twin-postgres-live.yml` | DIFFERS(+65/-477) |
| `backend/scripts/apply-postgres-migrations.js` | DIFFERS(+43/-451) |
| `backend/test/apply-postgres-migrations-target.test.js` | DIFFERS(+2/-351) |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Neon migration target identity guard (project/branch/endpoint predicate before applying migrations)

**المشكلة المعالَجة:** A migration run could be pointed at the wrong Neon branch or endpoint and mutate the wrong database.

**مواضع التنفيذ:** backend/scripts/apply-postgres-migrations.js obtains the Neon target identity and refuses to apply when the resolved project/branch/endpoint does not match the declared target; the digital-twin workflow passes the expected identity.

## 4. المقارنة المباشرة بـ`main`

main's apply-postgres-migrations.js is 451 lines larger than the branch version and still contains the identity predicates (5 identity-token matches). main's target test is 351 lines larger. The branch is a pre-hardening snapshot from an 1103-commit-old base.

## 5. الاختبارات والأدلة

Branch-era test not re-run (would test pre-hardening code). main-side equivalent is exercised by the `verify` gate.

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`MAIN_STRONGER`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **2** ملف.
- PRs مرتبطة: #108 closed, not merged.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — main is materially stronger; porting would delete 451 lines of current hardening.**

---
