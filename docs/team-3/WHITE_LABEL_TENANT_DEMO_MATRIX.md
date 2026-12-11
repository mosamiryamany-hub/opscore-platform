# Team 3 — White-label وعزل العملاء وتجربة Demo

## نطاق التسليم

هذا الملف هو سجل أدلة مستقل للبنود 160–171. لا يعدل سجل الإغلاق المركزي ولا يرفع أي بند إلى `CLOSED` دون دليل قابل لإعادة التشغيل.

**المستودع:** `mosamiryamany-hub/opscore-platform`  
**فرع المراجعة الحالي:** `fix/tenant-scoped-branding-20261211`  
**نقطة الأساس:** `39b5370103421a1d1d9bc4649cea514cea3849d7`  
**مرجع التنفيذ:** PR #858 مدمج (أدلة Team 3)؛ PR #868 يضيف ربط Branding بسياق المؤسسة الموثق.  
**الحالة العامة:** تنفيذ الكود الموجود موثق؛ أضيف Tenant-scoped branding إلى `/api/v1/me` باستخدام سياق المؤسسة الموثق، مع بقاء أدلة DNS والأجهزة والقبول الخارجي مطلوبة.

## مصفوفة البنود

| البند | النطاق | الحالة على هذا الفرع | دليل قابل لإعادة التحقق | الحد المتبقي |
|---:|---|---|---|---|
| 160 | مراجعة PR #497 لـBranding وMobile Origin | `PASS — source review` | PR #497 مغلق وغير مدمج؛ التنفيذ الحالي موجود في `backend/src/branding-config.js` و`mobile/src/server-config.js`؛ اختبار `team3_white_label_demo_contract.test.js` | لا يوجد نقل wholesale من الفرع القديم |
| 161 | أصول White-label | `PARTIAL` | `backend/branding.config.json`، `backend/src/branding-config.js`، `backend/web/branding.js`، `backend/web/index.html`، `backend/web/portal.html`، واختبارات Branding | أصل الشعار المنشور ومسارات CDN النهائية يحتاجان تحقق نشر فعلي |
| 162 | منع Branding bleed | `PARTIAL — tenant mapping implemented; adversarial runtime acceptance pending` | `loadTenantBranding(organizationId)` يقرأ mapping من `OPSC_TENANT_BRANDING_JSON`، و`GET /api/v1/me` يعيد branding للمؤسسة من سياق الجلسة الموثق؛ العميل لا يطلب العلامة من health العام | يلزم نشر mapping منفصل لكل مؤسسة، واختبار جلسات A/B متزامنة وcache/CDN وعدم وجود fallback عابر للمؤسسات |
| 163 | Domains وCertificates متعددة العملاء | `OPEN — external dependency` | عقد Branding لا يدعي اعتماد Domain أو Certificate | DNS، الشهادة، CNAME/ACME، وملكية النطاق لكل عميل تحتاج تنفيذًا وتسجيلًا خارجيًا |
| 164 | QR Mobile Setup لكل عميل | `PASS — source contract` | `mobile/src/server-config.js` و`mobile/scripts/server-config.test.js`؛ origin HTTPS فقط، invite roundtrip، ومنع تغيير origin أثناء الجلسة | اختبار جهاز حقيقي ومسح كاميرا وشهادة منشورة لكل عميل |
| 165 | Demo Sandbox معزول | `PARTIAL` | `backend/scripts/seed-demo-postgres.js` يثبت مشروع/فرع/قاعدة Demo محددة؛ workflow يطلب confirmation؛ اختبارات البوابات | تشغيل Neon حي موثق في run خارجي مطلوب لإغلاق بند البيئة |
| 166 | Tenant A/B isolation demo | `PARTIAL — source and disposable-target path` | `backend/test/tenant-isolation-matrix.test.js` ينشئ Tenant A/B ويفحص القراءة والتعديل والحذف والمرفقات | يلزم تشغيل الاختبار بعنوان PostgreSQL disposable وحفظ JSON الناتج؛ لا توجد شهادة Production |
| 167 | بيانات Demo واقعية قابلة لإعادة التهيئة | `PASS — seed contract` | `backend/scripts/seed-demo.js` و`seed-demo-postgres.js`؛ بيانات synthetic وحسابات أدوار ومسار reseed متحقق | لا تستخدم بيانات حقيقية؛ إعادة التشغيل الحي تبقى مرتبطة ببيئة Demo المحددة |
| 168 | Wipe/Seed على Demo فقط | `PASS — guarded source` | seed المحلي يرفض production وPostgreSQL؛ cleanup يتطلب confirmation | لا يوجد ادعاء أن هذا وحده يثبت صلاحيات الحساب السحابي |
| 169 | منع Global Wipe لبيانات Production | `PASS — guard evidence` | `backend/scripts/clean-demo-data.js` يرفض `NODE_ENV=production`؛ اختبارات `buyer_demo_hardening.test.js` و`team3_white_label_demo_contract.test.js` | يلزم إبقاء صلاحيات الإنتاج منفصلة أثناء النشر |
| 170 | عزل المستخدمين والأدوار والملفات والخرائط والإشعارات | `PARTIAL — source and matrix` | Store يربط الاستعلامات بـ`organization_id`، والعضويات بالأدوار، والمرفقات والموقع والإشعارات بسياق العميل؛ matrix يغطي المسارات العامة وforeign-ID | تشغيل PostgreSQL disposable وحفظ التقرير؛ الشهادة الإنتاجية صراحة `NOT_CERTIFIED` |
| 171 | Onboarding وOffboarding للعميل | `PARTIAL — documented runbook` | قسم التشغيل أدناه يحدد المدخلات والخطوات وحدود المسؤوليات | موافقة العميل وDNS والشهادة وبيانات الاتصال الفعلية غير مرفقة |

