# تكليف إعادة التحقق — بنود Self-Hosted 87–96 إلى Team 4

**التاريخ:** 2026-12-12  
**مرجع main عند إعداد التكليف:** `8e64ebef8848aedcb958f9404bd4b5c172676e8b`  
**مصدر الحالات:** `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json`  
**الغرض:** إعادة إثبات الأدلة القديمة على main الحالي، وليس إعادة تخصيص 10 بنود BLOCKED.

## 1. تصحيح الحالة والنطاق

البنود 87–96 ليست BLOCKED في ledger الحالي. حالات الصفوف هي:

| البند | الحالة الحالية | عنوان البند |
|---:|---|---|
| 87 | CLOSED | Network isolation no public PG |
| 88 | CLOSED | Internal TLS cert chain |
| 89 | PARTIAL | Disk full/DNS/network/DB down |
| 90 | CLOSED | Health checks restart policies |
| 91 | PARTIAL | CPU/mem/disk/conn limits |
| 92 | PARTIAL | Pooling + RLS + txn context |
| 93 | CLOSED | Resource limits log rotation |
| 94 | CLOSED | No mandatory Neon/Vercel for self-hosted |
| 95 | CLOSED | Separate hosted vs buyer self-hosted |
| 96 | CLOSED | Config validation before start |

**المجموع: 7 CLOSED و3 PARTIAL و0 OPEN و0 BLOCKED.**

وجد التدقيق أن evidence في صفوف البنود العشرة ما زال يذكر أن Docker لم يكن متاحًا وأن قبول CI السابق تاريخي ولم يُعد تشغيله على الرأس الحالي. كما أن تقرير Section 5 المؤرخ 2026-12-05 يعلن CLOSED على نطاق أوسع من الأدلة التي يثبتها. لذلك لا تُعامل الحالة CLOSED كدليل بديل، ولا يُفترض أن البنود العشرة كلها محجوبة.

## 2. قرار الملكية

بعد دمج هذا التكليف، يتولى **Team 4 — Self-Hosted Runtime Revalidation** إعادة التحقق من الأدلة للبنود 87–96 فقط، مع عدم تعديل حالات ledger.

- لا ينقل هذا التكليف أي بند BLOCKED؛ لا يوجد BLOCKED بين 87–96 حاليًا.
- Team 2 يحتفظ ببنود BLOCKED الفعلية المخصصة له في أمر الـ44 بندًا: 84 و97–100 و179 و205 و206.
- Team 4 لا يبدأ العمل قبل دمج هذا التكليف واعتماد المنسق له.
- لا يملك Team 4 تعديل ملفات/فروع الفرق الأخرى أو ملفات ledger المركزية.
- إذا اكتُشف عيب برمجي، يُفتح PR منفصل يحدد الملفات المملوكة ويخضع لمراجعة التكامل؛ لا يُخفى الإصلاح داخل تقرير الأدلة.

## 3. معايير إعادة التحقق

| البند | المطلوب على main الحالي | الدليل الإلزامي |
|---:|---|---|
| 87 | إثبات أن PostgreSQL غير مكشوف للعامة وأن اتصال التطبيق الداخلي يعمل | فحص منافذ من خارج المضيف وداخله، إعدادات bind/network، وسجلات خام مرتبطة بالـSHA |
| 88 | اختبار سلسلة TLS الداخلية ورفض الشهادة المنتهية/غير الموثوقة/الخاطئة الاسم | عميل PostgreSQL فعلي مع verify-full، CA chain، وحالات نجاح وفشل موثقة |
| 89 | حقن disk-full وDNS/network/DB outage كل حالة منفصلة | قياسات health/readiness، سلوك retry/recovery، سجلات عدم فقد بيانات، ونتيجة PASS/FAIL لكل fault |
| 90 | فحص health checks وسياسات restart لكل خدمة طويلة العمر | إعدادات الحاويات الفعلية، kill/recreate، وعودة الخدمة والبيانات |
| 91 | إثبات حدود CPU/memory/disk/connections مفروضة فعليًا | إعدادات runtime المطبقة، saturation tests، قياسات الموارد، وسلوك fail-safe |
| 92 | اختبار pool فعلي متعدد المستأجرين مع RLS وسياق معاملة موقع | تزامن tenant A/B على اتصالات معاد استخدامها؛ إثبات عدم تسرب السياق بعد commit/rollback/release |
| 93 | اختبار log rotation وحدود الحجم والاحتفاظ | تدوير فعلي للسجلات، حد القرص، وعدم تسرب الأسرار أو البيانات الحساسة |
| 94 | تشغيل self-hosted دون اعتماد إلزامي على Neon/Vercel | بيئة نظيفة بلا مفاتيح hosted control-plane؛ إثبات readiness والوظائف الأساسية |
| 95 | اختبار الفصل بين hosted وbuyer self-hosted profiles | مصفوفة إعدادات لكل profile، مع إثبات أن إعدادات hosted لا تصبح متطلبات خفية للـself-hosted |
| 96 | preflight قبل startup | حالات ناقصة/خاطئة/غير آمنة/متناقضة تفشل قبل readiness؛ إعداد صالح يمر |

## 4. ضوابط العمل والأدلة

1. فرع Team 4 مستقل ومنشأ من أحدث main بعد دمج التكليف.
2. أعد تشغيل الاختبارات على الرأس الحالي؛ لا تستخدم run قديمًا كدليل current-head.
3. لكل بند: الأمر، البيئة، التاريخ، SHA، workflow/run/job أو host identity، النتيجة الخام، وhashes للملفات.
4. فرّق بين source contract وCI runner وhost acceptance؛ لا تصف CI بأنه buyer-host acceptance.
5. لا تختبر على Production ولا تكشف أسرارًا. استخدم بيئة معزولة ومصرحًا بها.
6. أخرج تقريرًا يبين لكل بند: **revalidated PASS / FAIL / evidence gap**. لا تغيّر ledger status؛ ارفع توصية مسببّة للمنسق.
7. أي بند CLOSED لا يعاد إغلاقه إداريًا؛ المطلوب إعادة إثباته أو تسجيل تناقضه ليحسمه منسق الإغلاق.

## 5. شرط إنهاء التكليف

لا يُعتبر هذا التكليف منتهيًا بدمج PR أو نجاح CI فقط. ينتهي عندما تكون البنود العشرة كلها مرتبطة بأدلة حالية قابلة لإعادة الإنتاج، ويُحسم كل تناقض في evidence، ويصدر منسق الإغلاق قرارًا منفصلًا بشأن أي تغيير محتمل للحالة.
