# تقرير تحقق الفريق الرابع — التراخيص وسلسلة التوريد والإصدارات والاختبارات

**التاريخ:** 2026-12-11  
**المستودع:** `mosamiryamany-hub/opscore-platform`  
**الفرع:** `team-4/release-legal-verification-closure`  
**نقطة الأساس المطلوبة:** `979a9b812ac8c4de836d0d436c208a970fe05b7d`  
**رأس `main` عند الفحص الأول:** `19e9ab2d131c39651042c51d98c54e97bdf1f851`
**رأس `main` عند المزامنة النهائية:** `cb8af8171b657b9a37c90aa7dcab7909c5855626`
**رأس الكود الذي شملته فحوص CI التفصيلية:** `9ce976571a360c77fb24a0e97f7dec731e1e4879`
**حالة الإغلاق:** **غير مغلق — توجد موانع موثقة أدناه. لا يُعلن CLOSED.**

## الخلاصة التنفيذية

أُنشئ الفرع من SHA الإلزامي ثم دُمجت تحديثات `main` من الفرق 3 و2 و1 (آخرها `cb8af81`) دون تعديل ملفاتهم. فُحصت ملفات SBOM والـlockfiles قبل التجديد. أُعيد توليد SBOM ومرّت بوابة إعادة الإنتاج البايتية والتحقق من المخزون. فحوص `npm audit` على root وbackend وmobile أعادت صفر ثغرات. على مصدر PR النهائي `9ce9765` نجحت GitHub Actions `verify`، وأحصت 290 ملف Backend و1,545 اختبارًا: 1,521 ناجحًا، صفر فشل، و24 skip موثقًا في 20 ملفًا؛ كما نجحت CodeQL والشيكات المطلوبة الثلاثة. إجمالي حالات PR كان 16 نجاحًا و6 حالات تخطٍ مشروطة و0 فشل/معلّق. فحص Trivy شمل كل صور Docker/Compose المكتشفة وعددها 14، وأظهر 60 حالة حرجة و1,285 عالية؛ لذلك لا تُعامل نتيجة تدقيق الحزم الصفرية على أنها خلوّ سلسلة التوريد من المخاطر.

المستودع يصرّح صراحةً بأن مخزون التراخيص ليس تخليصًا قانونيًا، وأن حزم الطرف الأول غير مرخصة. لذلك لا يثبت هذا التقرير أي حق توزيع تجاري، ولا يثبت سلسلة `Commit → Build → Artifact → Deploy` لمرشح هذا الفرع، ولا يوفر توقيعًا أو provenance لهذا المرشح. تفاصيل صور الحاويات في [تقرير Trivy بصيغة JSON](../security/TEAM4_CONTAINER_SCAN_2026-12-11.json)، والـmanifest المرتبط بمدخلات نقطة الأساس في [ملف Release Manifest](TEAM4_RELEASE_MANIFEST_2026-12-11.json).

## مصفوفة البنود الـ19

