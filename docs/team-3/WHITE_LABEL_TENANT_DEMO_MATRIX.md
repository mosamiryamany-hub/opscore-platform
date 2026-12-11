# Team 3 — White-label وعزل العملاء وتجربة Demo

## نطاق التسليم

هذا الملف هو سجل أدلة مستقل للبنود 160–171. لا يعدل سجل الإغلاق المركزي ولا يرفع أي بند إلى `CLOSED` دون دليل قابل لإعادة التشغيل.

**المستودع:** `mosamiryamany-hub/opscore-platform`  
**فرع المراجعة الحالي:** `governance/ledger-main-pointer-after-868-20261211` (PR #869)
**نقطة أساس main الحالية:** `62b2063ee57b16e9af44d80a60053b0f1713bd82`  
**نقطة الأساس:** `39b5370103421a1d1d9bc4649cea514cea3849d7`  
**مرجع التنفيذ:** PR #858 مدمج (أدلة Team 3)؛ PR #868 يضيف ربط Branding بسياق المؤسسة الموثق.  
**الحالة العامة:** تنفيذ الكود الموجود موثق؛ أضيف Tenant-scoped branding إلى `/api/v1/me` باستخدام سياق المؤسسة الموثق. تم إثبات فصل مشروع Demo وTenant A/B على PostgreSQL 18 disposable CI؛ لا تزال DNS/TLS والأجهزة وقبول العميل الخارجي غير معتمدة.

## مصفوفة البنود

| البند | النطاق | الحالة على هذا الفرع | دليل قابل لإعادة التحقق | الحد المتبقي |
|---:|---|---|---|---|
| 160 | مراجعة PR #497 لـBranding وMobile Origin | `PASS — source review` | PR #497 مغلق وغير مدمج؛ التنفيذ الحالي موجود في `backend/src/branding-config.js` و`mobile/src/server-config.js`؛ اختبار `team3_white_label_demo_contract.test.js` | لا يوجد نقل wholesale من الفرع القديم |
| 161 | أصول White-label | `PARTIAL` | `backend/branding.config.json`، `backend/src/branding-config.js`، `backend/web/branding.js`، `backend/web/index.html`، `backend/web/portal.html`، واختبارات Branding | أصل الشعار المنشور ومسارات CDN النهائية يحتاجان تحقق نشر فعلي |
| 162 | منع Branding bleed | `PARTIAL — tenant mapping implemented; adversarial runtime acceptance pending` | `loadTenantBranding(organizationId)` يقرأ mapping من `OPSC_TENANT_BRANDING_JSON`، و`GET /api/v1/me` يعيد branding للمؤسسة من سياق الجلسة الموثق؛ العميل لا يطلب العلامة من health العام | يلزم نشر mapping منفصل لكل مؤسسة، واختبار جلسات A/B متزامنة وcache/CDN وعدم وجود fallback عابر للمؤسسات |
| 163 | Domains وCertificates متعددة العملاء | `PARTIAL — implementation foundation; external DNS/TLS pending` | PRs #858/#868 تنفذ tenant-scoped branding من سياق المؤسسة الموثق؛ لا يوجد ادعاء اعتماد نطاق أو شهادة | DNS، CNAME/ACME، إصدار TLS وملكية النطاق لكل عميل تحتاج تنفيذًا وتسجيلًا خارجيًا |
| 164 | QR Mobile Setup لكل عميل | `PASS — source contract` | `mobile/src/server-config.js` و`mobile/scripts/server-config.test.js`؛ origin HTTPS فقط، invite roundtrip، ومنع تغيير origin أثناء الجلسة | اختبار جهاز حقيقي ومسح كاميرا وشهادة منشورة لكل عميل |
| 165 | Demo Sandbox معزول | `PASS — isolated Neon project/branch verified` | مشروع `opscore-customer-demo` (`delicate-lake-72003710`) منفصل عن مشروع `opscore-production` (`summer-leaf-18448271`)؛ الفرع `demo-app-acceptance-2026-11-25` (`br-divine-pine-bci896ws`) غير افتراضي وغير primary، وقاعدة `opscore_demo` تحوي بيانات synthetic فقط بحسب فحص catalog read-only | هذا يغلق فصل البيئة فقط؛ فرع Demo متأخر 7 migrations عن main الحالي، ولا يعني قبول مشتري أو Production |
| 166 | Tenant A/B isolation demo | `PASS — disposable PostgreSQL 18 CI` | PR #869 merge ref `e1e82c01665f20d47024148971ec558461c6b1c7`, workflow `48753615140`/job `149875315032`: 346/346 unauthenticated denials، 101/101 foreign-ID denials، 12/12 cross-tenant fixture checks؛ signed tenant route coverage 67/67؛ fixture residue صفر؛ artifact `16503897915` | CI demo فقط؛ `productionCertification=false`، ولا توجد شهادة Production أو قبول عميل |
| 167 | بيانات Demo واقعية قابلة لإعادة التهيئة | `PARTIAL — seeded data present; current-main reseed blocked by migration drift` | فرع Demo الفعلي يحتوي مؤسسة واحدة و4 مستخدمين/عضويات (owner/manager/member/viewer) وعميلًا وموقعًا وأصلًا وأمر عمل synthetic؛ لكن `schema_migrations=79` مقابل 86 migration في main الحالي، والملفات 081 و081a و082–086 غير مطبقة. `seed-demo-postgres.js` يفشل مغلقًا عند اختلاف العدد | يلزم تطبيق migrations 081–086 على فرع Demo المعزول ثم إعادة تشغيل مسار `ALREADY_SEEDED_VERIFIED`؛ لم تُنفذ أي كتابة على Neon |
| 168 | Wipe/Seed على Demo فقط | `PASS — current-main source and CI guards` | run `48750550363`/job `149864928465`: current-main backend suite 290 files، 1,535 tests، 1,511 pass، 0 fail، 24 explicit skips؛ seed/cleanup guards ترفض Production وتتطلب confirmation | لا يثبت هذا وحده صلاحيات حساب Neon السحابي أو تنفيذ wipe حي |
| 169 | منع Global Wipe لبيانات Production | `PASS — current-main guard and CI evidence` | run `48750550363`/job `149864928465` على main؛ `clean-demo-data.js` يرفض `NODE_ENV=production`، ويتطلب تأكيدًا صريحًا، ويحذف شجرة مرفقات Demo المحلية فقط؛ suite 0 failures | صلاحيات cloud IAM منفصلة تظل مطلوبة؛ لا يوجد تنفيذ حذف Production |
| 170 | عزل المستخدمين والأدوار والملفات والخرائط والإشعارات | `PARTIAL — broad PostgreSQL matrix; notification row fixture missing` | workflow `48753615140`/job `149875315032`: 346/346 unauthenticated، 101/101 foreign-ID، 12/12 cross-tenant fixture؛ signed route coverage 67/67 يتضمن attachment isolation وmap viewport وrole-bound routes | يلزم fixture حقيقي لإشعار Tenant A وإثبات أن Tenant B لا يستطيع عرضه أو تغيير حالته؛ بعدها يعاد تشغيل matrix. Production remains `NOT_CERTIFIED` |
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
