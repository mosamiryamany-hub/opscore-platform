# Branch 200 — `fix/read-only-migration-ledger-attestation-2026-11-12`

> الدفعة: `batch-010` · رقم الحصر: **200** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 200 |
| الاسم الكامل | `fix/read-only-migration-ledger-attestation-2026-11-12` |
| SHA الرأس | `f6fd8be439cd1ad868730bd88b79ad4f8c15cab8` |
| تاريخ آخر commit | 2026-11-12T18:52:55+02:00 |
| Ahead / Behind مقابل `main` | **1170 / 18** |
| الـcommits المختلفة | 1170 (git cherry: +14 غير ممتص / -4 ممتص) |
| الحجم مقابل merge-base | 9 files changed, 474 insertions(+), 29 deletions(-) |
| PR مرتبط | no PR |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-read-only-migration-ledger-attestation-2026-11-12` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `.github/workflows/digital-twin-postgres-live.yml` | DIFFERS(+31/-704) |
| `backend/scripts/production-database-identity-preflight.js` | DIFFERS(+2/-48) |
| `backend/scripts/test-runtime-migration-ledger-attestation.js` | DIFFERS(+2/-24) |
| `backend/sql/postgres/057_read_only_runtime_migration_ledger_attestation.sql` | IDENTICAL |
| `backend/src/production-database-identity-route.js` | DIFFERS(+7/-114) |
| `backend/test/postgres-runtime-policy-grants.test.js` | DIFFERS(+3/-51) |
| `backend/test/production-database-identity-preflight.test.js` | DIFFERS(+0/-12) |
| `scripts/production-runtime-diagnostic.js` | DIFFERS(+22/-388) |
| `scripts/production-runtime-diagnostic.test.js` | DIFFERS(+8/-365) |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Read-only runtime migration-ledger attestation (migration 057) + production DB identity preflight/route

**المشكلة المعالَجة:** The runtime role could be granted write access on the migration ledger, so attestation could be forged; also no fail-closed identity preflight for the production database before running diagnostics.

**مواضع التنفيذ:** 057_read_only_runtime_migration_ledger_attestation.sql revokes write on the ledger from the runtime role; production-database-identity-preflight.js and production-database-identity-route.js resolve and assert the production identity; production-runtime-diagnostic.js consumes it.

## 4. المقارنة المباشرة بـ`main`

The core migration `057_read_only_runtime_migration_ledger_attestation.sql` is BYTE-IDENTICAL on main — the security fix shipped. `git cherry` shows 4 of the branch's 18 patches already absorbed. Every other file is dramatically smaller on the branch (digital-twin −704, diagnostic −388/+365 test, identity route −114, preflight −48).

## 5. الاختبارات والأدلة

NOT RUN end-to-end: 057 requires a live Postgres 18 ledger and a non-owner runtime role; this pass did not stand up that fixture. The SQL file being byte-identical to main means main's own suite is the operative evidence, not this branch. Gap recorded.

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`MAIN_STRONGER`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **2** ملف.
- PRs مرتبطة: no PR.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — the security-relevant SQL is already on main in identical form; everything else is a 1170-commit-old snapshot.**

---