| البند | الحالة | النتيجة والأدلة / ما بقي |
|---:|---|---|
| 190 | **تم تقنيًا** | فُحصت lockfiles أولًا، ثم أُعيد توليد `docs/sbom/opscore-v0.11.62.cyclonedx.json` والتحقق منه. CycloneDX 1.6، عدد 534 مكوّنًا و279 سجل اعتماد. إعادة التوليد حتمية وبايتات الناتج مطابقة للنسخة الملتزمة؛ لم يظهر فرق لأن الملف الحالي كان مطابقًا بالفعل. |
| 191 | **جزئي / مانع قانوني** | روجعت `NOTICE` وملف مخزون التراخيص. الملفان ينصان على أن جمع نصوص/NOTICE الطرف الثالث غير مكتمل وأن المراجعة القانونية المطلوبة لم تُجرَ. لا يجوز اعتبار هذه المراجعة موافقة توزيع. |
| 192 | **تم** | الوثائق تفصل بين SBOM بوصفه جردًا تقنيًا وبين الموافقة القانونية؛ حالة المخزون `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`. |
| 193 | **تم** | يوجد مكوّنان بتعبير ترخيص `NONE` في المخزون؛ وهما حزم OpsCore الأولى `opscore-starter` و`opscore-mobile`. لم يُخترع لهما ترخيص، وتظل الحزم `UNLICENSED`/محفوظة الحقوق. |
| 194 | **جزئي / يتطلب إثباتًا خارجيًا** | فُحصت الأصول المتعقبة: شعار SVG وأيقونة PNG؛ لم يُعثر على ملفات خطوط أو خرائط/tiles مُضمّنة في شجرة المصدر. إعداد الخريطة الافتراضي بلا مزود tiles. لا يمكن من الشجرة وحدها إثبات عقود مزود خرائط يختاره العميل أو حقوق الأصول الخارجية/التجارية غير المودعة. |
| 195 | **مانع أمني مفتوح** | `npm audit` على root/backend/mobile: صفر (بما في ذلك critical/high). لكن Trivy على 14/14 صورة: **60 critical و1,285 high** كعدد نتائج/حالات مكوّنات، مع medium/low/unknown موثقة في تقرير JSON. تشمل المراجع صور تشغيل وPostgres/PostGIS ومراقبة؛ لم تُعدّل ملفات Docker/Compose التي ليست ضمن ملكية الفريق. يلزم فرز applicability وتحديث الصور من مالكيها ثم إعادة الفحص. |
| 197 | **جزئي** | Workflow الإصدار القائم يوقّع الأرشيف عبر Sigstore/Cosign keyless OIDC ويتحقق من هوية الشهادة والناشر ويرفض ملفًا معدّلًا وهوية خاطئة. اجتاز PR فحص قبول Cosign keyless، لكنه لا يصدر توقيعًا/attestation لأرشيف إصدار فعلي لهذا المرشح. كما يصرّح الـworkflow أن هذا ليس in-toto/SLSA provenance predicate. |
| 198 | **جزئي / يتطلب مسؤول إعدادات** | القضية #559 مغلقة وتوثق نقل استهلاك مفتاح التوقيع إلى GitHub `production` Environment secret، مع متطلب تطابقه مع قيمة Vercel. لم تُقرأ مفاتيح خاصة ولم يُكشف أي سر، لكن لا يمكن إثبات تطابق مخزني GitHub وVercel أو حساسية قيمة Vercel من دون اعتماد إداري. اتصال Vercel غير موثق/غير مصادق في الجلسة. |
| 199 | **غير مثبت** | لم يُنشأ artifact محدد لهذا المرشح ولم تتوفر أدلة نشر مرتبطة به؛ استعلام GitHub deployments عن SHA الأساس ورأس `main` لم يُرجع سجل نشر. تعذر التحقق المستقل من Vercel. لا ندعي سلسلة `Commit → Build → Artifact → Deploy`. |
| 200 | **جزئي** | أُنشئ [manifest تحقق جديد](TEAM4_RELEASE_MANIFEST_2026-12-11.json) يربط lockfiles وSBOM ونتائج الاختبار بـSHA مصدر الكود الذي اجتاز CI (`9ce9765`) ويدرج digests. يصرح الملف بأنه **ليس** manifest لأرشيف مبني أو منشور؛ يلزم manifest إصدار فعلي مع hash الأرشيف. |
| 201 | **جزئي** | ثبتت إعادة الإنتاج الحتمية للـSBOM ومطابقته byte-for-byte للمخزون. لم يُبنَ أرشيف إطلاق مستقل مرتين للمقارنة، لذلك لم تثبت إعادة إنتاج build كامل. |
| 202 | **جزئي** | عقد الاختبارات والـworkflow القائمين يغطيان `cosign verify-blob` واختبارات رفض التلاعب/الموقّع الخاطئ، واجتاز PR فحص قبول Cosign. لم يوجد تنزيل لأرشيف إصدار فعلي من مرشح هذا PR للتحقق منه. |
| 203 | **تم توثيقيًا** | أضيفت [سياسة الإصدارات والدعم](SUPPORT_AND_VERSION_POLICY.md): SemVer، وضع 0.x ما قبل 1.0، دعم أحدث إصدار مستقر فقط ما لم يُعلن فرع دعم، لا backports مضمونة أو SLA. السياسة تشغيلية ولا تنشئ ضمانًا أو ترخيصًا تجاريًا. |
| 220 | **اجتاز على رأس PR مع skips موثقة** | تقرير التشغيل المحلي السابق: **283 ملفًا، 1,533 حالة، 1,513 ناجحة، صفر فشل، 20 متخطاة**؛ وبعد دمج تحديثات الفرق 1–3 اجتاز `verify` على `9ce9765`: **290 ملفًا، 1,545 حالة، 1,521 ناجحة، صفر فشل، 24 متخطاة في 20 ملفًا، صفر TODO أو حالات غير محسوبة**؛ الحالة `PASS_WITH_SKIPS`. يثبت سجل CI هذه الأعداد؛ أما ملف JSON المحلي وبصمته فيسجلان التشغيل المحلي السابق ولا يُقدمان كملف artifact CI. |
| 221 | **اجتاز محليًا؛ تحقق CI الحالي ناجح** | Mobile/PWA: التشغيل المحلي وثّق 33/33 ناجحة، صفر فشل/skip مع نجاح `mobile/scripts/verify-mobile.js` وفحوص اتساق الإصدار. على مصدر PR `9ce9765` نجح CI `verify` بما في ذلك mobile source/contract checks وتدقيق الاعتمادات؛ تغييرات main المدمجة لم تعدّل ملفات Mobile/PWA. |
| 227 | **جزئي / مانع أمني** | على مصدر PR `9ce9765` نجح `verify` وCodeQL (Actions، JavaScript/TypeScript، Python) وشيك الأمان/المراقبة، كما نجح تدقيق npm في CI. لكن نتائج Trivy الحرجة/العالية تمنع اعتبار سلسلة التوريد نظيفة؛ تدقيق npm لا يغطي صور الحاويات. |
| 228 | **اجتاز الشيكات المطلوبة؛ الإصدار غير معتمد** | على مصدر PR `9ce9765` نجحت contexts المطلوبة حرفيًا: `verify`، `vercel-contract-verify`، `isolated-postgres-rls-and-http-acceptance`. إجمالي PR: 16 نجاحًا، صفر فشل، صفر pending، و6 skips مشروطة. شملت الـskips: deploy الإنتاجي (manual dispatch على main مع تفويض)، Neon Preview migration/HTTP (قائمة فروع محددة)، production Neon PITR probe (قائمة فروع محددة)، وself-hosted Compose fresh DB (main أو فروع محددة)؛ لم تُخفَ إخفاقات، وهذه التخطيّات لا تثبت نشرًا إنتاجيًا أو PITR. الحماية لم تُغيّر. |
| 229 | **اجتاز مع تسجيل** | بوابة `backend/scripts/no-hidden-failure-gate.js`: `scanned_hits=33 allowlisted=33 new=0`. سجلات CI النهائية أحصت الاختبارات والـskips وأظهرت صفر فشل و0 TODO/غير محسوب؛ لم يُضف Skip أو استثناء لتجاوز فشل، وسجل الـallowlist القائم لم يُعدّل. |
| 230 | **اجتاز بعد تحديث main** | بعد دمج تحديثات main للفرق 1–3، أُعيد تشغيل GitHub `verify` وRequired Checks وCodeQL على مصدر PR `9ce9765`؛ نجحت دون فشل. يختلف تقرير تشغيل CI النهائي (290/1,545/24 skips) عن تقرير التشغيل المحلي السابق (283/1,533/20 skips)، وكلاهما موثق دون خلط بينهما. |

