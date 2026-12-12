# تقرير تسليم الفريق الرابع — التكاملات والتشغيل والأمن وإدارة الإعدادات

**المستودع:** `mosamiryamany-hub/opscore-platform`  
**الفرع:** `closure/team-4-final-20261212`  
**SHA الأساس:** `8e64ebef8848aedcb958f9404bd4b5c172676e8b`  
**SHA التنفيذ:** `5ed21d0d38906e2526af9c7a5b91a40a1e6aac08`  
**تعديل `main`:** لا  
**تعديل `UNIFIED_CLOSURE_LEDGER_242.json`:** لا  
**حالة الشجرة بعد commit:** نظيفة قبل الدفع

## الملخص التنفيذي

تم تنفيذ تغييرات فعلية قابلة للتحقق في ثلاثة محاور: جعل اختبار وصول Alertmanager bounded وfail-closed مع timeout وإعادة محاولة محدودة، إضافة إثبات Tenant A/B لعزل تسجيل/تحقق/تفعيل النطاقات، وربط صور self-hosted المبنية بالـcommit عبر OCI `org.opencontainers.image.revision` مع تمرير `GITHUB_SHA` من CI.

لم يتم ادعاء وصول Telegram أو Alertmanager إلى قناة حقيقية؛ لا توجد أسرار أو URLs إنتاجية في المستودع. كما لم يتم تدوير مفتاح attestation أو تغيير أسرار GitHub/Vercel، لأن ذلك يتطلب صلاحية مالك مستقلة.

## مصفوفة البنود

| البنود | الحالة بعد التنفيذ | الدليل/التفسير |
|---|---|---|
| 145–158 | CLOSED سابقًا، لم يحدث تراجع | عقود التوقيع، replay، lease، retry، DLQ، وSSRF بقيت ناجحة في الاختبارات المركزة. |
| 159 Telegram | PARTIAL / خارجي | تم الحفاظ على السلوك الصحيح: worker لا يدّعي Telegram delivery دون channel adapter. لا token ولا live roundtrip. |
| 160–162 | CLOSED سابقًا، لم يحدث تراجع | خارج نطاق التعديلات الحالية. |
| 163 domains/certificates | PARTIAL مع تعزيز آلي | أضيف اختبار مؤسستين في قاعدة واحدة: foreign verification/activation يرفضان بـ`NOT_FOUND`، والحل لا يعبر المؤسسة. DNS/TLS/customer acceptance ما زالت خارجية. |
| 164–178 | CLOSED سابقًا، لم يحدث تراجع | اختبارات release/recovery/tenant ذات الصلة نجحت. |
| 179 Alertmanager real channel | BLOCKED / جاهز للتحقق الخارجي | أداة التحقق أصبحت timeout/retry/fail-closed. نجاح API لا يساوي وصول القناة؛ يلزم URL حقيقي وتأكيد operator. |
| 180–192 | CLOSED سابقًا، لم يحدث تراجع | اختبارات workflow وattestation المركزة نجحت. |
| 97 image upgrade/rollback | PARTIAL / external execution | مسارات release/recovery والـfail-closed موجودة؛ لا تم تنفيذ production upgrade/rollback في هذه الجولة. |
| 98 image digest/commit binding | تحسن هندسي قابل لإعادة التحقق | صور self-hosted المبنية تحمل OCI revision من `OPSC_SOURCE_COMMIT`؛ CI يمرر `GITHUB_SHA`. digest النهائي للصورة يجب قياسه من registry/build runner. |
| 99 استمرار التشغيل عند تعطل خدمة خارجية | PARTIAL / drill خارجي | عقود retry وrecovery وAlertmanager failure harness موجودة ونجحت؛ لا توجد شهادة production live في هذه البيئة. |
| 100 portability بين المضيفين | PARTIAL | recovery/export tests وCompose provenance نجحت؛ قبول Docker/systemd الفعلي يحتاج runner يحتوي Docker. |
| 198 attestation key review | PARTIAL / owner approval | runbook ومسار التحقق موجودان؛ coordinated GitHub/Vercel secret rotation لم ينفذ لغياب صلاحية المالك. |

