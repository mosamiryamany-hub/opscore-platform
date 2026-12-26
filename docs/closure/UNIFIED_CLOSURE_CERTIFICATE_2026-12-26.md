# شهادة الإغلاق الموحدة — OpsCore Platform (v0.1.18)

- التاريخ: 2026-12-26
- `main` بعد الدمج: `4d2ec0a519e488ebfe9cddcb9fc5d93f7c67df58`
- `main` قبل الدمج: `bc73eb02d80d10961ee2d1d2048827cccba0fd8e`
- PR المدموج: #1282 «chore(mobile): prepare v0.1.18 commercial certification» — رأس `1a8b6703edaa60f891ccd029ceb79ce0816260d9`، دُمج عبر API (merged=true).
- شجرة الالتزام المدموج مطابقة لشجرة رأس PR (merge commit بلا تغيير محتوى).
- الحكم: **OPEN — NOT CLOSED** (أسباب الإبقاء في نهاية الوثيقة).

## 1. حالة PR #1282 والدمج

| البند | القيمة |
| --- | --- |
| الفحوص المطلوبة بالاسم | `verify` success · `vercel-contract-verify` success · `isolated-postgres-rls-and-http-acceptance` success |
| فحوص غير ناجحة | لا يوجد (0 failure) |
| `ios-unsigned-archive` على رأس PR | success (run 51955917751) |
| حالة الدمج | `mergeable_state=clean` → دُمج، SHA الدمج `4d2ec0a519e488ebfe9cddcb9fc5d93f7c67df58` |

## 2. تشغيلات `main` على SHA الدمج `4d2ec0a519e488ebfe9cddcb9fc5d93f7c67df58`

| التشغيل | الحالة | الأثر |
| --- | --- | --- |
| OpsCore CI · 51958558093 | success | `team1-db-contract-51958558093`، `signed-tenant-postgres-18-ci-coverage-51958558093`، `opscore-secret-canary-…-4d2ec0a519e488ebfe9cddcb9fc5d93f7c67df58` |
| OpsCore secure release · 51958557902 | success | `opscore-release-51958557902` (19,134,170 بايت، digest `sha256:7bafc81dc0599b3…`) — أرشيف + SBOM + توقيع Cosign keyless (الخطوات: Build buyer release archive، Verify archive signature) |
| CodeQL · 51958557934 | success | 3 تقارير SARIF |
| Closure Security and Observability Gates · 51958557882 | success | — |
| Disaster Recovery Operational Acceptance · 51958557906 | success | `opscore-disaster-recovery-acceptance-51958557906-…` (4,172 بايت) |
| Observability Runtime Evidence · 51958557886 | success | load/chaos/dashboard artifacts |
| Android Commercial Release (candidate validation) · 51958557878 | success | `opscore-android-ci-test-51958557878-…` (167,610,971 بايت) — **شهادة اختبار مؤقتة فقط، ليست توقيعًا تجاريًا** |
| Android Preview APK · 51958557883 | success | `opscore-mobile-android-preview` (66,397,262 بايت) |
| Push on main · 51958556954 | success | — |
| vercel-deploy · 51958558119 | success | لم يُعَد التحقق من `sourceCommit` للنشر الحي في هذه الجلسة |
| iOS Native Archive Validation · 51958557942 | in_progress عند كتابة الشهادة | أثر `opscore-ios-dependency-audit-…` فقط حتى الآن |

## 3. تطبيق Android (هندسيًا)

- الإصدار: 0.1.18، `versionCode` 10018 (من PR #1282).
- بناء الإصدار (variants release) نجح في وضع التحقق: APK + AAB موقّعان بشهادة اختبار مؤقتة، مع تحقق `apksigner`/`jarsigner` وبصمة `ANDROID_TEST_CERT_SHA256`.
- أثر PR بـ SHA `1a8b6703edaa60f891ccd029ceb79ce0816260d9`: `opscore-android-ci-test-51955917794-…` (167,610,968 بايت) و`opscore-mobile-android-preview` (66,397,287 بايت).
- **التوقيع التجاري: BLOCKED_OWNER** — لا توجد في المستودع/البيئة `ANDROID_RELEASE_CERT_SHA256` (متغير) ولا أسرار `ANDROID_RELEASE_KEYSTORE_BASE64` / `ANDROID_RELEASE_STORE_PASSWORD` / `ANDROID_RELEASE_KEY_ALIAS` / `ANDROID_RELEASE_KEY_PASSWORD` داخل بيئة `android-production` (البيئة بلا أسرار مسجّلة). لذلك لم تُنشأ وسم `opscore-mobile-v0.1.18` ولم تُنتج حزمة موقّعة تجاريًا.
- اختبار التثبيت/التحديث على جهاز فعلي: تم سابقًا على APK من تنزيلك؛ لم يُعَد في هذه الجلسة.

## 4. تطبيق iOS (هندسيًا)

- أرشيف غير موقّع: `success` على رأس PR — أثر `opscore-ios-unsigned-archive-51955917751-…` (30,671,687 بايت) على macOS 26 / Xcode 26.4.1 / Swift 6.3، مع تدقيق اعتماديات.
- تشغيل `main` (51958557942) كان `in_progress` لحظة كتابة الشهادة.
- توقيع التوزيع (شهادة + provisioning profile): **BLOCKED_OWNER** — بيئة `ios-distribution` بلا أسرار.
- اختبار على جهاز iPhone فعلي: **NOT_PERFORMED**.

## 5. الأقسام المغلقة (بحسب البيان الرسمي، ولا تُعاد فتحها بلا دليل تراجع)

Production Core · الخرائط · SonarCloud · عزل المستأجرين والمسارات 68/68 · PITR وB2 والاستعادة · Release Attestation وCosign.

## 6. مسؤولية العميل (خارج عوائق الإغلاق الهندسي)

- حسابات Google Play وApple Developer.
- التوقيع التجاري النهائي وشهادات توزيع المتاجر (keystore/شهادة Android، شهادة iOS وprofile).
- رفع التطبيقات ونشرها على المتاجر.
- التراخيص التجارية للخرائط والاتصالات والمكونات الخارجية.
- المراجعة القانونية النهائية للتراخيص.

## 7. قسم Auth0 / OTP / تسجيل الدخول (خارج نطاق بيان v0.1.18، ما زال مفتوحًا)

- آخر حالة موثقة: سلسلة ترحيلات فرع القبول `sweet-union-58466913` / `br-floral-leaf-bbevec0i` توقفت عند `059_runtime_system_table_policy_and_privilege_alignment.sql` بخطأ `42501: permission denied for table users` بعد تطبيق 057 و058 (سجل migrations = 058).
- PR #1258 لم يُدمج. إثبات إرسال OTP حقيقي ودورة الجلسة على Production: لم يتحقق.

## 8. أسباب الحكم OPEN — NOT CLOSED

1. تشغيل iOS على `main` (51958557942) لم يكتمل بعد لحظة إصدار الشهادة.
2. اختبار iOS على جهاز iPhone فعلي لم يُجرَ.
3. البناء الموقّع تجاريًا لـ Android وiOS محجوب بأسرار المالك (keystore/شهادات/متغير البصمة).
4. شهادة الإغلاق هذه لم تُدمج بعد في `main` (PR مستقل، فحوصه جارية).
5. قسم Auth0/OTP لم يُغلق.