## تسجيل الـskips والفشل

لم تُخفَ skips. تقرير التشغيل المحلي سجّل 20 skip في 15 ملفًا. أما `verify` على مصدر PR `9ce9765` فسجّل 24 skip في 20 ملفًا: `admin-route-rbac-matrix.test.js`، `firewall-rate-limit-postgres.test.js`، `postgres-commercial-acceptance-http.test.js`، `postgres-definer-proconfig-live.test.js`، `postgres-pg-database-tenant-exception-live.test.js`، `postgres-tenant-pool-poison-isolation.test.js`، `postgres-tenant-rls-live-isolation.test.js`، `privilege-review-gate.test.js`، `section2-item17-session-guc-scope.test.js`، `section2-item21-rls-catalog-live.test.js`، `section2-item22-role-privileges-live.test.js`، `section2-item26-function-execute-gate.test.js`، `self-hosted-compose-resolved-secret-boundary.test.js`، `team1_item14_pool_poison_realpg.test.js`، `team1_item15_crash_mid_bind_realpg.test.js`، `team1_item26_public_execute_catalog_realpg.test.js`، `team1_item29_hmac_key_lifecycle_realpg.test.js`، `team1_item40_fk_integrity_realpg.test.js`، `team1_item42_ownership_contract_realpg.test.js`، و`tenant-isolation-matrix.test.js`. |

