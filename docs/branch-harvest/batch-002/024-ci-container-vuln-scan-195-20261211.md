# [024] `ci/container-vuln-scan-195-20261211` — تقرير حصاد الدفعة الثانية

## 1. هوية الفرع
| بند | القيمة |
|---|---|
| الفرع | `ci/container-vuln-scan-195-20261211` |
| SHA | `e369954dfec2f9969beb718d5cf2368d3e7dda12` |
| آخر commit | 2026-12-11 15:11:42Z |
| عدد commits أمام main | 4 |
| PR | #894 (closed, not merged) |
| CI على رأس الفرع | 24 checks, 0 failures, 1 skipped |

## 2. مرجعية المقارنة
- `main` = `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (لم يتحرك قبل الجولة ولا بعدها).

## 3. merge-base وahead/behind
- merge-base: `8572386ceca4420bfe825c8ab5b5bbc904539b05`
- ahead = **4** · behind = **140**

## 4. الـcommits والملفات المتغيرة
### commits
- e369954 Merge branch 'main'
- aa0a487 fix(ci): correct strict CVE and expiry validation regex
- c6f1e05 security: record expiring container scan exceptions
- a836216 ci(security): add container image vulnerability scanning
### الملفات
- A .github/workflows/container-vulnerability-scan.yml (+151/-0)
- A ops/security/container-vuln-exceptions.json (+25/-0)

## 5. جرد الميزات والوظائف
- **workflow فحص ثغرات صور الحاويات (trivy)** — `MAIN_STRONGER`
- **سجل استثناءات CVE بتاريخ انتهاء** — `MAIN_STRONGER`

## 6. المقارنة التفصيلية مع main
| الميزة | التصنيف | الدليل |
|---|---|---|
| workflow فحص ثغرات صور الحاويات (trivy) | **MAIN_STRONGER** | على main الملف 164 سطرًا ويحتوي منطق `highBlocking`/`highWithoutFix` (6 مطابقات) الغائب عن نسخة الفرع (151 سطرًا) |
| سجل استثناءات CVE بتاريخ انتهاء | **MAIN_STRONGER** | main يحمل الملف بإصدار 61 إضافة لاحقة عبر #915 (بند 195) |

## 7. الاختبارات وCI والأدلة
- فحوص GitHub على `e369954dfec2f9969beb718d5cf2368d3e7dda12`: 24 checks, 0 failures, 1 skipped
- لم يُشغَّل أي اختبار محلي على هذا الفرع في هذه الجولة (فحص git-local فقط، لا تنفيذ كود).
- لا يُعتبر وجود تقرير أو نجاح بناء دليلًا على اكتمال الميزة.

## 8. الفجوات والمخاطر والتبعيات
- لا شيء متبقٍ وظيفيًا.

## 9. التصنيف النهائي لكل ميزة
- `MAIN_STRONGER` ← workflow فحص ثغرات صور الحاويات (trivy)
- `MAIN_STRONGER` ← سجل استثناءات CVE بتاريخ انتهاء

## 10. القرار المقترح
**DELETE_CANDIDATE**

## 11. أسباب القرار والأدلة
- الملفان موجودان على main بإصدار أقوى (164 سطرًا مقابل 151).
- لا اختبار أو دليل فريد.
- PR #894 مغلق غير مدموج.
- الأدلة مأخوذة من `git` على مرجع `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (blob/sha للملفات، أطوال الملفات، `git merge-base --is-ancestor`) ومن GitHub API لحالة PR والفحوص.

## 12. المراجع
- المراجع: OpsCore Harvest Agent — تدقيق git محلي + GitHub API.
- تاريخ الفحص: 2026-12-14 · المستودع: `mosamiryamany-hub/opscore-platform`.
