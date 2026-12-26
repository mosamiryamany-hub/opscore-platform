# شهادة الإغلاق الموحدة — OpsCore Platform (v0.1.18)

- التاريخ: 2026-12-26
- `main` بعد الدمج: `4d2ec0a519e488ebfe9cddcb9fc5d93f7c67df58`
- `main` قبل الدمج: `bc73eb02d80d10961ee2d1d2048827cccba0fd8e`
- PR المدموج: #1282 «chore(mobile): prepare v0.1.18 commercial certification» — رأس `1a8b6703edaa60f891ccd029ceb79ce0816260d9`، دُمج عبر API (merged=true).
- شجرة الالتزام المدموج مطابقة لشجرة رأس PR (merge commit بلا تغيير محتوى).
- الحكم: **OPEN — NOT CLOSED** (أسباب الإبقاء في القسم 12).
- تحديث 2026-12-26 (لاحق): القسم 9‑12 يضيف نتيجة فحص المصادقة الحية وتشغيلات `main` على `7499c15d48f8e1c3ec71ece88b5c8c71c261d6ae`.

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


## 9. مصادقة «بريد إلكتروني + كلمة مرور فقط» — فحص حي على الإنتاج (2026-12-26)

| الفحص الحي | النتيجة |
| --- | --- |
| `GET /api/health` | 200، `ok=true`، `status=healthy`، engine=postgres، v0.11.62 |
| `GET /api/v1/auth/oidc/config` | 200، `{"enabled":false,"reason":"AUTH_MODE_OIDC_REQUIRED"}` |
| `GET /api/v1/auth/otp/config` | 200، `{"enabled":false,"mode":"local","reason":"EMAIL_PASSWORD_ONLY_AUTH"}` |
| `GET /api/v1/auth/oidc/start` | 400 `AUTH_MODE_OIDC_REQUIRED` (OIDC غير مفعّل) |
| `POST /api/v1/auth/otp/request` و`/otp/verify` | **410 `OTP_LOGIN_DISABLED`** — «Use email and password to sign in.» |
| `POST /api/v1/auth/login` ببيانات خاطئة | 401 `INVALID_CREDENTIALS` بلا أي Set-Cookie |
| `POST /api/v1/auth/login` بجسم `{}` | 401 `INVALID_CREDENTIALS` |
| `GET /api/v1/me` و`/api/v1/auth/session` بلا جلسة | 401 `UNAUTHENTICATED` |
| `/api/v1/auth/register` · `signup` · `providers` · `forgot-password` · `account-request` بلا جلسة | 401 `UNAUTHENTICATED` (لا إنشاء حساب عام) |
| صفحة `/control-plane.html` الحية (9,277 بايت) | لا تظهر أي من: google/apple/facebook/microsoft/github/otp/oidc/auth0/passkey؛ الكلمة الوحيدة المرتبطة بالدخول هي `password` (6 مرات) |
| `/login` | 307 → `/control-plane.html` |

كود `main` عند `7499c15…`: `backend/src/server.js:2521` يعيد `{ enabled:false, mode:'local', reason:'EMAIL_PASSWORD_ONLY_AUTH' }`؛ توجد `backend/test/password-only-auth-policy.test.js` و`backend/docs/EMAIL_OTP_LOGIN.md` (يوثّق 410 لطلب/تحقق OTP).

اختبارات المصادقة على شجرة `main` هذه الجلسة (`keycloak-login-contract` · `owner-approval-login` · `session-token-parse` · `password-hash-algorithm` · `request-vercel-trusted-oidc` · `oidc_verifier_1161`): **39 نجاح، 0 فشل**.

**ما لم يُثبت:** تسجيل دخول ناجح بحساب حقيقي على الإنتاج (يحتاج كلمة مرور حسابك)، ودورة تجديد/إنهاء الجلسة لمستأجرين — تحتاج حسابين فعليين.

### PR #1260 وترحيلات Auth0 القديمة

- PR #1260 «fix(auth): enforce email-password-only sign-in» ما زال مفتوحًا (`state=open`, `merged=false`, `mergeable_state=dirty`)؛ رأس `bb963020f532` فحوصه حمراء (`verify` و`vercel-contract-verify` و`vercel-source-verify` failure). **محتواه مطبَّق فعليًا في `main`** (نفس علامات `EMAIL_PASSWORD_ONLY_AUTH` و`OTP_LOGIN_DISABLED` ونفس الاختبارات).
- ترحيلات Auth0/OIDC القديمة (`029_oidc_and_field_signoff_challenges`، `032_identity_plane_rls`، `036_identity_auth_access_mode_guard`، `045_password_reset_token_definer_hardening`، `056/058`): **لم تُحذف** — بصماتها مثبتة في `schema_migrations` على الإنتاج واختبارات (`postgres_rls_static_hardening`، `postgres-release-hardening`، `postgres-identity-rls-gate`، `postgres-migration-plan`) تعتمد عليها؛ حذفها يكسر تطابق الـLedger. حالتها الآن «خاملة ومعطّلة بمفتاح المزوّد» ولا تمنح أي مسار دخول.

