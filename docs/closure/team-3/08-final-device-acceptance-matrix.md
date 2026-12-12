# Team 3 — Final device acceptance matrix

هذا الملف يحدد ما سيُسجل عند توفر أجهزة Android وiOS ومفاتيح التوقيع. لا يغلق أي بند وحده، ولا يرفع حالة السجل المركزي. أداة التحقق هي `mobile/scripts/validate-device-acceptance.mjs`.

## حزمة الإثبات المطلوبة

لكل بند ناجح يجب تسجيل `platform` و`deviceModel` و`osVersion` و`buildSha` و`artifactSha256` ووقت الاختبار ومسار السجل. يجب أن تكون `physicalDevice: true`، وأن يكون `debugBuild: false` و`testCertificate: false`.

البندان 126 و127 يحتاجان أيضًا `commercialSigning: true` و`artifactKind: commercial` وبصمة شهادة تجارية من 64 خانة. أداة التحقق ترفض APK أو AAB موقّعًا بشهادة اختبار أو Debug حتى لو نجح التثبيت.

## السيناريوهات

| البند | المنصة | الإجراء | القياس المطلوب |
|---:|---|---|---|
| 118 | Android + iOS أو جهازان Android | تسجيل جهازين بحسابين ومؤسستين مختلفتين، إنشاء عمل لكل مؤسسة، مزامنة، ثم تبديل الشبكة والحساب | عدم ظهور صفوف أو ملفات أو حالة مزامنة للمؤسسة الأخرى؛ سجلا الجهازين و`buildSha` |
| 119 | Android + iOS | بدء رفع متعدد الأجزاء، قطع الشبكة بعد قبول جزء واحد، إعادة فتح التطبيق، استعادة الشبكة، ثم إعادة الإرسال | جزء واحد لكل index، ملف واحد، SHA مطابق، وعدم فقدان الصف المحلي |
| 125 | Android + iOS | تشغيل TalkBack وVoiceOver، المرور بعناصر Login وMission وMap وSync Center، ثم اختبار لوحة مفاتيح/ترتيب التركيز حيث يدعم النظام | أسماء الأزرار، الدور، الحالة، الترتيب، التركيز، وحجم اللمس الفعلي |
| 126 | Android | بناء AAB/APK من مسار `commercial-release` بمفتاح المالك | شهادة تجارية مطابقة، `versionCode`، SHA للArtifact، وسجل `apksigner` |
| 127 | Android | تثبيت الإصدار السابق، إنشاء بيانات محلية، تثبيت الإصدار الجديد فوقه، ثم تشغيل واستعادة الطابور | نجاح الترقية، بقاء البيانات، وعدم ظهور Debug أو test certificate |
| 128 | iOS | بناء Release بالتوقيع Apple، تثبيت على جهاز مسجل، تشغيل Login/QR/Sync | Team ID، bundle ID، build number، SHA/UUID، وسجل التثبيت |
| 129 | Android + iOS | منح ورفض وإلغاء Camera وLocation وPhoto access، ثم إعادة تشغيل التطبيق | نصوص النظام، سلوك التطبيق بعد كل قرار، وعدم طلب صلاحيات غير معلنة |
| 130 | Android + iOS | تشغيل workflow كامل على جهاز منخفض المواصفات مع ملف شبكة مسجل | `p95FrameMs`، مدة المزامنة، الذاكرة، البطارية، حجم الطابور، واسم ملف الشبكة |

## التحقق

```sh
node mobile/scripts/validate-device-acceptance.mjs \
  --input device-acceptance.json \
  --out device-acceptance-result.json
```

تكون الحالات المسموح بها `PASS` و`PARTIAL` و`BLOCKED`. لا يمكن أن تصبح `PASS` إذا غاب جهاز فعلي أو SHA للـArtifact أو السجلات. ولا يمكن للبندين 126 و127 أن يصبحا `PASS` بشهادة اختبار.

## شبكة وانقطاع الإرسال

سجل ملف الشبكة بدل الاكتفاء بعبارة "انقطع الاتصال". الحد الأدنى هو اسم الملف، نوع الاتصال، زمن القطع، طريقة القطع، ووقت الاستعادة. لا تعتبر محاكاة Node أو timeout وحدها اختبارًا ماديًا لانقطاع الراديو.

## الإتاحة

يجب تسجيل إصدار TalkBack أو VoiceOver، لغة الجهاز، حجم الخط، اتجاه الشاشة، ومسار التركيز. لا يكفي وجود `accessibilityRole` و`accessibilityLabel` في المصدر لإغلاق بند 125.

## قاعدة الإغلاق

لا تستخدم مخرجات `mobile-android-commercial-release.yml` ذات `EPHEMERAL_TEST_SIGNED_NOT_COMMERCIAL` لإغلاق 126 أو 127. لا تسجل نجاح iOS قبل وجود Artifact Release موقّع وتثبيت فعلي. لا تسجل نجاح 118 أو 119 أو 125 أو 129 أو 130 من اختبارات المصدر وحدها.
