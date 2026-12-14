# [040] `closure/items-80-89-91-current-main-revalidation-20261212` — تقرير حصاد الدفعة الثانية

## 1. هوية الفرع
| بند | القيمة |
|---|---|
| الفرع | `closure/items-80-89-91-current-main-revalidation-20261212` |
| SHA | `(يُقرأ من ref الفرع)` |
| آخر commit |  |
| عدد commits أمام main | 43 |
| PR | #987 (closed, not merged) |
| CI على رأس الفرع | 37 checks, 0 failures, 1 skipped |

## 2. مرجعية المقارنة
- `main` = `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (لم يتحرك قبل الجولة ولا بعدها).

## 3. merge-base وahead/behind
- merge-base: ``
- ahead = **43** · behind = **29**

## 4. الـcommits والملفات المتغيرة
### commits
- 7539e87 / 76b6fc5 / 111d22e test(closure): rebase current-main acceptance coverage (ثلاث نسخ)
- ed412c4 test(closure): use scoped bootstrap identity in disposable stack
- 9a3723f test(closure): carry corrected fault probes
- 3b28c6a test(closure): verify PostgreSQL connection exhaustion
- (+37 commit)
### الملفات
- M backend/docker-compose.self-hosted.yml (+4/-4)
- M backend/scripts/assert-compose-secret-boundary.js (+1/-1)
- M backend/scripts/bootstrap.js (+7/-2)
- M backend/src/server.js (+27/-3)
- A backend/test/closure-forty-item-coverage.test.js (+87/-0)
- M backend/test/self-hosted-compose-resolved-secret-boundary.test.js (+21/-7)
- M backend/test/self-hosted-compose-role-secret-isolation.test.js (+10/-0)
- M backend/test/self-hosted-local-acceptance-token-fp-key.test.js (+12/-1)
- A docs/baseline/closure/40_ITEM_TEST_MATRIX.md (+50/-0)
- M docs/self-hosted/RUNTIME_COMPOSE.md (+3/-1)
- M docs/self-hosted/env.self-hosted.example (+5/-0)
- M install.sh (+36/-2)
- M tests/backup-archive-acceptance.sh (+1/-0)
- M tests/disaster-recovery-operational-acceptance.sh (+2/-0)
- M tests/self-hosted-installer.test.sh (+16/-4)
- M tests/self-hosted-local-acceptance.sh (+305/-0)
- M tests/team1-concurrent-pg-dump-acceptance.sh (+1/-0)

## 5. جرد الميزات والوظائف
- **فرض `OPSC_TENANT_CONTEXT_HMAC_KEY` بـ`:?set` بدل قيمة افتراضية** — `DUPLICATE`
- **تسجيل فشل المصادقة برمز ثابت دون أسرار (`auth.login.failed`)** — `DUPLICATE`
- **`closure-forty-item-coverage.test.js` (87 سطرًا)** — `DUPLICATE`
- **توسيع `tests/self-hosted-local-acceptance.sh`** — `MAIN_STRONGER`
- **`backend/scripts/bootstrap.js` + سياق طلب صريح** — `PARTIAL_ON_MAIN`
- **`install.sh` (+36/-2) وتحديثات المستندات** — `HOLD_FOR_EVIDENCE`

## 6. المقارنة التفصيلية مع main
| الميزة | التصنيف | الدليل |
|---|---|---|
| فرض `OPSC_TENANT_CONTEXT_HMAC_KEY` بـ`:?set` بدل قيمة افتراضية | **DUPLICATE** | main `backend/docker-compose.self-hosted.yml`: مطابقتان للنمط `:?set OPSC_TENANT_CONTEXT_HMAC_KEY` |
| تسجيل فشل المصادقة برمز ثابت دون أسرار (`auth.login.failed`) | **DUPLICATE** | main `backend/src/server.js`: المطابقة موجودة |
| `closure-forty-item-coverage.test.js` (87 سطرًا) | **DUPLICATE** | الملف موجود على main (ON_MAIN) |
| توسيع `tests/self-hosted-local-acceptance.sh` | **MAIN_STRONGER** | main 729 سطرًا مقابل 697 على الفرع — نسخة main تحتوي أعطال item 89 كاملة |
| `backend/scripts/bootstrap.js` + سياق طلب صريح | **PARTIAL_ON_MAIN** | main يحمل 2 مطابقة لـ`runWithRequest` في مسار البذر؛ فرق الـbootstrap (+7/-2) يحتاج قراءة كاملة |
| `install.sh` (+36/-2) وتحديثات المستندات | **HOLD_FOR_EVIDENCE** | لم تُقارن نصيًا كاملة على `7124c79` |

## 7. الاختبارات وCI والأدلة
- فحوص GitHub على `(يُقرأ من ref الفرع)`: 37 checks, 0 failures, 1 skipped
- لم يُشغَّل أي اختبار محلي على هذا الفرع في هذه الجولة (فحص git-local فقط، لا تنفيذ كود).
- لا يُعتبر وجود تقرير أو نجاح بناء دليلًا على اكتمال الميزة.

## 8. الفجوات والمخاطر والتبعيات
- قراءة diff كاملة لـ`install.sh` و`bootstrap.js` قبل الحذف النهائي.

## 9. التصنيف النهائي لكل ميزة
- `DUPLICATE` ← فرض `OPSC_TENANT_CONTEXT_HMAC_KEY` بـ`:?set` بدل قيمة افتراضية
- `DUPLICATE` ← تسجيل فشل المصادقة برمز ثابت دون أسرار (`auth.login.failed`)
- `DUPLICATE` ← `closure-forty-item-coverage.test.js` (87 سطرًا)
- `MAIN_STRONGER` ← توسيع `tests/self-hosted-local-acceptance.sh`
- `PARTIAL_ON_MAIN` ← `backend/scripts/bootstrap.js` + سياق طلب صريح
- `HOLD_FOR_EVIDENCE` ← `install.sh` (+36/-2) وتحديثات المستندات

## 10. القرار المقترح
**MAIN_STRONGER**

## 11. أسباب القرار والأدلة
- 11 من 17 ملفًا مطابق على main، والبندات 80/89/91/92 CLOSED عليه.
- main أطول في ملف القبول الحاكم (729 > 697).
- 43 كوميت معاد التأسيس؛ قيمة المتبقي غير مثبتة.
- الأدلة مأخوذة من `git` على مرجع `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (blob/sha للملفات، أطوال الملفات، `git merge-base --is-ancestor`) ومن GitHub API لحالة PR والفحوص.

## 12. المراجع
- المراجع: OpsCore Harvest Agent — تدقيق git محلي + GitHub API.
- تاريخ الفحص: 2026-12-14 · المستودع: `mosamiryamany-hub/opscore-platform`.
