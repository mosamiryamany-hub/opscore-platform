# Branch 188 — `fix/neon-preview-empty-http-db-20261214`

> الدفعة: `batch-010` · رقم الحصر: **188** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 188 |
| الاسم الكامل | `fix/neon-preview-empty-http-db-20261214` |
| SHA الرأس | `5aa56d034e7767068b9075c48a42ba3c7a23cbf9` |
| تاريخ آخر commit | 2026-12-14T09:25:11+02:00 |
| Ahead / Behind مقابل `main` | **10 / 16** |
| الـcommits المختلفة | 10 (git cherry: +16 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 6 files changed, 148 insertions(+), 57 deletions(-) |
| PR مرتبط | #1025 closed, 2026-12-14T07:34:18Z |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-neon-preview-empty-http-db-20261214` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `.github/workflows/apply-preview-migrations.yml` | IDENTICAL |
| `.github/workflows/mobile-android-preview-apk.yml` | IDENTICAL |
| `backend/test/preview-migration-workflow-guard.test.js` | IDENTICAL |
| `docs/closure/final-blocked-22/ITEM_205.md` | DIFFERS(+3/-17) |
| `docs/closure/final-blocked-22/item-205/preview-acceptance-20261214.md` | IDENTICAL |
| `mobile/docs/FINAL_DEVICE_ACCEPTANCE_20261214.md` | IDENTICAL |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Fresh empty HTTP acceptance database for Neon Preview + Android preview APK pipeline

**المشكلة المعالَجة:** The Preview HTTP acceptance job inherited state from a reused database, producing false results; the mobile preview build was not wired to the run.

**مواضع التنفيذ:** Workflow changes create/point at an empty preview database; the mobile APK workflow is adjusted; a preview-acceptance record and a FINAL_DEVICE_ACCEPTANCE doc are added.

## 4. المقارنة المباشرة بـ`main`

5 of 6 touched files are BYTE-IDENTICAL on main (both workflows, the guard test, the preview-acceptance record and the device-acceptance doc). Only ITEM_205.md differs, and in the older/shorter direction (+3/-17).

## 5. الاختبارات والأدلة

The mobile device acceptance document is ASSERTED, not proven: no device-run artifact, screenshot set or serial-anchored log is attached to this head. Documented as an evidence gap.

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`DUPLICATE`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **1** ملف.
- PRs مرتبطة: #1025 closed, 2026-12-14T07:34:18Z.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — the executable content is already on main. The device-acceptance claim must not be treated as acceptance evidence.**

---
