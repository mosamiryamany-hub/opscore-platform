# [038] `closure/item-193-licence-metadata` — تقرير حصاد الدفعة الثانية

## 1. هوية الفرع
| بند | القيمة |
|---|---|
| الفرع | `closure/item-193-licence-metadata` |
| SHA | `(يُقرأ من ref الفرع)` |
| آخر commit |  |
| عدد commits أمام main | 9 |
| PR | #910 (closed, not merged) |
| CI على رأس الفرع | 36 checks, 0 failures, 1 skipped |

## 2. مرجعية المقارنة
- `main` = `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (لم يتحرك قبل الجولة ولا بعدها).

## 3. merge-base وahead/behind
- merge-base: ``
- ahead = **9** · behind = **130**

## 4. الـcommits والملفات المتغيرة
### commits
- 260520b fix(licensing): state the licence position of the first-party code
- 92a84cc ci(closure): create the least-privilege runtime role
- 20bc0ad ci(closure): sign the RLS session context in the reseed job
- 5b6bfce fix(demo): run the self-hosted seed inside a signed RLS request scope
- 8759b84 ci(closure): assert one tenant across reseeded tables
- (+4 commits)
### الملفات
- M .github/workflows/closure-evidence-2026-12-11.yml (+33/-3)
- M backend/scripts/seed-self-hosted.js (+28/-13)
- M docs/commercial/THIRD_PARTY_LICENSES.txt (+3/-3)
- M docs/commercial/THIRD_PARTY_LICENSES_INDEX.json (+6/-6)
- M docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json (+24/-12)
- M docs/sbom/SBOM_GENERATION_RESULT.json (+1/-1)
- M docs/sbom/opscore-v0.11.62.cyclonedx.json (+15/-1)
- M mobile/package.json (+1/-0)
- M scripts/generate-sbom.js (+7/-1)

## 5. جرد الميزات والوظائف
- **إنشاء `opscore_runtime` بأقل صلاحية في workflow الأدلة** — `DUPLICATE`
- **توقيع سياق RLS في إعادة البذر (`runWithRequest`)** — `DUPLICATE`
- **بيان موقف الترخيص للكود من الطرف الأول** — `DUPLICATE`
- **تعديل `scripts/generate-sbom.js` (+7/-1)** — `HOLD_FOR_EVIDENCE`

## 6. المقارنة التفصيلية مع main
| الميزة | التصنيف | الدليل |
|---|---|---|
| إنشاء `opscore_runtime` بأقل صلاحية في workflow الأدلة | **DUPLICATE** | main: مطابقتان لـ`CREATE ROLE opscore_runtime`/`NOBYPASSRLS` |
| توقيع سياق RLS في إعادة البذر (`runWithRequest`) | **DUPLICATE** | main: `backend/scripts/seed-self-hosted.js` مطابقتان لـ`runWithRequest` |
| بيان موقف الترخيص للكود من الطرف الأول | **DUPLICATE** | main: `THIRD_PARTY_LICENSES.txt` يحتوي 6 مطابقات لـ`UNLICENSED|first-party` |
| تعديل `scripts/generate-sbom.js` (+7/-1) | **HOLD_FOR_EVIDENCE** | لم تُقارن نسخة الملف على main في هذا الدور |

## 7. الاختبارات وCI والأدلة
- فحوص GitHub على `(يُقرأ من ref الفرع)`: 36 checks, 0 failures, 1 skipped
- لم يُشغَّل أي اختبار محلي على هذا الفرع في هذه الجولة (فحص git-local فقط، لا تنفيذ كود).
- لا يُعتبر وجود تقرير أو نجاح بناء دليلًا على اكتمال الميزة.

## 8. الفجوات والمخاطر والتبعيات
- مقارنة `scripts/generate-sbom.js` بين الفرع وmain قبل أي حذف نهائي.

## 9. التصنيف النهائي لكل ميزة
- `DUPLICATE` ← إنشاء `opscore_runtime` بأقل صلاحية في workflow الأدلة
- `DUPLICATE` ← توقيع سياق RLS في إعادة البذر (`runWithRequest`)
- `DUPLICATE` ← بيان موقف الترخيص للكود من الطرف الأول
- `HOLD_FOR_EVIDENCE` ← تعديل `scripts/generate-sbom.js` (+7/-1)

## 10. القرار المقترح
**MAIN_STRONGER**

## 11. أسباب القرار والأدلة
- الجوهر الأمني (دور runtime، سياق موقّع، عزل مستأجر) موجود على main.
- بند 193 CLOSED على main.
- يبقى فرق سكربت SBOM غير محسوم — لا يبرر الإبقاء على الفرع كاملًا (130 خلف).
- الأدلة مأخوذة من `git` على مرجع `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (blob/sha للملفات، أطوال الملفات، `git merge-base --is-ancestor`) ومن GitHub API لحالة PR والفحوص.

## 12. المراجع
- المراجع: OpsCore Harvest Agent — تدقيق git محلي + GitHub API.
- تاريخ الفحص: 2026-12-14 · المستودع: `mosamiryamany-hub/opscore-platform`.
