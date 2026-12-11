# Team 3 evidence record

هذا السجل يصف أوامر التحقق الخاصة بالفرع `team-3/white-label-tenant-demo-closure`.

## أوامر الاختبار

```sh
npm --prefix backend run test:node -- --test-name-pattern='branding|demo|buyer|team 3'
node --test mobile/scripts/server-config.test.js
```

لإنتاج تقرير عزل PostgreSQL disposable:

```sh
OPSC_WRITE_EVIDENCE=1 OPSC_PG_TEST_URL='postgresql://<disposable-target>' \
  node --test backend/test/tenant-isolation-matrix.test.js
```

يجب أن يبقى `productionCertification` بقيمة `false` حتى بعد نجاح الاختبار. لا تسجل عنوان الاتصال السري في الأدلة أو التعليقات.

## حواجز Production

```sh
NODE_ENV=production node backend/scripts/seed-demo.js
NODE_ENV=production OPSC_DEMO_CLEANUP=CONFIRM \
  node backend/scripts/clean-demo-data.js
```

الأمران متوقع أن يفشلا برسالتي `DEMO_SEED_FORBIDDEN_IN_PRODUCTION` و`DEMO_DATA_CLEANUP_BLOCKED_IN_PRODUCTION`.

## نتيجة هذه الجولة

تمت إضافة عقد اختبار الفريق وتوثيق المصفوفة. لم يتم تعديل `main` أو `docs/baseline/closure/OPSCORE_242_RECONCILIATION.json`، ولم يتم تشغيل Wipe على Production، ولم يتم ادعاء اعتماد DNS أو Certificate خارجي.

## نتائج التنفيذ على نقطة الأساس والفرع

- مجموعة اختبارات Team 3 المحددة: **31 PASS، 1 SKIP، 0 FAIL**. الـSKIP هو اختبار PostgreSQL isolation matrix بسبب عدم توفير `OPSC_PG_TEST_URL` أو `OPSC_PG_ACCEPTANCE_URL`.
- اختبار الفريق الجديد منفردًا: **6 PASS، 0 FAIL**.
- Mobile server-config: **7 PASS، 0 FAIL**.
- المشغل الكامل `backend/test/release-test-runner.js`: خرج من العملية بحالة 0، لكنه سجل **1406 PASS، 32 FAIL، 19 SKIP**. الفشل في اختبارات عامة خارج نطاق Team 3، ومنها محلل YAML لصلاحيات Team 5 ومتطلبات `GITHUB_RUN_ID`/`GITHUB_RUN_ATTEMPT`. لم تُنسب هذه النتائج إلى تغييرات Team 3.
- لم يبقَ في شجرة العمل أي artifact مولد من الاختبارات العامة. التغييرات المقصودة محصورة في اختبار الفريق وملفات `docs/team-3/`.