## الملفات المعدلة

- `.github/workflows/opscore-ci.yml` — تمرير `OPSC_SOURCE_COMMIT=$GITHUB_SHA` إلى بيئة Compose acceptance.
- `backend/docker-compose.self-hosted.yml` — تمرير مصدر الـcommit إلى migrate/app/webhook-worker/backup-tools builds.
- `backend/docker/Dockerfile` — OCI labels للـsource والـrevision، مع default صريح `unknown` للبناء المحلي غير الموثق.
- `backend/test/general_control_1150.test.js` — اختبار Tenant A/B للرفض الآمن والعزل.
- `backend/test/self_hosted_network_contract.test.js` — contract test لوجود provenance في جميع صور Compose المبنية.
- `observability/scripts/verify-alert-delivery.js` — timeout، retries بحد أقصى، backoff، عدم إعادة محاولة 4xx، وfail-closed.
- `observability/test/verify-alert-delivery.test.js` — اختبارات transient failure، exhausted retries، 4xx، وhung endpoint.
- `docs/self-hosted/RUNTIME_COMPOSE.md` — توثيق provenance ومتطلب `OPSC_SOURCE_COMMIT`.

## الاختبارات المنفذة

نجحت الاختبارات التالية:

- `node --test observability/test/verify-alert-delivery.test.js` — **4/4 pass**.
- `node --test backend/test/general_control_1150.test.js` — **7/7 pass**.
- `node --test backend/test/self_hosted_network_contract.test.js backend/test/general_control_1150.test.js` — **12/12 pass**.
- `node --test backend/test/webhook-signature-timestamp-contract.test.js backend/test/webhook-receiver-replay.test.js backend/test/webhook-dlq-alerts.test.js observability/test/verify-alert-delivery.test.js` — **24/24 pass**.
- `node --test backend/test/recovery_portability.test.js backend/test/deploy-workflow-safety.test.js backend/test/release-artifact-attestation.test.js backend/test/release-attestation-workflow.test.js` — **18/18 pass**.
- `git diff --check` — **pass**.
- `node --check observability/scripts/verify-alert-delivery.js` و`node --check observability/test/verify-alert-delivery.test.js` — **pass**.

ملاحظة: تم تشغيل ملف Prometheus YAML خطأً عبر Node في محاولة أولى، ففشل بسبب صيغة الملف وليس بسبب قاعدة تنبيه. واختبار PostgreSQL tenant matrix تخطى نفسه (`No disposable engine URL`) لغياب محرك disposable. Docker CLI غير مثبت في البيئة (`docker: command not found`)، لذلك لم يتم تشغيل `docker compose config` أو build فعلي هنا.

## المتطلبات الخارجية المتبقية

1. Telegram: bot token، channel/chat target، وlive send/receive roundtrip مع سجل قابل للتحقق.
2. Alertmanager: `OPSC_ALERTMANAGER_URL` و`OPSC_ALERT_DELIVERY_CHANNEL` حقيقيان، ثم تشغيل `verify-alert-delivery.js` وتأكيد وصول الرسالة من القناة.
3. Domains/certificates: DNS ownership verification، إصدار/تثبيت الشهادة، وcustomer acceptance لكل tenant.
4. Image release: registry digest فعلي بعد build على runner، ثم ربطه بالـcommit في deployment evidence.
5. Attestation key: مالك GitHub/Vercel يولد مفتاحًا جديدًا، يضع القيمة نفسها في مخزني الأسرار، يجعل Vercel variable sensitive، وينفذ staged verification وفق runbook.
6. Portability/rollback: Docker/systemd/off-host drill فعلي على runner أو مضيف مؤهل؛ لا تعتبر اختبارات Compose النصية أو local SQLite شهادة production.

## التسليم

تم إنشاء commit `5ed21d0d38906e2526af9c7a5b91a40a1e6aac08` مع trailer:

```text
Co-authored-by: Manus <dev-agent@manus.ai>
```

الفرع جاهز للدفع إلى GitHub وتسليمه لمنسق التكامل. لا يوجد merge أو PR أو تعديل على `main` ضمن هذا التنفيذ.