## الأصول الموجودة

- Branding: `backend/branding.config.json`, `backend/src/branding-config.js`, `backend/web/branding.js`, `backend/web/index.html`, `backend/web/portal.html`.
- Mobile: `mobile/src/server-config.js`, `mobile/src/api.js`, `mobile/src/components/LoginGate.js`, `mobile/scripts/server-config.test.js`.
- Demo: `backend/scripts/seed-demo.js`, `backend/scripts/seed-demo-postgres.js`, `backend/scripts/clean-demo-data.js`, `backend/scripts/buyer-preflight.js`, `backend/scripts/buyer-acceptance.js`.
- Evidence: `backend/test/buyer_demo_hardening.test.js`, `backend/test/demo-neon-write-gates.test.js`, `backend/test/demo_artifact_policy.test.js`, `backend/test/tenant-isolation-matrix.test.js`, واختبار الفريق الجديد.

لم تتم إضافة Branding واجهة جديد أو QR جديد. التغيير يضيف دليلًا مستقلًا ويختبر الحدود الموجودة.

## عقد Branding الحالي

`GET /api/v1/me` يعيد `branding` للمؤسسة الحالية فقط. المصدر هو `OPSC_TENANT_BRANDING_JSON`، وهو JSON map keyed by canonical organization ID. كل قيمة تمر عبر `normalizeBranding`؛ القيم غير الصالحة تفشل مغلقًا إلى `branding: null`. لا يُقبل tenant ID من query أو body أو header. العميل يقرأ branding من endpoint الجلسة وليس من public `/api/health`.

مثال إعداد يُحقن كمتغير بيئة/سر ولا يحفظ بيانات العملاء في المستودع:

```json
{
  "org_alpha": { "platformName": "Alpha Ops", "tagline": "...", "logoPath": "/brand/alpha.svg", "primaryColor": "#155EEF", "supportEmail": "", "supportUrl": "", "welcomeText": "..." },
  "org_beta": { "platformName": "Beta Ops", "tagline": "...", "logoPath": "/brand/beta.svg", "primaryColor": "#224466", "supportEmail": "", "supportUrl": "", "welcomeText": "..." }
}
```



`GET /api/health` يظل عامًا ويعرض العلامة الافتراضية للمنصة فقط؛ لا يحتوي هوية مؤسسة أو إعدادها الخاص. إعدادات العملاء لا تُعرض إلا عبر `/api/v1/me` بعد المصادقة، ويُشتق المفتاح من `c.organizationId` الموثق على الخادم. يلزم اختبار نشر A/B الفعلي وسياسات CDN/cache قبل اعتماد عزل الإنتاج.

## Runbook مختصر لـOnboarding وOffboarding

### Onboarding

1. يحدد العميل النطاق، الاسم، الشعار، اللون، بريد الدعم، وسياسة الشهادة.
2. يضيف العميل DNS record المطلوب، ويثبت ملكية النطاق، ويستلم شهادة TLS صالحة.
3. يحدد المشغل بيئة العميل و`organization_id` منفصلًا، ثم ينشئ العضويات بأقل دور لازم.
4. ينشئ المشغل QR يحمل HTTPS origin فقط بصيغة `opscore://server/<encoded-origin>`.
5. يختبر المشغل login، قراءة tenant، رفع ملف، الخريطة، والإشعار بحسابين منظمين.
6. يحفظ run ID وcommit SHA ونتيجة الاختبارات. لا تستخدم بيانات حقيقية في Demo.

### Offboarding

1. يوقف المشغل الدعوات والجلسات ومفاتيح API الخاصة بالعميل.
2. يعزل وصول النطاق وQR ويمنع إعادة استخدام origin لعميل آخر.
3. يحتفظ أو يصدر بيانات العميل وفق العقد وسياسة الاحتفاظ المعتمدة.
4. يحذف أو يؤرشف الملفات عبر مسار tenant محدد، وليس عبر global wipe.
5. يتحقق من عدم ظهور المستخدمين أو الأدوار أو الملفات أو الخرائط أو الإشعارات في Tenant آخر.
6. يسجل دليل الإيقاف وموافقة العميل. لا يستخدم `clean-demo-data.js` لإزالة Production.

## الاعتمادات الخارجية غير المكتملة

- DNS وCNAME/ACME وTLS certificate لكل نطاق عميل.
- اعتماد العميل على الأصول النهائية واسم المنتج وبريد الدعم.
- تشغيل PostgreSQL/Neon Demo المعزول مع حفظ JSON matrix وrun URL.
- اختبار QR على أجهزة فعلية مع شهادة منشورة.
- اعتماد Production RLS/tenant isolation من إجراءات الإنتاج. الاختبار الحالي لا يغيّر `productionCertification: false`.
