# إغلاق تكامل OpsCore — فريق 01

**مرجع التوحيد:** `main` عند `6d25fcc64687677bfa150a988df036c3cfaa4eba` (تصحيح 2026-12-18: وُحّدت حالات Picking وShipping→Customer Portal مع ملف JSON إلى `PARTIAL`).

**النتيجة: غير مغلق.** نجحت رحلة Store → Order → Outbox → Inbox على PostgreSQL 18.7، ونجحت أدلة RLS ومصفوفة عزل المسارات في تشغيل CI المعزول. **تصحيح 2026-12-18 (مراجعة على main 7b54ef63):** عبارة «Picking غير مطبق ولا يوجد ربط تلقائي بين الشحن وإشعار العميل» لم تعد صحيحة؛ الكود موجود الآن على main: `completeOrderPicking` وبوابة `PICKING_NOT_COMPLETE` قبل `ready_to_ship/shipped`، والمسار `POST /api/v1/marketplace/orders/:id/picking/complete`، وجداول `public.sc_customer_portal_notifications` (هجرة 099) التي يكتبها `commerce-order-inbox-consumer.js` عند حدث `commerce.order.shipped.v1` مع حدث `shipment_notification_created`. المتبقي الفعلي هو إثبات الرحلة الكاملة على PostgreSQL 18 (Picking → Shipping → إشعار Portal)، واسترداد العامل بعد إعادة التشغيل، واستمرار Correlation ID حتى الإشعار.

## النطاق والبيئة

الفرع بدأ من `main` عند `1dbfc51e7d29fe8fa39234b999999197894c8ed9`. لم تُجرَ أي كتابة إلى Production أو Neon. شُغّل اختبار العامل أيضًا على PostgreSQL 18.7 محلي disposable مع PostGIS وpgvector، بدوري runtime وowner منفصلين، ومفتاح HMAC مؤقت لسياق RLS الموقّع.

مرجع قبول CI السابق هو PR #1133، commit `069cf73d4fad68dc921ac78be0291075a616065c`، والتشغيل [50246945330](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/50246945330). اجتاز هذا التشغيل قبول PostgreSQL 18 المعزول. كل الأدلة تظل ضمن CI disposable؛ قيمة `productionCertification` تساوي `false`.

## نتائج الرحلات

