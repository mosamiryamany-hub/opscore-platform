# [037] `closure/item-109-111-external-map-default` — تقرير حصاد الدفعة الثانية

## 1. هوية الفرع
| بند | القيمة |
|---|---|
| الفرع | `closure/item-109-111-external-map-default` |
| SHA | `(يُقرأ من ref الفرع)` |
| آخر commit |  |
| عدد commits أمام main | 1 |
| PR | #920 (closed, not merged) |
| CI على رأس الفرع | 37 checks, 0 failures, 1 skipped |

## 2. مرجعية المقارنة
- `main` = `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (لم يتحرك قبل الجولة ولا بعدها).

## 3. merge-base وahead/behind
- merge-base: ``
- ahead = **1** · behind = **124**

## 4. الـcommits والملفات المتغيرة
### commits
- eccd3a8 feat(map): dispatcher map makes no third-party request unless deployment opts in
### الملفات
- M .github/workflows/digital-twin-postgres-live.yml (+4/-0)
- M backend/scripts/pwa-map-browser-audit.js (+12/-1)
- M backend/src/server.js (+20/-1)
- M backend/test/postgres-commercial-acceptance-http.test.js (+8/-0)
- A backend/test/section6_item109_111_external_map_default.test.js (+61/-0)
- M backend/web/dispatcher-map.html (+6/-4)
- M backend/web/dispatcher-map.js (+30/-1)

## 5. جرد الميزات والوظائف
- **بوابة خادم تمنع أي أصل خرائط خارجي افتراضيًا (`externalDispatcherMapAssetsEnabled`)** — `PARTIAL_ON_MAIN`
- **علامة `data-external-assets` على مستوى HTML** — `DUPLICATE`
- **علامة/منطق نفس المتغير في `backend/web/dispatcher-map.js`** — `PARTIAL_ON_MAIN`
- **اختبار `section6_item109_111_external_map_default.test.js`** — `DUPLICATE`
- **إعادة كتابة تحقق `pwa-map-browser-audit.js` ليعدّ كل طلب خارجي** — `HOLD_FOR_EVIDENCE`

## 6. المقارنة التفصيلية مع main
| الميزة | التصنيف | الدليل |
|---|---|---|
| بوابة خادم تمنع أي أصل خرائط خارجي افتراضيًا (`externalDispatcherMapAssetsEnabled`) | **PARTIAL_ON_MAIN** | main يحتوي 3 مطابقات في `backend/src/server.js` — البوابة موجودة |
| علامة `data-external-assets` على مستوى HTML | **DUPLICATE** | main `backend/web/dispatcher-map.html`: مطابقتان |
| علامة/منطق نفس المتغير في `backend/web/dispatcher-map.js` | **PARTIAL_ON_MAIN** | `git grep data-external-assets` على main لهذا الملف = 0 مطابقة، والفرع يضيف 30 سطرًا |
| اختبار `section6_item109_111_external_map_default.test.js` | **DUPLICATE** | الملف موجود على main (ON_MAIN) |
| إعادة كتابة تحقق `pwa-map-browser-audit.js` ليعدّ كل طلب خارجي | **HOLD_FOR_EVIDENCE** | main لا يحتوي الصيغة القديمة ("MapLibre dependency is exact-version pinned")، ويلزم مقارنة نصية كاملة لتحديد أي النسختين أ قوى |

## 7. الاختبارات وCI والأدلة
- فحوص GitHub على `(يُقرأ من ref الفرع)`: 37 checks, 0 failures, 1 skipped
- لم يُشغَّل أي اختبار محلي على هذا الفرع في هذه الجولة (فحص git-local فقط، لا تنفيذ كود).
- لا يُعتبر وجود تقرير أو نجاح بناء دليلًا على اكتمال الميزة.

## 8. الفجوات والمخاطر والتبعيات
- قراءة diff كامل لملفَي `dispatcher-map.js` و`pwa-map-browser-audit.js` بين الفرع وmain.

## 9. التصنيف النهائي لكل ميزة
- `PARTIAL_ON_MAIN` ← بوابة خادم تمنع أي أصل خرائط خارجي افتراضيًا (`externalDispatcherMapAssetsEnabled`)
- `DUPLICATE` ← علامة `data-external-assets` على مستوى HTML
- `PARTIAL_ON_MAIN` ← علامة/منطق نفس المتغير في `backend/web/dispatcher-map.js`
- `DUPLICATE` ← اختبار `section6_item109_111_external_map_default.test.js`
- `HOLD_FOR_EVIDENCE` ← إعادة كتابة تحقق `pwa-map-browser-audit.js` ليعدّ كل طلب خارجي

## 10. القرار المقترح
**HOLD_FOR_EVIDENCE**

## 11. أسباب القرار والأدلة
- البنود 109/111 CLOSED على main، والبوابة الخادمية موجودة.
- يبقى فرق واحد غير محسوم في `dispatcher-map.js` وملف التدقيق.
- الأدلة مأخوذة من `git` على مرجع `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (blob/sha للملفات، أطوال الملفات، `git merge-base --is-ancestor`) ومن GitHub API لحالة PR والفحوص.

## 12. المراجع
- المراجع: OpsCore Harvest Agent — تدقيق git محلي + GitHub API.
- تاريخ الفحص: 2026-12-14 · المستودع: `mosamiryamany-hub/opscore-platform`.