## 10. توقيع Android وiOS — الحالة

| البند | الحالة | الدليل |
| --- | --- | --- |
| أسرار توقيع Android | **BLOCKED_OWNER** | قائمة أسرار المستودع بلا أي `ANDROID_RELEASE_*`؛ متغيرات المستودع بلا `ANDROID_RELEASE_CERT_SHA256`؛ بيئة `android-production` أسرارها `[]` |
| وسم `opscore-mobile-v0.1.18` | لم يُنشأ | مهمة `commercial-release` مشروطة بوسم `opscore-mobile-v*` + أسرار البيئة |
| أسرار iOS | **BLOCKED_OWNER** | بيئة `ios-distribution` أسرارها `[]` |
| اختبار iPhone فعلي | **NOT_PERFORMED** | لا حزمة موقّعة للاختبار ولا جهاز |
| APK/AAB اختباري (0.1.18، versionCode 10018) | success | `opscore-android-ci-test-51958557878-…` (167,610,971 بايت) — شهادة اختبار مؤقتة |
| أرشيف iOS غير موقّع | success | `opscore-ios-unsigned-archive-51958557942-…` (30,671,578 بايت) |

## 11. تشغيلات `main` على `7499c15d48f8e1c3ec71ece88b5c8c71c261d6ae` (بعد دمج الشهادة)

| التشغيل | الحالة عند الفحص |
| --- | --- |
| OpsCore CI · 51961321524 | success |
| CodeQL · 51961321451 | success (3 SARIF) |
| Closure Security & Observability · 51961321582 | success |
| Push on main · 51961320652 | success |
| vercel-deploy · 51961321453 | success |
| Android Commercial Release · 51961321404 | in_progress |
| iOS Native Archive Validation · 51961321413 | in_progress |

## 12. شذوذ مفتوح في المطابقة: نشر الإنتاج لا يطابق `main`

- `GET https://opscore-platform.vercel.app/api/verify/release` → 200، **`status=UNVERIFIED`**، `sourceCommit=50e025d203ad1d77d48dc2ba947e3ef2b56b593c`، `deployment=dpl_577pgQYiJgPbYosWfL56ZWp3dFkt`، `ci.status=PASS` (pipeline 51894537772).
- نشرات Vercel الإنتاجية الحديثة كلها على commit `50e025d203ad` («fix(release): align final binding with Cosign keyl…») بوسم `ref=main`، بينما مرجع GitHub `refs/heads/main` = `7499c15d48f8…`.
- البوابات في العقد: `releaseArchiveAttestation=PASS`، `releaseArchiveSignature=PASS_CI_VERIFIED`، `postgresHttpAcceptance=PASS`، `livePostgresRls=PASS_TEST_SCOPE`، `productionSessionTenantBoundary=PASS_PRODUCTION_PROBE_SCOPE`، `signedTenantSessionRouteCoverage=PASS_PRODUCTION_ROUTE_SCOPE`، `productionRecoveryBundle=PASS_PRODUCTION_FULL_DATA_RECOVERY_SCOPE`، `neonPointInTimeRecovery=PASS_PRODUCTION_FULL_DATA_PITR_SCOPE`؛ لكن `functionalApiRouteAcceptance=NOT_VERIFIED`، `productionEvidenceDeploymentBinding=NOT_VERIFIED`، `productionIsolationCertification=NOT_CERTIFIED`، `commercialClosure=UNVERIFIED`، و4 بنود `REMAINING_BUYER` (mobileStoreArtifacts، nativeTranslationReview، licensedStreetMap، licensedTelephony).
- **الخلاصة:** نشر الإنتاج مبني على التزام `50e025d2…` لا على `main` الحالي — يحتاج تفسيرًا/إعادة ربط قبل ادعاء «نشر مطابق للـSHA النهائي».

## 13. أسباب الحكم OPEN — NOT CLOSED (محدّثة)

1. تسجيل دخول ناجح فعلي بحساب حقيقي على الإنتاج (ودورة تجديد/إنهاء الجلسة وعزل مستأجرين) لم يُثبت بعد.
2. توقيع Android التجاري ووسم `opscore-mobile-v0.1.18`: محجوب بأسرار المالك.
3. توقيع iOS واختباره على جهاز iPhone فعلي: محجوب بأسرار المالك + جهاز.
4. تشغيلتا Android/iOS على `7499c15…` كانتا `in_progress` عند الفحص.
5. نشر الإنتاج `sourceCommit=50e025d2…` ≠ `main=7499c15…`، وحالة `/api/verify/release` = `UNVERIFIED`.
