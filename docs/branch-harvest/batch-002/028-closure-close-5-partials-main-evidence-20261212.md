# [028] `closure/close-5-partials-main-evidence-20261212` — تقرير حصاد الدفعة الثانية

## 1. هوية الفرع
| بند | القيمة |
|---|---|
| الفرع | `closure/close-5-partials-main-evidence-20261212` |
| SHA | `(يُقرأ من ref الفرع)` |
| آخر commit |  |
| عدد commits أمام main | 3 |
| PR | #949 (closed, not merged) |
| CI على رأس الفرع | 22 checks, 0 failures, 1 skipped |

## 2. مرجعية المقارنة
- `main` = `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (لم يتحرك قبل الجولة ولا بعدها).

## 3. merge-base وahead/behind
- merge-base: ``
- ahead = **3** · behind = **102**

## 4. الـcommits والملفات المتغيرة
### commits
- (+3 commits: evidence doc + sync markdown projection)
### الملفات
- A docs/baseline/closure/ITEMS_59_60_66_67_74_MAIN_EVIDENCE_2026-12-12.md (+40/-0)
- M docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json (+74/-64)
- M docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md (+12/-12)

## 5. جرد الميزات والوظائف
- **إغلاق البنود 59,60,66,67,74** — `DUPLICATE`
- **تقرير الأدلة الخمسة مع أرقام تشغيل `48973437621`** — `UNIQUE_PARTIAL`

## 6. المقارنة التفصيلية مع main
| الميزة | التصنيف | الدليل |
|---|---|---|
| إغلاق البنود 59,60,66,67,74 | **DUPLICATE** | جميعها CLOSED على main عند `7124c79` (فحص صفوف السجل) |
| تقرير الأدلة الخمسة مع أرقام تشغيل `48973437621` | **UNIQUE_PARTIAL** | الملف غائب عن main (ONE-SIDE-ONLY) لكنه يحمل قيمًا تشغيلية قابلة لإعادة التحقق |

## 7. الاختبارات وCI والأدلة
- فحوص GitHub على `(يُقرأ من ref الفرع)`: 22 checks, 0 failures, 1 skipped
- لم يُشغَّل أي اختبار محلي على هذا الفرع في هذه الجولة (فحص git-local فقط، لا تنفيذ كود).
- لا يُعتبر وجود تقرير أو نجاح بناء دليلًا على اكتمال الميزة.

## 8. الفجوات والمخاطر والتبعيات
- نقل الوثيقة يحتاج PR توثيقي مستقل إن أراد المالك حفظ الأدلة.

## 9. التصنيف النهائي لكل ميزة
- `DUPLICATE` ← إغلاق البنود 59,60,66,67,74
- `UNIQUE_PARTIAL` ← تقرير الأدلة الخمسة مع أرقام تشغيل `48973437621`

## 10. القرار المقترح
**KEEP_EXTRACT**

## 11. أسباب القرار والأدلة
- حالة الإغلاق وصلت main بمسار آخر، لكن وثيقة الأدلة نفسها غير موجودة عليه.
- قيمتها أرشيفية/تحققية فقط، لا كود.
- الأدلة مأخوذة من `git` على مرجع `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (blob/sha للملفات، أطوال الملفات، `git merge-base --is-ancestor`) ومن GitHub API لحالة PR والفحوص.

## 12. المراجع
- المراجع: OpsCore Harvest Agent — تدقيق git محلي + GitHub API.
- تاريخ الفحص: 2026-12-14 · المستودع: `mosamiryamany-hub/opscore-platform`.
