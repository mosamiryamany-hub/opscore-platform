# [025] `ci/mobile-mainline-platform-builds-20261214` — تقرير حصاد الدفعة الثانية

## 1. هوية الفرع
| بند | القيمة |
|---|---|
| الفرع | `ci/mobile-mainline-platform-builds-20261214` |
| SHA | `a677cd9b9bba45352d7db01ea9eed58db352a088` |
| آخر commit | 2026-12-14 14:36:31Z |
| عدد commits أمام main | 19 |
| PR | #1032 (OPEN) |
| CI على رأس الفرع | 29 checks, 0 failures, 1 skipped |

## 2. مرجعية المقارنة
- `main` = `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (لم يتحرك قبل الجولة ولا بعدها).

## 3. merge-base وahead/behind
- merge-base: `7a9300d9a62694da31d107444065bf4f776881b0`
- ahead = **19** · behind = **2**

## 4. الـcommits والملفات المتغيرة
### commits
- a677cd9 fix(ios): detect partial Expo Network patch fragments fail-closed
- 3e037dd test(ios): run Expo Network concurrency patch regression suite
- acb1fd3 fix(ios): register guarded ExpoModulesJSI Swift concurrency patch
- 9e4d9ab ci: rebase Android and iOS mainline build workflows
- (+15 commit by iOS/SBOM toolchain)
### الملفات
- M .github/workflows/mobile-android-commercial-release.yml (+4/-2)
- A .github/workflows/mobile-ios-archive-validation.yml (+149/-0)
- M docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json (+5/-5)
- M docs/sbom/opscore-v0.11.62.cyclonedx.json (+1/-1)
- M mobile/package.json (+3/-2)
- A mobile/scripts/patch-expo-modules-jsi.js (+266/-0)
- A mobile/scripts/patch-expo-modules-jsi.test.js (+100/-0)
- A mobile/scripts/patch-expo-network.test.js (+148/-0)

## 5. جرد الميزات والوظائف
- **حزمة تصحيح ExpoModulesJSI لـSwift 6 concurrency (سكربت + 100 سطر اختبار)** — `UNIQUE_COMPLETE`
- **workflow تحقق أرشيف iOS غير موقّع (macos-26، Xcode 26.2/Swift 6.2)** — `UNIQUE_COMPLETE`
- **تشغيل بناء Android التجاري على push إلى main** — `UNIQUE_COMPLETE`
- **ربط `postinstall` بسكربت التصحيح** — `UNIQUE_COMPLETE`
- **`patch-expo-network.test.js` بلا سكربت `patch-expo-network.js` مرافق** — `UNIQUE_PARTIAL`

## 6. المقارنة التفصيلية مع main
| الميزة | التصنيف | الدليل |
|---|---|---|
| حزمة تصحيح ExpoModulesJSI لـSwift 6 concurrency (سكربت + 100 سطر اختبار) | **UNIQUE_COMPLETE** | `mobile/scripts/patch-expo-modules-jsi.js` و`.test.js` غائبان عن main (ABSENT) وموجودان على الفرع |
| workflow تحقق أرشيف iOS غير موقّع (macos-26، Xcode 26.2/Swift 6.2) | **UNIQUE_COMPLETE** | `.github/workflows/mobile-ios-archive-validation.yml` (149 سطرًا) غائب عن main |
| تشغيل بناء Android التجاري على push إلى main | **UNIQUE_COMPLETE** | تعديل شرط `candidate-validation` ليغطي push/main — غير موجود على main |
| ربط `postinstall` بسكربت التصحيح | **UNIQUE_COMPLETE** | `mobile/package.json` سطر 14 على الفرع: `"postinstall": "node scripts/patch-expo-modules-jsi.js"`؛ main بلا أي ذكر لـpatch-expo |
| `patch-expo-network.test.js` بلا سكربت `patch-expo-network.js` مرافق | **UNIQUE_PARTIAL** | الاختبار موجود (148 سطرًا) لكن ملف السكربت غائب عن الفرع نفسه — اختبار يتيم |

## 7. الاختبارات وCI والأدلة
- فحوص GitHub على `a677cd9b9bba45352d7db01ea9eed58db352a088`: 29 checks, 0 failures, 1 skipped
- لم يُشغَّل أي اختبار محلي على هذا الفرع في هذه الجولة (فحص git-local فقط، لا تنفيذ كود).
- لا يُعتبر وجود تقرير أو نجاح بناء دليلًا على اكتمال الميزة.

## 8. الفجوات والمخاطر والتبعيات
- `patch-expo-network.test.js` يحتاج السكربت المرافق أو يُحذف الاختبار.
- لا إثبات أرشفة فعلية على macOS runner داخل هذه الجولة.

## 9. التصنيف النهائي لكل ميزة
- `UNIQUE_COMPLETE` ← حزمة تصحيح ExpoModulesJSI لـSwift 6 concurrency (سكربت + 100 سطر اختبار)
- `UNIQUE_COMPLETE` ← workflow تحقق أرشيف iOS غير موقّع (macos-26، Xcode 26.2/Swift 6.2)
- `UNIQUE_COMPLETE` ← تشغيل بناء Android التجاري على push إلى main
- `UNIQUE_COMPLETE` ← ربط `postinstall` بسكربت التصحيح
- `UNIQUE_PARTIAL` ← `patch-expo-network.test.js` بلا سكربت `patch-expo-network.js` مرافق

## 10. القرار المقترح
**KEEP_EXTRACT**

## 11. أسباب القرار والأدلة
- ميزة iOS حقيقية وفريدة ومصحوبة باختبارات (266+100 سطر).
- PR #1032 مفتوح و29 فحصًا بلا فشل.
- لا يجوز الحذف قبل نقل قدرة بناء/أرشفة iOS إلى main.
- الأدلة مأخوذة من `git` على مرجع `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (blob/sha للملفات، أطوال الملفات، `git merge-base --is-ancestor`) ومن GitHub API لحالة PR والفحوص.

## 12. المراجع
- المراجع: OpsCore Harvest Agent — تدقيق git محلي + GitHub API.
- تاريخ الفحص: 2026-12-14 · المستودع: `mosamiryamany-hub/opscore-platform`.
