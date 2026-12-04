# إعادة فحص سجل الإغلاق 242 — لقطة تحقق 2026-12-04

## نطاق هذه اللقطة
- المستودع: `mosamiryamany-hub/opscore-platform`
- الفرع المرجعي: `main`
- رأس main وقت الفحص: `d9bac1e843d19dc022c453ed5dec7d5ba533ba1e`
- تاريخ رأس main: 2026-12-04T19:09:51Z
- البيان الأصلي: `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`
- Blob SHA للبيان الأصلي وقت القراءة: `20a39f129d402103ca0d403fa4d1577d74418b14`
- البيان الأصلي مرتبط خطأً/قديمًا بالنسبة للرأس الحالي: `1591ea8824b44ee379c41d8758d2c8f18c8a512b`
- تاريخ توليد البيان الأصلي: `2026-12-03T13:27:42Z`

## قرار سلامة البيانات
هذه الوثيقة لا تعيد تصنيف أي بند إلى CLOSED اعتمادًا على وجود PR أو نجاح CI عام فقط. كما أنها لا تغيّر ملف JSON الأصلي ولا تعدّل main. يجب إعادة اختبار كل بند بمعيار قبوله الخاص، ثم تحديث status وevidence وevidence SHA على حدة.

الأرقام المرجعية الموجودة في البيان القديم هي:
- CLOSED: 2
- PARTIAL: 23
- OPEN: 150
- BLOCKED: 67
- TOTAL: 242

هذه أرقام البيان التاريخي فقط، وليست أرقام الحالة الحالية المثبتة. لا يجوز جمعها مع تحديثات PR أو تحويلها إلى أرقام حالية قبل إكمال مطابقة البنود واحدًا واحدًا.

## تغييرات main التي حدثت بعد رأس البيان
تم التحقق من سجل GitHub للدمجات التالية:
- #668، merge `ae783637c0d0228041a8be85ca7ab3942977e6cd`: تعديل استعادة DB والمرفقات لتكون مرحلية مع rollback منسق. تشغيل local-runtime-acceptance رقم `47368472533` انتهى success. هذا دليل كود/اختبار محلي ضمن CI؛ لا يثبت تلقائيًا النسخ الخارجي أو PITR أو RPO/RTO أو اختبار مضيف مشتري.
- #669، merge `18a82cb1a5d9b5a0fbc83d9ff3c4362c9b0e9909`: تحسين reproducibility لمخزون التراخيص بعد squash merge. لا يساوي legal clearance.
- #670، merge `b43bf341af6c2f2d4e2965a4fb3e73bbc465fabb`: استبدال Vercel CLI/curl بمسار Trusted OIDC fetch.
- #671، #672، #673، #674: إصلاحات متتابعة في production session-isolation collector وtenant principal binding وفحص expires_at. نجاح بعض CI لا يغلق وحده كل بنود العزل؛ النطاق المثبت هو work-order HTTP checks التي يصدرها collector.
- #675، merge `d9bac1e843d19dc022c453ed5dec7d5ba533ba1e`: مواءمة route-acceptance مع أسماء checks التي يصدرها session collector، وإضافة workOrdersRemaining إلى cleanup validation. OpsCore CI run `47405399679` وVercel run `47405399672` على الرأس d9bac1e انتهيا success.

## تحديث جديد قيد المراجعة وقت اللقطة
- PR #676، branch `fix/deploy-gate-session-contract`
- head `ea11e25b9a434d4d3cad984a7d720567a21b3449`
- base `d9bac1e843d19dc022c453ed5dec7d5ba533ba1e`
- غير مدمج وقت الفحص.
- PR workflow run `47409723200` نجح، لكن فحص OpsCore CI على الرأس نفسه `47409733285` كان ما يزال in_progress، وVercel run `47409732947` كان in_progress. لذلك لا تعتمد نتيجته ولا تنسب تغييره إلى main حتى اكتمال التشغيلات والدمج.

## PRs مفتوحة وقت اللقطة
- #676 deploy-gate session contract، غير مدمج.
- #667 deep mobile invitation signup، Draft.
- #666 invitation account creation screen، Draft.
- #658 PostgreSQL 18 / Docker S3-S5 acceptance، Draft.
- #657 buyer branding public read model، Draft.
- #656 mobile version/lockfile drift guard، Draft.

الفروع أعلاه لا تعتبر تنفيذًا على main. كما أن #666 و#667 متداخلان وظيفيًا ويحتاجان قرار مسار واحد قبل الإغلاق.

## البنود التي لا يسمح هذا الفحص بإغلاقها تلقائيًا
- Tenant isolation all paths: إصلاحات session/work-order لا تثبت جميع المسارات والموارد.
- PostgreSQL 18 clean install / all migrations / schema ownership: تشغيلات skipped أو محصورة لا تعتبر قبولًا.
- Backup and recovery: نجاح local rollback test لا يغلق off-site B2, Object Lock, PITR, key custody, full recovery drill, RPO/RTO.
- Self-hosted: نجاح CI واحد لا يثبت clean buyer host, reboot, portability, outage behavior.
- Mobile: preview build أو candidate validation بشهادة مؤقتة لا يثبت commercial signing أو iOS أو أجهزة فعلية.
- SBOM: reproducibility لا تعني legal clearance.
- Commercial buyer acceptance: لا يثبتها GitHub CI وحده.

## قاعدة استكمال إعادة البناء
لكل بند من 1 إلى 242 يجب تسجيل:
1. الحالة الحالية: CLOSED / PARTIAL / OPEN / BLOCKED.
2. SHA محدد يحتوي التنفيذ.
3. PR/commit الذي أدخله إلى main، أو اسم الفرع إن لم يدمج.
4. اختبار قبول محدد ورابط run + job + conclusion.
5. ما لم يثبت أو ما هو محجوب وسبب الحجب.
6. سبب تغيير الحالة عن السجل السابق.

لا يُسمح بإغلاق بند بناءً على عنوان PR أو وصفه أو نجاح workflow غير ذي صلة. لا يُسمح باعتبار skipped أو cancelled نجاحًا. يجب فصل مصدر الاختبار، CI، البيئة المستضافة، self-hosted، والجهاز/المشتري.

## نتيجة هذه المرحلة
- تم تثبيت نقطة مرجعية أحدث من البيان القديم.
- تم توثيق الدفعة الأخيرة من الدمجات وPR #676 غير المكتمل.
- لم يتم تحديث عداد الإغلاق 242 بعد؛ ذلك متعمد لأن إعادة التصنيف الكاملة بندًا بندًا لم تكتمل.
- لا تعديل على main ولا دمج في هذه المرحلة.
