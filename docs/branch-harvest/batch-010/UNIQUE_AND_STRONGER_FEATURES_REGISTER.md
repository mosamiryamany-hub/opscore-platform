# سجل الميزات الفريدة والأقوى — الدفعة 010 (181–200)

> **نتيجة صريحة:** لا توجد في الفروع العشرين أي ميزة `UNIQUE_COMPLETE` ولا `UNIQUE_PARTIAL` ولا `BRANCH_STRONGER` قابلة للإثبات. كل ملف «فريد» ظاهرياً إما مطابق بايتياً على `main`، أو نسخة أقدم من ملف `main` أكبر منه.

## 1. لا ميزة فريدة مكتملة

| # | الفرع | ما ظُنّ فريداً | دليل الاستبعاد |
|---|---|---|---|
| 181 | `fix/mobile-login-aura-overflow-20261214` | `overflow:'hidden'` في LoginGate | blob مطابق `IDENTICAL` على `main` |
| 187 | `fix/neon-preview-auth-bootstrap-20261213` | `render-preview-migration-role-password-sql.js` + اختبار الترتيب | كلاهما `IDENTICAL` على `main` |
| 190/191 | `fix/owner-approval-retry-*` | منطق إعادة محاولة موافقة المالك | `owner-approval-login.js` + اختباره `IDENTICAL` |
| 193/194/195 | `fix/postgres-env-ca-file-*` | دعم TLS root CA | الملفات الثلاثة `IDENTICAL` |
| 200 | `fix/read-only-migration-ledger-attestation-2026-11-12` | `057_read_only_runtime_migration_ledger_attestation.sql` | الـSQL `IDENTICAL` على `main` |
| 188 | `fix/neon-preview-empty-http-db-20261214` | قواعد قبول HTTP نظيفة + APK معاينة | 5 من 6 ملفات `IDENTICAL` |

## 2. تنفيذات `main` أقوى (لا تُنقل)

| # | الفرع | ما لدى `main` ولا يوجد في الفرع | حجم الفرق |
|---|---|---|---|
| 197 | `fix/production-hold-staged-gate-20261115` | `workflow_dispatch` بـ`run_mode` + `AUTHORIZE_PRODUCTION_RELEASE` + `concurrency` معزول للـPR | الفرع أنقص 1322 سطراً |
| 199 | `fix/production-work-order-isolation-probe-guardrails-20261203` | `safeHttpErrorCode()` + تمرير `extraHeaders` + مهلة 30s | الفرع أنقص 55 سطراً |
| 183/189 | `fix/neon-pitr-sequential-branch-capacity` / `-one-slot-rebased` | `evidenceDigestV1` (HMAC) + `redactCredentials()` + `safeReason()` بقائمة ثابتة | الفرع أنقص 383 سطراً |
| 182 | `fix/neon-migration-target-identity-guard-20261115` | التحقق من هوية هدف الهجرة بعد التقسية | الفرع أنقص 451 سطراً |
| 198 | `fix/production-release-gates-and-migration-verification-20261116` | خمسة workflows بنسخ أحدث | 6 من 8 ملفات أصغر |
| 200 | `fix/read-only-migration-ledger-attestation-2026-11-12` | preflight/route/تشخيص بنسخ أكبر | −704 و−388 و−114 سطراً |

## 3. البند المعلق الوحيد

`192` — `fix/postgres-autopilot-schema-20261113`: `059_operational_autopilot_tables.sql` على الفرع أكبر بـ**220 سطراً** من نفس المسار على `main`، و`postgres-operational-autopilot-schema.test.js` أكبر بـ46 سطراً. هذا هو الأثر الوحيد في الدفعة الذي قد يحمل محتوى غير موجود على `main`، ولم يُثبت بعد ولا يجوز اعتباره ميزة حتى يُقارن الـSQL سطراً بسطر ويُبحث عن جداول autopilot مكافئة برقم هجرة آخر على `main`.

- الحالة: `HOLD_FOR_EVIDENCE`.
- شرط الحسم: `git diff origin/main:<059 path> <sha>:<059 path>` كامل + `git grep -n 'ops_autopilot\|autopilot_' origin/main -- backend/sql` + إعادة تشغيل سلسلة الهجرات على PostgreSQL 18 نظيف.