| الرحلة | النتيجة | دليل التنفيذ |
|---|---|---|
| Store → Order → Outbox → Inbox | PASS | اختبار `commerce-order-inbox-worker-postgres-acceptance.test.js` على PostgreSQL 18.7 محليًا: 2/2. العامل استهلك الحدث مرة، وتحقق الاختبار من الحالة والـoutbox والـinbox والحجز، ومن عدم تعديل مستأجر آخر. |
| Inbox → WMS → Reservation → Picking | PARTIAL (تصحيح 2026-12-18) | كان الحكم FAIL لأن الاختبار ينشئ حجزًا فعالًا فقط. الآن `completeOrderPicking` وبوابة `PICKING_NOT_COMPLETE` موجودتان على main (من #1140)، لكن لا يوجد بعد اختبار PG18 يقبل الرحلة من الحجز حتى `picking_completed` ثم الشحن في مسار واحد. |
| Shipping → Customer Portal → Notifications | PARTIAL (تصحيح 2026-12-18) | الهجرة 099 وجدول `sc_customer_portal_notifications` ومستهلك Inbox الذي ينشئ الإشعار وحدث `shipment_notification_created` موجودة على main. لم يوجد بعد اختبار PG18 واحد يجمع الشحن وعرض Portal والإشعار في رحلة واحدة. |

## نتائج الضوابط

| الضابط | النتيجة | الملاحظة |
|---|---|---|
| Idempotency والتسليم المكرر | PASS | إعادة تسليم الحدث تُرجع `duplicate_suppressed` ولا تكرر acknowledgement. |
| Retry / DLQ / Replay | PASS | فشل ACK يظل ذريًا؛ خمس محاولات تصل إلى DLQ، ثم replay يعيد الحدث إلى المعالجة. |
| Concurrent workers | PASS | عمليتا عامل مستقلتان على الحدث نفسه نتج عنهما acknowledgement واحد. |
| Restart recovery | FAIL | اختبار قبول العامل لا يوقف العامل أو يعيد تشغيله أثناء وجود رسالة معلقة؛ لا توجد نتيجة قبول لهذا الشرط. |
| Correlation IDs | PARTIAL | يثبت الاختبار وجود correlation ID في envelope، لكنه لا يثبت حفظه واستمراره حتى Inbox ثم Portal/Notification. |
| RLS وTenant Isolation | PASS في CI | مصفوفة المصدر المرفقة تثبت 384/384 رفضًا غير مصادق، و110/110 probes لمعرفات أجنبية، و17/17 cross-tenant fixtures، مع صفر skips وأخطاء cleanup. كما اجتازت تغطية السياق الموقّع 68/68. هذه نتائج CI على قاعدة disposable وليست شهادة Production. |
| Query Plans / Item 41 | PARTIAL | تقرير PostgreSQL 18 يحتوي خطة اصطناعية لمليون صف و1,000 صف مطابق مع `Bitmap Heap Scan` و`Bitmap Index Scan`. يظل Item 41 جزئيًا لعدم وجود workload Production ممثل أو تاريخ استعلامات فعلي. |

## الأدلة والبصمات

توجد الملفات المرفقة في [`team01-pg18-20261218`](team01-pg18-20261218/). يتضمن كل ملف JSON ملف SHA-256 جانبيًا. مصفوفة المسارات نسخة منقحة مستخرجة من سجل GitHub Actions؛ حُجب عنوان قاعدة البيانات في السجل، لذلك بصمتها تخص النسخة المنقحة المرفقة.

- اختبار العامل المحلي: SHA-256 `c6699cd1ee1eec60b1308457c387b5e21632399843de1a108754290fa8ad12b8`.
- الاختبارات المساندة (Commerce/Portal على SQLite): 14/14؛ SHA-256 لسجل TAP `b1515076949cf7dcb3fa8a546108222fa3d32ad3a94178d31cadffb2e476ab98`.
- مصفوفة Tenant Isolation المنقحة: SHA-256 `aa5e659f5b5220ea36aa92942669ae6409ac69a6127bc8857b875c33e598d763`.
- تغطية signed tenant context المنشورة كـartifact رقم `17205075159`: SHA-256 `68266dd123c8fd961c3253ee9a04b9c7d69958961a556ae0218fb720766709b4`.
- تقرير Team-1 DB contract رقم `17204880740`: SHA-256 للملف `7fa7e153b08c6aa43416db2f93a4806733649d00305275d1fe1a2f80d4033519`.
- تقرير Query Plans المرفق مع artifact Team-1: SHA-256 `e6602525874a5d7e517d25bd2e58e125b069ab68ce51ef47802e68fed09a6435`.

## العيوب المتبقية

1. أربط Picking الحالي (`completeOrderPicking`) باختبار قبول PG18 قابل لإعادة التنفيذ: Reservations → picking_completed → ready_to_ship → shipped.
2. إثبات إشعار Portal in-app (هجرة 099 + مستهلك Inbox) وعزله عن مستأجر آخر في اختبار تكامل PG18 واحد. التسليم الخارجي للبريد أو SMS يتطلب إعدادات عميل ولا يُدّعى هنا.
3. إضافة اختبار restart recovery واختبار استمرار correlation ID من الحدث إلى Inbox ثم الإشعار.
4. إكمال Item 41 ببيانات workload ممثلة وخطط استعلام فعلية؛ لا تُرقّى النتيجة باستخدام حجم اصطناعي وحده.
5. أدلة CI الكاملة محدودة الصلاحية الزمنية وفق احتفاظ GitHub Actions. مصفوفة المصدر المنقحة ونتائج DB/Query Plans محفوظة في هذا الفرع، لكن لا توجد شهادة Production.

## إعادة التنفيذ

على قاعدة PostgreSQL 18 disposable مهيأة بالمهاجرات، وأدوار runtime/owner منفصلة ومفتاح tenant-context HMAC مؤقت:

```bash
cd backend
OPSC_DATABASE_URL="$RUNTIME_URL" \
DATABASE_URL="$RUNTIME_URL" \
OPSC_PG_ACCEPTANCE_CLEANUP_URL="$OWNER_URL" \
DATABASE_ENGINE=postgres \
OPSC_PG_SSL_MODE=disable \
OPSC_TENANT_CONTEXT_HMAC_KEY="$TEST_HMAC_KEY" \
OPSC_TENANT_CONTEXT_KEY_ID="$TEST_KEY_ID" \
NODE_ENV=test \
node --test test/commerce-order-inbox-worker-postgres-acceptance.test.js
```

الاختبار يرفض التشغيل بلا قاعدة PostgreSQL فعلية ولا يعتبر SQLite إثباتًا لنجاح PG18. لا يشمل الأمر تطبيق migrations على أي قاعدة غير disposable.

## سجل مراجع SHA (حالي مقابل تاريخي)

المرجع الحالي للتوحيد هو رأس `main` أعلاه. كل SHA آخر في هذا الملف هو سجل تاريخي للجولة التي جرى فيها القياس، ولا يُقرأ كحالة حالية ولا كدليل على الرأس الحالي.

| SHA | السياق | التصنيف |
|---|---|---|
| `dd0a318ea8dbe66f1ed9b17e83c140ce3979b832` | main head at reconciliation (current baseline) | CURRENT |
| `dd0a318ea8db` | main head at reconciliation (current baseline) | CURRENT |
| `7b54ef63` | line 5: **النتيجة: غير مغلق.** نجحت رحلة Store → Order → Outbox → Inbox على PostgreSQL 18.7، ونجحت أدلة RLS ومصفوفة عزل المسارات في تشغيل CI المعزول. **تصحيح  | HISTORICAL |
| `1dbfc51e7d29fe8fa39234b999999197894c8ed9` | line 9: الفرع بدأ من `main` عند `1dbfc51e7d29fe8fa39234b999999197894c8ed9`. لم تُجرَ أي كتابة إلى Production أو Neon. شُغّل اختبار العامل أيضًا على PostgreSQL | HISTORICAL |
| `069cf73d4fad68dc921ac78be0291075a616065c` | line 11: مرجع قبول CI السابق هو PR #1133، commit `069cf73d4fad68dc921ac78be0291075a616065c`، والتشغيل [50246945330](https://github.com/mosamiryamany-hub/opscor | HISTORICAL |
