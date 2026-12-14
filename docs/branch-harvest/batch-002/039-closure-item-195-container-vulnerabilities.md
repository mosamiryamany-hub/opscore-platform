# [039] `closure/item-195-container-vulnerabilities` — تقرير حصاد الدفعة الثانية

## 1. هوية الفرع
| بند | القيمة |
|---|---|
| الفرع | `closure/item-195-container-vulnerabilities` |
| SHA | `(يُقرأ من ref الفرع)` |
| آخر commit |  |
| عدد commits أمام main | 4 |
| PR | #915 (closed, not merged) |
| CI على رأس الفرع | 33 checks, 0 failures, 1 skipped |

## 2. مرجعية المقارنة
- `main` = `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (لم يتحرك قبل الجولة ولا بعدها).

## 3. merge-base وahead/behind
- merge-base: ``
- ahead = **4** · behind = **127**

## 4. الـcommits والملفات المتغيرة
### commits
- a6b4d56 fix(container): drop the unused npm CLI from the runtime image
- 006beb4 fix(container): remove every package manager from the runtime image
- 3f262c8 fix(container): purge the download tooling from the backup image
- f17a149 docs(security): register the five unfixed base-image HIGH findings
### الملفات
- M .github/workflows/container-vulnerability-scan.yml (+15/-2)
- M backend/docker/Dockerfile (+23/-10)
- M ops/security/container-vuln-exceptions.json (+61/-1)

## 5. جرد الميزات والوظائف
- **حذف مديري الحزم من صورة runtime مع تحقق `NO_PACKAGE_MANAGER_IN_RUNTIME`** — `DUPLICATE`
- **تصنيف HIGH إلى `highWithFix`/`highWithoutFix`/`highBlocking`** — `DUPLICATE`
- **سجل استثناءات HIGH بتاريخ انتهاء** — `DUPLICATE`

## 6. المقارنة التفصيلية مع main
| الميزة | التصنيف | الدليل |
|---|---|---|
| حذف مديري الحزم من صورة runtime مع تحقق `NO_PACKAGE_MANAGER_IN_RUNTIME` | **DUPLICATE** | main `backend/docker/Dockerfile`: المطابقة موجودة؛ وكل الملفات الثلاثة مطابقة (SAME) |
| تصنيف HIGH إلى `highWithFix`/`highWithoutFix`/`highBlocking` | **DUPLICATE** | main يحمل المنطق (6 مطابقات) |
| سجل استثناءات HIGH بتاريخ انتهاء | **DUPLICATE** | `ops/security/container-vuln-exceptions.json` مطابق على main |

## 7. الاختبارات وCI والأدلة
- فحوص GitHub على `(يُقرأ من ref الفرع)`: 33 checks, 0 failures, 1 skipped
- لم يُشغَّل أي اختبار محلي على هذا الفرع في هذه الجولة (فحص git-local فقط، لا تنفيذ كود).
- لا يُعتبر وجود تقرير أو نجاح بناء دليلًا على اكتمال الميزة.

## 8. الفجوات والمخاطر والتبعيات
- لا شيء.

## 9. التصنيف النهائي لكل ميزة
- `DUPLICATE` ← حذف مديري الحزم من صورة runtime مع تحقق `NO_PACKAGE_MANAGER_IN_RUNTIME`
- `DUPLICATE` ← تصنيف HIGH إلى `highWithFix`/`highWithoutFix`/`highBlocking`
- `DUPLICATE` ← سجل استثناءات HIGH بتاريخ انتهاء

## 10. القرار المقترح
**DELETE_CANDIDATE**

## 11. أسباب القرار والأدلة
- الملفات الثلاثة مطابقة بايت-ببايت على main.
- البند 195 CLOSED على main.
- 4 كوميتات ظهرت كغير مُنتقاة في `git cherry` لكن محتواها وصل عبر squash.
- الأدلة مأخوذة من `git` على مرجع `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (blob/sha للملفات، أطوال الملفات، `git merge-base --is-ancestor`) ومن GitHub API لحالة PR والفحوص.

## 12. المراجع
- المراجع: OpsCore Harvest Agent — تدقيق git محلي + GitHub API.
- تاريخ الفحص: 2026-12-14 · المستودع: `mosamiryamany-hub/opscore-platform`.
