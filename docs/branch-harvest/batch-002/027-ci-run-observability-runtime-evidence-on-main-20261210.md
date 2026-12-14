# [027] `ci/run-observability-runtime-evidence-on-main-20261210` — تقرير حصاد الدفعة الثانية

## 1. هوية الفرع
| بند | القيمة |
|---|---|
| الفرع | `ci/run-observability-runtime-evidence-on-main-20261210` |
| SHA | `efd81e19a34af7bf87be3ea4a5f32d2f67d078c3` |
| آخر commit | 2026-12-10 16:46:00Z |
| عدد commits أمام main | 1 |
| PR | #830 (closed, not merged) |
| CI على رأس الفرع | 24 checks, 0 failures, 1 skipped |

## 2. مرجعية المقارنة
- `main` = `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (لم يتحرك قبل الجولة ولا بعدها).

## 3. merge-base وahead/behind
- merge-base: `272ec40dc95b2138c6abe1df27a73d0f1426ae4b`
- ahead = **1** · behind = **186**

## 4. الـcommits والملفات المتغيرة
### commits
- efd81e1 ci(observability): run runtime evidence on main changes
### الملفات
- M .github/workflows/opscore-observability-runtime-evidence.yml (+8/-0)

## 5. جرد الميزات والوظائف
- **نفس كتلة push/main بصياغة commit ثانية** — `DUPLICATE`

## 6. المقارنة التفصيلية مع main
| الميزة | التصنيف | الدليل |
|---|---|---|
| نفس كتلة push/main بصياغة commit ثانية | **DUPLICATE** | main الأسطر 8–18 تحتوي الكتلة؛ الفرعان 026 و027 يكررانها |

## 7. الاختبارات وCI والأدلة
- فحوص GitHub على `efd81e19a34af7bf87be3ea4a5f32d2f67d078c3`: 24 checks, 0 failures, 1 skipped
- لم يُشغَّل أي اختبار محلي على هذا الفرع في هذه الجولة (فحص git-local فقط، لا تنفيذ كود).
- لا يُعتبر وجود تقرير أو نجاح بناء دليلًا على اكتمال الميزة.

## 8. الفجوات والمخاطر والتبعيات
- لا شيء.

## 9. التصنيف النهائي لكل ميزة
- `DUPLICATE` ← نفس كتلة push/main بصياغة commit ثانية

## 10. القرار المقترح
**DELETE_CANDIDATE**

## 11. أسباب القرار والأدلة
- مكرر حرفيًا مع 026 ومع main.
- لا قيمة إضافية.
- الأدلة مأخوذة من `git` على مرجع `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (blob/sha للملفات، أطوال الملفات، `git merge-base --is-ancestor`) ومن GitHub API لحالة PR والفحوص.

## 12. المراجع
- المراجع: OpsCore Harvest Agent — تدقيق git محلي + GitHub API.
- تاريخ الفحص: 2026-12-14 · المستودع: `mosamiryamany-hub/opscore-platform`.
