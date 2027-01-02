# OPEN ITEMS REGISTER — 2027-01-02
الصيغة: Item ID | الحالة | السبب الجذري | الفرع | Commit SHA | الاختبار | Run ID | النتيجة | الدليل | المتبقي

| Item ID | الحالة | السبب الجذري | الفرع | Commit SHA | الاختبار | Run ID | النتيجة | الدليل | المتبقي |
|---|---|---|---|---|---|---|---|---|---|
| AUTH-CI-1259 | VERIFIED | — | fix/auth-closure-hardening-20261224 | f6bf894 | check-runs (9) | — | 9/9 success | GitHub check-runs API | — |
| AUTH-OTP-NEGATIVE | VERIFIED | — | (production probe) | dpl_EHuQCrsa (deploy) | curl live: wrong/expired/reused/flood | — | 401/401/401/429 | this session transcript | — |
| AUTH-OTP-DELIVERY | CONFIRMED | — | — | — | Resend send + owner screenshot | — | delivered | msg id 01a2aa2b…; screenshot | — |
| AUTH-SESSION-OWNER-LOGIN | EXTERNAL BLOCKER | إدخال رمز OTP من واجهة التطبيق فعل العميل فقط | — | — | manual E2E | — | pending | — | تأكيد ظهور __Host-opscore_session |
| I18N-68-KEYING | IMPLEMENTED | نصوص ثابتة بلا data-i18n | feat/web-sections-portal-warehouse-store-20270101 | 822694d | i18n-strict-coverage | — | partial (بقايا مفاتيح يتيمة) | سجلات audit بالجلسة | تحويل الحالة إلى VERIFIED بعد أخضر صارم |
| I18N-CC-89-CONTRACT | UNRESOLVED | تسريب visible.* إلى كتالوجات CC (89 مفتاحًا) | feat/web-sections… | 822694d | contact_center_i18n(+completion) | — | fail ثم 9/9,7/7 بعد الاسترجاع | سجلات الجلسة | كوميت مشترك يريح العقدَين معًا |
| GIS-SUPPLY-TAB (warehouse-tab-home) | UNVERIFIED | focus/selected لا يثبتان عند تفعيل التبويب | — | — | UI Browser & Accessibility | — | browser-a11y fail على PR-1374 | check-runs snapshot 2027-01-02 | قراءة supply-chain.html + إصلاح + اختبار منع تكرار |
| API-ROUTE-477 | UNVERIFIED | تعارض جرد فعلي/سياسة قبول (476→477) | fix/i18n-598-green-20270102 (base of PR-1374) | 80c5586 | production-api-route-acceptance-policy | — | fail: SonarCloud + browser-a11y فقط | check-runs snapshot | التحقق من 477 فريدًا + GET map/geocode |
| MOBILE-WS-GHSAx3 | UNVERIFIED | ws والاعتماديات: GHSA-rx28-c24c-x234, GHSA-w7p6-25gg-jppr, GHSA-8862-65x6-997w | (mobile workspace) | — | mobile-audit / Android release / iOS archive | — | لم يُنفذ على SHA حديث | — | مسح اعتماديات + fail-closed gate |
| PROD-HOLD-16 | UNRESOLVED | مجموعة Production Hold + installer contract تفشل عبر فروع متعددة | — | — | Production Hold (16 tests) | — | failure على 1372/1373 | check-runs snapshot | تشخيص أول سطر أحمر |
| VERCEL-SOURCE-VERIFY | EXTERNAL BLOCKER | فشل provisioning سابق (فوترة) — المؤكد أنه ما يزال يفشل اليوم على 1372/1373 | — | — | vercel-source-verify | — | failure | check-runs snapshot | إعادة تشغيل بعد استقرار الفوترة |
| SONAR-PR-GATE | UNRESOLVED | فحص SonarCloud يفشل على رؤوس PRs الثلاثة | — | — | SonarCloud Code Analysis | — | failure ×3 | check-runs snapshot | قراءة تقرير Sonar على كل رأس |
| ACCEPT-DB-RLS | EXTERNAL BLOCKER | لا يمكن الوصول لقاعدة القبول بلا رابط neondb_owner | — | — | migrations+RLS+TenantA/B | — | لم يُنفذ | — | لصق Connection String من لوحة Neon |
| MERGE-MAIN | EXTERNAL BLOCKER | قاعدة protect-main — الدمج بقرار المالك | — | — | — | — | — | — | موافقة صريحة |
