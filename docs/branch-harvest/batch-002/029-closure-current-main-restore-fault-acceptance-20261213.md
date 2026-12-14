# [029] `closure/current-main-restore-fault-acceptance-20261213` — تقرير حصاد الدفعة الثانية

## 1. هوية الفرع
| بند | القيمة |
|---|---|
| الفرع | `closure/current-main-restore-fault-acceptance-20261213` |
| SHA | `(يُقرأ من ref الفرع)` |
| آخر commit |  |
| عدد commits أمام main | 5 |
| PR | #988 (closed, not merged) |
| CI على رأس الفرع | 4 checks, 1 neutral, 0 failures |

## 2. مرجعية المقارنة
- `main` = `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (لم يتحرك قبل الجولة ولا بعدها).

## 3. merge-base وahead/behind
- merge-base: ``
- ahead = **5** · behind = **44**

## 4. الـcommits والملفات المتغيرة
### commits
- (+5 commits: corrected fault probes carried into consolidated acceptance)
### الملفات
- M tests/backup-archive-acceptance.sh (+1/-0)
- M tests/self-hosted-local-acceptance.sh (+217/-0)
- M tests/team1-concurrent-pg-dump-acceptance.sh (+1/-0)

## 5. جرد الميزات والوظائف
- **مصفوفة أعطال item 89: ENOSPC على tmpfs 1MiB، فشل DNS، انقطاع قاعدة البيانات** — `MAIN_STRONGER`
- **ملفا القبول الآخران** — `DUPLICATE`

## 6. المقارنة التفصيلية مع main
| الميزة | التصنيف | الدليل |
|---|---|---|
| مصفوفة أعطال item 89: ENOSPC على tmpfs 1MiB، فشل DNS، انقطاع قاعدة البيانات | **MAIN_STRONGER** | على main الملف 729 سطرًا مقابل 609 على الفرع، ويحتوي 11 مطابقة لـ`item 89`/`ENOSPC` |
| ملفا القبول الآخران | **DUPLICATE** | مطابقان على main (SAME) |

## 7. الاختبارات وCI والأدلة
- فحوص GitHub على `(يُقرأ من ref الفرع)`: 4 checks, 1 neutral, 0 failures
- لم يُشغَّل أي اختبار محلي على هذا الفرع في هذه الجولة (فحص git-local فقط، لا تنفيذ كود).
- لا يُعتبر وجود تقرير أو نجاح بناء دليلًا على اكتمال الميزة.

## 8. الفجوات والمخاطر والتبعيات
- لا شيء مثبت.

## 9. التصنيف النهائي لكل ميزة
- `MAIN_STRONGER` ← مصفوفة أعطال item 89: ENOSPC على tmpfs 1MiB، فشل DNS، انقطاع قاعدة البيانات
- `DUPLICATE` ← ملفا القبول الآخران

## 10. القرار المقترح
**DELETE_CANDIDATE**

## 11. أسباب القرار والأدلة
- main أطول وأكمل في نفس المصفوفة (729 مقابل 609 سطرًا).
- لا دليل فريد خارج ما سبق نقله.
- الأدلة مأخوذة من `git` على مرجع `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (blob/sha للملفات، أطوال الملفات، `git merge-base --is-ancestor`) ومن GitHub API لحالة PR والفحوص.

## 12. المراجع
- المراجع: OpsCore Harvest Agent — تدقيق git محلي + GitHub API.
- تاريخ الفحص: 2026-12-14 · المستودع: `mosamiryamany-hub/opscore-platform`.