تتعلق شروط اختبارات Backend المتخطاة بتشغيل قواعد بيانات/تكاملات حية أو بإعدادات عزل خاصة (منها `DATABASE_URL` و`OPSC_ADMIN_ROUTE_MATRIX_ISOLATED=1`). أما skips الـActions الستة فهي شروط workflow محددة أعلاه، لا إخفاقات. نجح اختبار PostgreSQL المعزول المطلوب على رأس PR. المحاولة المحلية الأولى أظهرت فشلًا/timeout بسبب بيئة التشغيل؛ لم يُجرَ Skip لتجاوزها، بل ثُبت Ruby محليًا، وزُوّدت قيم runner الاختبارية اللازمة، وخُفّض التوازي، ثم أعيدت المجموعة وسُجلت النتيجة أعلاه.

## حالة الفحوص على GitHub والحماية

- الـSHA المطلوب `979a9b8…` كان سلفًا مباشرًا لـ`main` عند `19e9ab2…`. ضُمّنت تحديثات الفرق 3 و2 و1 حتى `cb8af81` في فرع الفريق الرابع دون تعديل ملفاتهم؛ مصدر الكود الذي اجتاز `verify` هو `9ce976571a360c77fb24a0e97f7dec731e1e4879`.
- على مصدر PR النهائي اكتملت Actions: **16 نجاحًا، 0 فشل، 0 pending، 6 skips مشروطة**. نجحت تحديدًا `verify` و`vercel-contract-verify` و`isolated-postgres-rls-and-http-acceptance`، إضافة إلى CodeQL وCosign PR acceptance. سجل النتيجة على [PR #862](https://github.com/mosamiryamany-hub/opscore-platform/pull/862) وتعليق توثيق حالات التخطي متاح [هنا](https://github.com/mosamiryamany-hub/opscore-platform/pull/862#issuecomment-7614013533).
- ruleset `protect-main` نشط بفرض صارم، ويتطلب `verify` و`vercel-contract-verify` و`isolated-postgres-rls-and-http-acceptance`؛ لا يوجد bypass actor. لم تُعدّل أي حماية.
- حالة PR لا تزال Draft وغير مدمجة. نجاح Required Checks لا يحل موانع CVE أو المراجعة القانونية أو التوقيع/النشر التي تبقى موثقة أدناه.

## ما لا يمكن إثباته بهذا العمل

لا يمكن إثبات الموافقة القانونية أو اكتمال نصوص الإشعارات وحقوق جميع مكونات MPL-2.0 وCC-BY-4.0 والتراخيص البديلة، أو حقوق الخطوط/الخرائط/الأصول التي يختارها العميل، من دون مراجعة صاحب الحقوق/مستشار قانوني ومزودي الخدمات. رغم نجاح فحوص PR، لا يمكن إثبات تطابق سر #559 أو إعداد Vercel، ولا يوجد إصدار Sigstore/attestation لأرشيف فعلي للمرشح؛ يلزم اتصال Vercel موثق وتشغيل release workflow المصرح. ولا يمكن إثبات نشر مرشح PR في Production قبل نشر منفصل مصرح به وأدلة تحقق مستقلة.

**قرار التقرير:** هذه الوثيقة ومرفقاتها تسجل ما اجتاز وما بقي؛ لا تمنح ترخيصًا، ولا تعني الموافقة على إصدار تجاري، ولا تصنف البنود جميعها على أنها مغلقة. لا دمج ما دامت نتائج CVE الحرجة/العالية وبراهين الترخيص/التوقيع/النشر المطلوبة غير محسومة، ولا تُغيّر إعدادات الحماية لتجاوز ذلك.
