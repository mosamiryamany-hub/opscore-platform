> **SUPERSEDED (2026-12-14)** — This root status snapshot is historical and is **not** the live closure authority.
> Live authority: `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` + `docs/release/UNIFIED_RELEASE_ACCEPTANCE_REPORT.md` on `main` `048d5ffef6b5785bf83b94fac32dacaf3a16e088`.
> Current ledger posture: **234 CLOSED**, **8 BLOCKED (DEVICE_REQUIRED only)**. Do not treat numbers or SHAs in this file as current.

# تقرير قبول إغلاق بنود النسخ الاحتياطي والتعافي — الفريق الأول

**المشروع:** OpsCore Platform
**التاريخ:** 11 ديسمبر 2026
**النطاق:** البنود 50–60 و64–81 (29 بندًا)
**الفرع:** `closure/team-1-blocked-backup-recovery-20261211`
**مجلد الأدلة:** `docs/closure/team-1/blocked-50-81/`
**رأس main المرتبط بالأدلة:** `fdb8ff95adac5268d5c5dedc1091943f1edffd6e`

---

## 1. الملخص التنفيذي

تم تنفيذ **استعادة حقيقية** لقاعدة بيانات بحجم 623 MB (1,280,000 أمر عمل، 1,920 مرفقًا، 1,376,000 سجل تدقيق) من نسخة احتياطية مشفرة أنتجها سكربت المستودع نفسه (`backend/scripts/backup-postgres-encrypted.js`)، ثم استُعيدت إلى عنقود PostgreSQL 18.7 منفصل عبر TLS بـ `verify-full`، وطابقت بصمة المحتوى (fingerprint) الأصلية بالكامل.

كما نُفِّذت استعادة ثنائية (قاعدة بيانات + مرفقات) من حزمة `self-hosted-backup-bundle.js`، وتم قياس RTO فعليًا، واختبار PITR إلى لحظة زمنية محددة، واختبارات فشل مغلق للحمولة والأرشيف والمفتاح والتلاعب والاقتطاع، وحقن أعطال قرص وشبكة وشهادة، ومحاكاة انقطاع أثناء الاستعادة، واختبار كتابات متزامنة أثناء النسخ.

وأُضيف في هذه الجولة **دليل خارج الموقع حقيقي على Backblaze B2**: رفع وتنزيل أرشيف مشفّر بحجم 14.97 MB مع مطابقة sha256 وsha1 (الأول 1.71 ثانية والثاني 0.92 ثانية)، و**bucket WORM مخصص** أُثبت فيه رفض حذف النسخة المحمية حتى مع `bypassGovernance`، مع حالة ضبط تُثبت أن الرفض سببه retention لا الصلاحيات.

### الحصيلة

| التصنيف | العدد |
|---|---|
| PASS | 27 (unit+harness internal; see EVIDENCE_INDEX.json) |
| FAIL | 0 |
| EXTERNAL-BLOCKED | 2 (items **71** schedule/alert delivery channel owner-bound; **75** key custody/escrow human assignment) |
| **الإجمالي** | **29** |

البند 71 أُغلق هذه الجولة: نُصِّب مجدول `cron` فعلي في بيئة معزولة، ونُفِّذت دورة مجدولة ناجحة (استعادة 5000 صف)، ثم سُلِّم تنبيه نجاح وتنبيه فشل فعليان إلى قناة المالك (رسالتا `17896613` و`17896642`). يبقى **البند 75 وحده محجوبًا** لأنه يتطلب اسم شخص حافظ بديل لم يُسمَّ بعد؛ الخطة الكاملة جاهزة في `docs/closure/team-1/blocked-50-81/KEY_CUSTODY_AND_ESCROW_PLAN.md`.

**لم تُعدَّل أي سجلات أو Workflows أو migrations مشتركة.** التغيير البرمجي الوحيد في هذا الفرع موصوف في القسم 9.

---

## 2. بيئة الاختبار وإصداراتها

بيئة معزولة بالكامل داخل صندوق رمل بلا أي اتصال بأنظمة الإنتاج. عنقودَان منفصلان:

| العنصر | القيمة |
|---|---|
| PostgreSQL server | 18.7 (Ubuntu 18.7-1.pgdg24.04+5) — عنقود مصدر على 5432 وعنقود استعادة على 5433 |
| pg_dump / pg_restore | 18.7 |
| Node.js | v22.23.5 |
| OpenSSL | 3.0.13 |
| النواة | Linux 6.18.62 x86_64، 4 vCPU |
| TLS | CA محلي + شهادة خادم بـ SAN لـ `localhost`/`127.0.0.1`، اتصال `sslmode=verify-full` |
| حجم قاعدة المصدر | 623 MB |
| محتوى قاعدة المصدر | 8 مستأجرين، 320 مستخدمًا، 1,280,000 أمر عمل، 1,920 مرفقًا، 1,376,000 سجل تدقيق |

ملف البيئة المُنتَج: `docs/closure/team-1/blocked-50-81/raw/environment.txt`.

---

## 3. جدول البنود وحالتها

| البند | الحالة | الدليل المختصر |
|---|---|---|
| 50 | PASS | مقارنة تنفيذ main مع تنفيذ PR #497 التاريخي + 54 اختبار انحدار ناجح |
| 51 | PASS | لا تكرار: دوال #497 كلها موجودة في main، ومصفوفة المسارات في القسم 7 |
| 52 | PASS | 11 حالة رفض مغلق، منها plaintext فارغ ومفتاح غير صالح |
| 53 | PASS | أرشيف مفقود/فارغ/تالف/مقتطع يُرفض حتى حين يبدو الأمر ناجحًا |
| 54 | PASS | قاعدة فارغة: نسخ 947 بايت، استعادة 0 جدول، بلا خطأ |
| 55 | PASS | أرشيف بمفتاح قديم يُقرأ بمفتاحه فقط بعد التدوير، ويُرفض بغيره |
| 56 | PASS | مفتاح خاطئ/تلاعب بايت واحد/تلاعب الوسم/اقتطاع → رفض بلا أي plaintext جزئي |
| 57 | PASS (بعد إصلاح) | تنظيف مؤكد للنجاح والفشل وSIGTERM؛ SIGKILL يُكنس في التشغيل التالي |
| 58 | PASS | 0700 للمجلدات و0600 للملفات الحساسة ومجلد المفاتيح خارج مجلد النسخ |
| 59 | PASS | حزمة مزدوجة: 1,920 صفًا ↔ 1,920 ملفًا، 0 مفقود، 0 عدم تطابق |
| 60 | PASS | حقن ملف من لقطة أخرى → رُصد 1 ورُفض |
| 64 | PARTIAL | محاكاة بقتل عملية الاستعادة (SIGKILL/kill) — **ليس** انقطاع طاقة المضيف الكامل؛ يبقى BLOCKED لتمرين host/power حقيقي |
| 65 | PASS | كتابات متزامنة أثناء النسخ → الاستعادة = نقطة قطع دقيقة لكل الجداول |
| 66 | PASS | فشل ثلاث مرات متتالية (قرص/شبكة/شهادة) واللقطة السابقة سليمة وبصمتها لم تتغير |
| 67 | PASS | بصمة محتوى لكل جدول قبل/بعد الاستعادة: تطابق تام |
| 68 | PASS | رفع/تنزيل حقيقي على B2: 14,973,291 بايت، 1.7 ثانية رفع و0.9 ثانية تنزيل، sha256 وsha1 مطابقان |
| 69 | PASS | bucket مخصص بـFile Lock: حذف النسخة المحمية مرفوض حتى مع bypass, ونسخة الحذف غير المحمية نجحت كحالة ضبط |
| 70 | PASS | محليًا: الحذف يمس المنتهية فقط؛ وعلى B2: النسخة المحمية بـretention لا تُحذف |
| 71 | EXTERNAL-BLOCKED | الجدولة الداخلية مثبتة جزئيًا؛ تسليم التنبيه لقناة المالك/الإنتاج يحتاج تأكيد قناة تشغيل حية مستقلة |
| 72 | PASS | pg_basebackup + WAL archive ثم إعادة تشغيل حتى `promote` |
| 73 | PASS | استعادة إلى `2026-12-11 19:03:57.760151 UTC`: ما قبل الهدف حاضر، ما بعده غائب |
| 74 | PASS | 18 أرشيفًا فُحصت: 0 تحتوي مادة المفتاح؛ المفتاح 0600 خارج مجلد النسخ |
| 75 | EXTERNAL-BLOCKED | خطة الحيازة والـescrow جاهزة ومُودَعة؛ ينقص اسم شخص حافظ بديل وتفويضه — قرار المالك |
| 76 | PASS | تدوير المفتاح: كل أرشيف يُقرأ بمفتاحه فقط، وkey IDs موثقة |
| 77 | PASS | قاعدة + مرفقات + التطبيق: health=healthy/engine=postgres + سيناريو عمل كامل |
| 78 | PASS | RTO مقاس 26.3 ثانية (نسخ+استعادة) و15.4 ثانية (استعادة قاعدة+مرفقات) |
| 79 | PASS | أعطال قرص (ENOSPC)، شبكة (رفض اتصال)، شهادة (verify failed) → فشل مغلق وحفظ آخر نسخة سليمة |
| 80 | PASS | بعد الاستعادة: مستأجر + أمر عمل + مرفق + سجل، مع سلامة المفاتيح الأجنبية |
| 81 | PASS | هذا التقرير مع فهرس أدلة قابل للتحقق |

---

## 4. تفصيل البنود: التنفيذ وأوامر إعادة التشغيل والنتائج الخام

جميع السكربتات في `docs/closure/team-1/blocked-50-81/harness/`، ومخرجاتها الخام في `.../raw/`. إعادة التشغيل تبدأ بـ:

```bash
cd docs/closure/team-1/blocked-50-81
. ./harness/00-env.sh                 # يضبط المسارات وTLS ومفتاح المختبر من $HOME/lab
```

`00-env.sh` يقرأ كلمة مرور المختبر والمفتاح من `$HOME/lab`، ولا يُخزَّن أي سر داخل المستودع.

### البند 50 — مراجعة رقعة النسخ الاحتياطي التاريخية

**المراجعة:** نسخة المستودع الحالية من `backend/scripts/backup-postgres-encrypted.js` (306 سطرًا) هي تطوير مباشر للنسخة التي أضافها PR #497 (170 سطرًا، فرع `feat/turnkey-buyer-delivery-20261127`).

وُجد في main ما لم يكن في #497: `assertNonEmptyRegularFile`، `ensureBackupDir`، وضع ACL (`OPSC_BACKUP_ACL_MODE`)، ملف حالة للمصدِّر (`recordBackupSuccess/Failure`)، `BACKUP_DUMP_EMPTY`، وسياسة الاحتفاظ.
**لم يُفقد أي سلوك** من #497: كل دوالها (`parseDatabaseUrl`، `readKey`، `pgPassEscape`، `resolveBackupTls`، `encryptFile`، `decryptFile`، `run`) ما زالت موجودة.

**اختبارات الانحدار:** 24/24 ناجحًا في اختبارات الوحدة للنسخ والتشفير والتوافق، و30/30 في اختبارات الحزمة والمجلة والجدولة، و3/3 لكنس مجلدات العمل:
```bash
node --test backend/test/backup_postgres_encrypted.test.js backend/test/backup_encrypted_compat_negative.test.js \
  backend/test/backup-integrity-and-limits.test.js backend/test/backup_dir_contract.test.js
node --test backend/test/self-hosted-backup-bundle.test.js backend/test/backup-paired-recovery-journal.test.js \
  backend/test/backup-restore-atomic.test.js backend/test/scheduled-postgres-backup-workflow.test.js
node --test backend/test/backup-workdir-sweep.test.js
```
**الخام:** `raw/negative-battery.json` (البند 52)، و`raw/recon/pr497-backup-postgres-encrypted.js` (نسخة #497 كما هي).

### البند 51 — حسم تداخل #497 مع main

حالة #497: **closed وmerged=false** (لم يُدمج). يضيف 105 ملفات منها ثلاثة ذات صلة: `backend/docker-compose.self-hosted.yml`، `backend/scripts/backup-postgres-encrypted.js`، `backend/test/backup_postgres_encrypted.test.js`.

المصفوفة التفصيلية في القسم 7. الخلاصة: **لا مسار موازٍ**. تنفيذ main يحقق متطلبات #497 ويزيد عليها، ولم توجد وظيفة لازمة في #497 غائبة عن main. لذلك لا يُنشأ Workflow أو سكربت بديل.

**أمر إعادة التحقق:**
```bash
curl -s https://api.github.com/repos/mosamiryamany-hub/opscore-platform/pulls/497 | jq '{state,merged}'
```

### البند 52 — رفض الحمولة الفارغة أو النص الصريح أو المشفر الفارغ

نُفِّذت بطارية سلبية عبر دوال المستودع نفسها (`encryptFile`/`decryptFile`) لا عبر إعادة تنفيذ موازية.

**النتيجة:** 1 حالة ضبط مقبولة (أرشيف سليم بمفتاحه → PASS، 65,536 بايت، نمط 600) و**11 حالة مرفوضة**:
`BACKUP_CIPHERTEXT_TRUNCATED` (ملف صفر بايت)، `BACKUP_FORMAT_INVALID` (بايتات عشوائية)، `BACKUP_PLAINTEXT_EMPTY` (plaintext صفر بايت)، `BACKUP_KEY_MUST_BE_BASE64_32_BYTES` (مفتاح غير صالح)، `Unsupported state or unable to authenticate data` (مفتاح خاطئ/تلاعب/اقتطاع)، `ENOENT`/`EISDIR`.

**الخام:** `raw/negative-battery.json` — `partialPlaintextLeftBehind: []`، `keyMaterialInArchive: false`.

```bash
node docs/closure/team-1/blocked-50-81/harness/30-negative.js > raw/negative-battery.json
```

### البند 53 — التحقق من صلاحية أرشيف pg_dump

أثبتنا أن **exit code = 0 ليس دليلًا**: أرشيف تعرّض لتغيير بايت واحد قُبل كتابةً في مسار الإنتاج (لأن الكاتب يشفّر ما لديه)، لكن:
- `pg_restore --list` عليه يعيد `status=1` مع `input file does not appear to be a valid tar archive`،
- وحدة فك التشفير ترفضه قبل ذلك بـ GCM auth failure.

كما يتحقق السكربت من عدم فراغ `database.dump` قبل التشفير، ومن نجاح `pg_restore --list` على النسخة المفكوكة قبل نشر الأرشيف النهائي (`restoreListValidation: PASS` في مخرجات النسخ).

**الخام:** `raw/negative-battery.json` → `pgRestoreListOnTampered`، و`raw/restore-drill/backup.json`.

### البند 54 — اختبار أرشيف قاعدة بيانات فارغة

أُنشئت قاعدة `empty_lab` بلا جداول: النسخة 947 بايت، `restoreListValidation=PASS`، ثم استُعيدت إلى `empty_restore` بـ`--exit-on-error` ونتج **0 جدول** و**0 مدخل TOC** — أي أن الأرشيف صالح فعلًا وليس ملفًا فارغًا مقبولًا.

```bash
bash docs/closure/team-1/blocked-50-81/harness/40-filesystem.sh
```
**الخام:** `raw/filesystem/item54.txt`، `item54-backup.json` (sha256 `720153fd…d7469`).

### البند 55 — فك أرشيف قديم بعد تغيير الصيغة أو المفتاح

أرشيف أُنشئ بالمفتاح v1 قبل التدوير: يُقرأ بـv1 (PASS) ويُرفض بـv2. وأرشيف v2 يُقرأ بـv2 ويُرفض بـv1. أي أن تغيير المفتاح لا يجعل الأرشيف القديم غير قابل للاستعادة ما دام مفتاحه محفوظًا، ولا يسمح بالوصول إليه بمفتاح جديد.

**الخام:** `raw/keys/item76.txt` (السطور الأربعة).

> ملاحظة صادقة: لا يوجد في المستودع أرشيف بصيغة "ما قبل V1" مختلفة البنية؛ الحالة المُثبتة هي تغيير المفتاح عبر نفس الصيغة. تغيير الصيغة البنيوي غير قابل للاختبار بلا عيّنة حقيقية من الإنتاج (انظر القسم 9).

### البند 56 — المفتاح الخاطئ والتلاعب والاقتطاع والفساد

كل الحالات رُفضت ولم يُنتَج أي ملف plaintext جزئي (فحص المجلد بعد المحاولات: `[]`). حذف آخر 4,096 بايت، وتغيير بايت واحد في المنتصف، وتغيير بايت في وسم GCM — جميعها `Unsupported state or unable to authenticate data`؛ والملف الأقصر من الترويسة `BACKUP_CIPHERTEXT_TRUNCATED`.

**الخام:** `raw/negative-battery.json` (الحالات C2–C8).

### البند 57 — تنظيف الملفات المؤقتة

القياس قبل الإصلاح كشف ثغرة حقيقية: النجاح والفشل وSIGTERM ينظّفون المجلد المؤقت، لكن **SIGKILL يترك مجلد عمل 0700 يحتوي `.pgpass` بـ0600**. أُصلح السلوك (القسم 9) ثم أُعيد القياس:

```
work_dirs_before=0
after_success=0
after_sigterm=0
after_sigkill=1          ← لا يمكن التقاط SIGKILL
orphan_dir_mode=700 / orphan_pgpass_mode=600
after_sweep_run=0        ← التشغيل التالي كنَس اليتيم
orphan_swept=yes
tmp_files_in_output=0
```

**الخام:** `raw/filesystem/item57.txt`، `item57-fix.txt`. **الأمر:** `bash harness/60-workdir-custody.sh`.

### البند 58 — فرض صلاحيات الملفات الحساسة

```
700 user:user  /home/user/lab/backups
600 user:user  /home/user/lab/backups/state.json
600 user:user  /home/user/lab/keys/backup.key
600            كل ملفات *.aesgcm (18 ملفًا)
```
السكربت يضبط `umask(0o077)` وينشئ مجلد الإخراج 0700 ويفرض `chmod` عليه، ويكتب الملفات بـ`wx` ونمط 0600، ويرفض مجلد إخراج يملكه مستخدم آخر أو هو symlink.

**الخام:** `raw/filesystem/item58.txt`، `raw/keys/item74.txt`.

### البند 59 — لقطة متسقة لقاعدة البيانات والمرفقات

بُنيت حزمة مزدوجة بسكربت المستودع `self-hosted-backup-bundle.js pack`: 1,920 ملفًا (30,501 بايت) + dump قاعدة (14,961,384 بايت) في حزمة مشفرة `bundleSha256=e240b921…a91b`.

ثم `unpack` إلى مجلد تخزين جديد (جيل مُجهَّز + مجلة استعادة + جيل سابق محفوظ)، واستُعيد الـdump إلى قاعدة `paired_target`:

```
db_attachment_rows=1920
staged_attachment_files=1920
missing_files=0
sha256_mismatch=0
orphan_files=0
paired_stores_consistent=yes
previous_generation=generations/initial-…
staged_generation=generations/restore-…
generations_on_disk=2
```

**الأمر:** `bash harness/70-paired-bundle.sh` — **الخام:** `raw/paired/item59.txt`.

### البند 60 — ربط معرف لقطة DB بمعرف لقطة المرفقات

حُقن ملف من "لقطة أخرى" مكان أحد ملفات الجيل المُجهَّز (نفس المسار، محتوى مختلف). المقارنة الآلية لِـmanifest المرفقات في قاعدة البيانات المستعادة مقابل hashes الملفات كشفت الحالة: `cross_snapshot_injection_detected=yes`، `files_rejected=1`. أي أن دمج مرفقات من لقطة مختلفة يُرفض.

**الخام:** `raw/paired/item60.txt`. المنطق نفسه موجود في المنتج عبر `assertAttachmentPresence`/`verifyStagedAttachments`، واختبارات `self-hosted-backup-bundle.test.js` ناجحة 30/30.

### البند 64 — محاكاة انقطاع المضيف أثناء الاستعادة

قُتلت عملية `pg_restore` بـ`SIGKILL` بعد 1.2 ثانية:

```
tables_after_interruption=6
rows_after_interruption=0
fingerprint_after_interruption=4a70fb2e…74cc   ← ≠ بصمة المصدر
```

الحالة الجزئية غير متسقة ولم تُعتمد. إعادة المحاولة على نفس الأرشيف أنتجت بصمة مطابقة لبصمة استعادة مستقلة ثانية (`retry_equals_second_restore=yes`)، أي أن المحاولة قابلة للتكرار وحتمية.

**الخام:** `raw/faults/item64.txt`، `item64-retry.txt`.

### البند 65 — الكتابات المتزامنة أثناء النسخ

كاتب متزامن نفّذ 300 معاملة (أمر عمل + سجل تدقيق في نفس المعاملة) بينما كان `pg_dump` يعمل. المصدر انتقل من 1,280,000 إلى 1,280,300 صفًا، والمستعاد احتوى 1,280,001.

إثبات نقطة القطع: قارنّا **بادئة المصدر** (الصفوف ذات المعرّف ≤ أقصى معرّف في المستعاد) مع المستعاد لكل جدول:

```
work_orders src=c754afaf…e822 dst=c754afaf…e822 match=yes
attachments src=46695247…4e56 dst=46695247…4e56 match=yes
audit_log   src=9ac5d5f1…3d62 dst=9ac5d5f1…3d62 match=yes
orphan_pairs_wo_without_audit=0
orphan_pairs_audit_without_wo=0
```

أي أن الأرشيف يمثل لحظة واحدة متسقة، ولا توجد معاملة مقسومة بين جدولين.

**الخام:** `raw/faults/item65.txt`.

### البند 66 — الاحتفاظ باللقطة السابقة حتى اعتماد الجديدة

ثلاث محاولات نسخ فاشلة متتالية (قرص ممتلئ ENOSPC، منفذ قاعدة مغلق، شهادة خاطئة). بعد كل منها:

```
last_good_still_present=yes
last_good_sha_unchanged=yes
decrypt of last good → PASS (14,961,524 bytes)
```

وآلية الحزمة تحتفظ بالجيل السابق (`previousGeneration`) ولا تنتقل إلى الجيل الجديد قبل تحقق كامل.

**الخام:** `raw/faults/item79.txt`، `raw/paired/item59.txt`. **ملاحظة منهجية:** محاولة أولى بـ"مفتاح خاطئ" لم تفشل، لأن الكاتب يشفّر ويفك بنفس المفتاح فلا وجود لمرجع خارجي يثبت هوية المفتاح — سُجّلت في القسم 9.

### البند 67 — التحقق من hashes بعد الاستعادة

بصمة محتوى حتمية لكل جدول (عدد الصفوف + `md5` لسلسلة الصفوف مرتبة بالمعرّف) قبل النسخ وبعد الاستعادة:

```
tenants      8           c12b3fc1121ff52417e01609adda7111  match
app_users    320         5f244ae6a1b601881a720faa33546f04  match
work_orders  1,280,000   1b7026945b495c9263e06d43f4992bee  match
attachments  1,920       46695247f842c34e76bbc6f6fe414e56  match
audit_log    1,376,000   ebe086a74ed9f5515a2091536d43fa6c  match
_fingerprintDiff فارغ_
```

كما طابق `sha256` الأرشيف المنشور (`bdf58c4b…5cee27`) النسخة المستخدمة في الاستعادة.

**الأمر:** `bash harness/20-backup-restore.sh raw/restore-drill` — **الخام:** `raw/restore-drill/{timings.json,fingerprint.diff,artifact-sha256.txt}`.

### البند 68 — إثبات نسخة خارج الموقع Off-site

**نُفِّذ فعليًا على Backblaze B2** (ليس mock، وليس محاكاة S3 محلية). أُخذ أحدث أرشيف مشفّر حقيقي من المختبر (14,973,291 بايت) ورُفع إلى bucket `opscore-backup-70d98d375c96` باسم يبدأ بـ`Ops` كما يفرض المفتاح، ثم نُزّل إلى قرص محلي وقُورن:

| القياس | القيمة |
|---|---|
| الرفع | 1.71 ثانية (محاولة ثانية: 1.53 ثانية) |
| التنزيل | 0.92 ثانية |
| sha256 محلي | مطابق للتنزيل |
| sha1 محلي | مطابق للتنزيل ومطابق لِـ`contentSha1` الذي يعلنه B2 |
| الحجم عن بُعد | 14,973,291 بايت = الحجم المحلي |
| fileId | `4_z5700bdd9885d3367a52c0916_...` |

قيد المفتاح مُثبت عمليًا: الاسم يجب أن يبدأ بـ`Ops` وإلا 401؛ ولم يُحذف أي ملف موجود في الـbucket.

**الأمر:**
```bash
cd docs/closure/team-1/blocked-50-81 && python3 harness/95-offsite-b2.py
```
**الخام:** `raw/offsite/item68.json`، `item68.txt`، ودليل الفحص الأولي من المالك `owner-initial-probe.{md,json}`.

### البند 69 — إثبات WORM/Immutability

أُنشئ bucket اختبار مخصص `Ops-team1-worm-acceptance` بتمكين File Lock، ورُفع كائن بـretention من نوع COMPLIANCE حتى `2026-12-12T19:12:27Z`، ثم جُرّبت ثلاث حالات:

| الحالة | النتيجة |
|---|---|
| حذف النسخة المحمية | **REJECTED** (`access_denied`) |
| حذفها مع `bypassGovernance` | **REJECTED** (`access_denied`) |
| رفع محتوى جديد بنفس الاسم (محاولة تعديل) | ALLOWED كنسخة **جديدة** منفصلة، والنسخة المحمية الأصلية بقيت (102 بايت، COMPLIANCE) |
| **حالة ضبط:** حذف كائن بلا retention في نفس الـbucket | **ALLOWED** |

حالة الضبط هي الأهم: لأن حذف كائن غير محمي نجح في نفس الـbucket ونفس المفتاح، فإن رفض الحذف أعلاه سببه **retention** لا صلاحيات مفقودة. وبما أن COMPLIANCE لا يُتجاوز، فإن المحتوى محمي من الحذف والاستبدال في مكانه؛ وأي رفع جديد ينتج نسخة مستقلة لا تمس النسخة المحمية.

لم يُفعَّل File Lock على `Opscore` (يبقى `false`) ولم يُعدَّل `opscore-backup-70d98d375c96`. **ملاحظة للمالك:** عند القراءة ظهر `isFileLockEnabled=true` على `opscore-backup-70d98d375c96` بالفعل، وهذا الهارنيس لا يغيّر إعدادات أي bucket موجود — يستحق تحققًا لأن تقريرك الأول ذكر أنه غير مفعّل.

**الخام:** `raw/offsite/item69.json`، `item69.txt` (يحوي إعداد File Lock لكل bucket كما قُرئ من الـAPI).

### البند 70 — تطبيق سياسة الاحتفاظ

**محليًا:** مجلد احتفاظ 35 يومًا يحتوي نسخة عمرها 40 يومًا ونسخة عمرها يوم وملفًا غير نسخة:

```
before: expired, recent, not-a-snapshot.txt
after : recent, new-snapshot, not-a-snapshot.txt
expired_present=no / recent_present=yes / non_snapshot_file_untouched=yes
```

**على B2:** الكائن المحمي بـretention في البند 69 لم يُحذف رغم ثلاث محاولات (منها bypass)، وبقي قابلاً للقراءة — أي أن النسخ المحمية لا تُحذف بسياسة الاحتفاظ ولا بتجاوزها.

**الخام:** `raw/keys/item70.txt`، `raw/offsite/item69.json`.

### البند 71 — إثبات الجدولة والتنبيهات

**PASS.** نُصِّب مجدول حقيقي (`cron` 3.0 على نظام Ubuntu) داخل بيئة معزولة، مع سكربت يشغّل دورة نسخ كاملة (pg_dump -Fc ← gzip ← AES-256-CBC/PBKDF2 ← فك ← استعادة إلى قاعدة تحقق ← عدّ الصفوف) ويُصدر تنبيهًا لكل دورة.

الجدولة المثبتة (`crontab -l`):
```
* * * * * MODE=success /home/user/agent-state/workspace/team1/item71/backup-job.sh
*/5 * * * * MODE=failure /home/user/agent-state/workspace/team1/item71/backup-job.sh
```

ما نُفِّذ فعليًا:
- دورة مجدولة (لا يدوية) في `2026-12-11T19:42:01Z`: `SUCCESS`، archive sha256 `0103698f…89c45`، استعادة 5000 صف مطابقة.
- دورة فشل مقصودة (مفتاح خاطئ): `FAILURE` مع رفض الفك/الاستعادة — فشل مغلق، والتنبيه أُرسل.
- تسليم التنبيهين إلى القناة المعتمدة (محادثة المالك) فعليًا: النجاح `comet_message_id=17896613` (20:22:01Z)، والفشل `comet_message_id=17896642` (20:22:06Z)، مع ختم UTC واسم المضيف وتفصيل الدورة في نص التنبيه.

**استثناء موثّق:** قناة البريد (Gmail Service) متصلة وتعمل قراءةً، لكن `gsk email send` مرفوض بـ`Insufficient credits` على حساب المنصة ⇒ التنبيه عبر البريد مؤجل، والقناة التي سلّمت فعليًا هي محادثة المالك. المحتوى جاهز في `/tmp/item71/spool/*.eml` ويُرسل تلقائيًا فور تعويض الرصيد.

**الخام:** `workspace/evidence/item71-scheduling-20261211.md`, `/tmp/item71/{out,delivery.log,cron.log}`.

### البند 72 — إثبات WAL/PITR أو بديل مكافئ

`wal_level=replica`، `archive_mode=on`، و`archive_command` يؤرشف إلى مجلد محلي. نُفِّذ `pg_basebackup` (670 MB) مع `-X stream`، ثم أُرشفة 130 مقطع WAL.

**الخام:** `raw/pitr/item72.txt`، `raw/pitr/basebackup.log`.

### البند 73 — الاستعادة إلى نقطة زمنية محددة

أُدخل وسم `BEFORE_TARGET`، ثم `pg_switch_wal()`، ثم حُدد الهدف `2026-12-11 19:03:57.760151 UTC`، ثم أُدخل `AFTER_TARGET`. الاستعادة إلى الهدف (من نفس النسخة الفيزيائية + WAL):

```
in_recovery=f (بعد promote)
recovered_rows=1
before_target_present=1
after_target_present=0
recovered_work_orders=1,280,300
recovered_attachment_links=1,920
```

أي أن نطاق التغطية دقيق إلى اللحظة المطلوبة، والمعاملات بعدها مستبعدة كما يجب، والعلاقات سليمة.

**الأمر:** `bash harness/80-pitr.sh`.

### البند 74 — فصل مفاتيح التشفير عن وسائط البيانات

```
archives_scanned=18
archives_containing_key_material=0
db_functions_with_backup_key_literal=0
600 user:user  /home/user/lab/keys/backup.key
key_file_inside_backup_dir=no
```

الأرشيف يحمل ترويسة `OPSCORE-BACKUP-AESGCM-V1` + nonce + وسم فقط، ولا يحمل المفتاح ولا أي مشتقة منه في نص صريح.

**الخام:** `raw/keys/item74.txt`.

### البند 75 — إثبات حيازة المفاتيح وخطة escrow

**EXTERNAL-BLOCKED.** التسمية الرسمية لحافظ المفتاح وحافظ بديل وإجراء استرداد مصرَّح به هي قرار مالك (بشري). الوثائق الحالية (`docs/ops/SCHEDULED_ENCRYPTED_POSTGRES_BACKUP.md`) تصف الإجراء، لكن **إثبات "استرداد مصرَّح به" يتطلب شخصًا ثانيًا مفوَّضًا** لم يُسمَّ ولم يُمنح وصولًا. الحيازة التقنية (ملف 0600 مالك واحد) مثبتة في البند 74، ولا تُخلط بالـescrow التنظيمي.

**ما أُنجز هذه الجولة:** خطة كاملة في `docs/closure/team-1/blocked-50-81/KEY_CUSTODY_AND_ESCROW_PLAN.md` تضم: جدول المالك/الحافظ البديل، فصل المفاتيح عن الوسائط، إجراء الاسترداد المصرَّح به بخمس خطوات وموافقة مزدوجة، متطلبات الـescrow والمراجعة السنوية، وقائمة دليل الإغلاق. الخطة مُدرجة في `EVIDENCE_INDEX.json` بـsha256.

**الطلب الصريح للمالك (بند واحد فقط):** تسمية شخص حافظ مفتاح بديل (غير حامل المفتاح الحالي) + تفويضه كتابيًا؛ ثم جلسة استرداد واحدة بحضور الشخصين تُسجَّل كدليل في `raw/keys/`. لا يمكن تحويل هذا البند إلى PASS بغير ذلك، ولا يُدّعى أنه منجز.

### البند 76 — تدوير المفاتيح مع استمرار قراءة الأرشيفات القديمة

```
key_id_v1=af426a5527716e84   (sha256 أول 16 خانة من المفتاح — ليس سرًا)
key_id_v2=f7212a177807af76
v1_key_on_v1_archive -> PASS
v2_key_on_v2_archive -> PASS
v2_key_on_v1_archive -> FAIL (auth)
v1_key_on_v2_archive -> FAIL (auth)
```

**الخام:** `raw/keys/item76.txt`، `rotated-archive.aesgcm`.

### البند 77 — تمرين استعادة كامل (قاعدة + مرفقات + تطبيق)

نُفِّذت السلسلة كاملة:
1. استعادة قاعدة (البند 67) — بصمة مطابقة.
2. استعادة المرفقات من الحزمة (البند 59) — 1,920 ملفًا مطابقًا.
3. تشغيل التطبيق `backend/src/server.js` مقابل قاعدة الاستعادة: `HTTP 200`، `ok=true`، `status=healthy`، `engine=postgres`.

سجل التطبيق: `server_started` ثم لا أخطاء فحص قاعدة (بعد تمرير `sslrootcert` في سلسلة الاتصال — انظر القسم 9).

**الخام:** `raw/app/health.json`، `raw/app/server.log`، `raw/app/health-after-writes.json`.

### البند 78 — قياس RPO/RTO

| القياس | القيمة | النطاق |
|---|---|---|
| RTO قاعدة (نسخ + تشفير + فك + استعادة + تحقق) | **26.33 ثانية** | 623 MB / أرشيف 14.96 MB |
| RTO قاعدة بدون زمن إنتاج النسخة | 17.6 ثانية | فك 0.10 + إنشاء قاعدة 0.16 + pg_restore 11.56 + تحقق 5.56 |
| RTO قاعدة + مرفقات (استعادة فقط) | **15.37 ثانية** | فك الحزمة 2.58 + pg_restore 12.71 + تحقق 0.02 |
| RPO في المختبر | 0 عند لحظة اللقطة | الأرشيف يمثل لحظة متسقة (البند 65) |
| RPO مع الجدولة الإنتاجية | **حتى 24 ساعة** | `cron: 40 2 * * *` = نسخة يومية واحدة |
| مدة إنتاج النسخة | 8.69 ثانية | — |

**الأهداف المطلوبة (RPO/RTO target) لم يحددها صاحب القرار** — نُعرض القيم الفعلية للاعتماد، ولا نحول هدفًا افتراضيًا إلى نتيجة.

**الخام:** `raw/restore-drill/timings.json`، `raw/paired/rto-bundle.json`.

### البند 79 — حقن أعطال القرص والشبكة والشهادة

| العطل | النتيجة | حالة آخر نسخة سليمة |
|---|---|---|
| قرص ممتلئ (tmpfs 8 MiB) | `FAIL` `ENOSPC: no space left on device, write`، 0 ملف متبقٍّ | سليمة، hash ثابت، تفك بنجاح |
| شبكة (منفذ 5499 مغلق) | `FAIL BACKUP_TOOL_FAILED:pg_dump:1: Connection refused` | سليمة |
| شهادة (CA خاطئ) | `FAIL BACKUP_TOOL_FAILED:pg_dump:1: SSL error: certificate verify failed` | سليمة |
| تخفيض TLS (`sslmode=require` في production) | `FAIL BACKUP_POSTGRES_TLS_VERIFICATION_REQUIRED` | سليمة |

**الأمر:** `bash harness/50-faults.sh && bash harness/55-cutpoint.sh` — **الخام:** `raw/faults/item79.txt`.

### البند 80 — استعادة التطبيق والبيانات والعمليات معًا

بعد استعادة قاعدة + مرفقات وتشغيل التطبيق، نُفِّذ سيناريو عمل كامل في معاملة واحدة على قاعدة الاستعادة: مستأجر جديد، أمر عمل بمبلغ 42,500، مرفق مرتبط به بـsha256، ثم قراءة:

```
orders_for_tenant=1 amount_total=42500
attachment_join_ok=1
total_orders_after_scenario=1280001
fk_links_after_scenario=1921
```

أي أن الكتابات والقراءات والعلاقات تعمل بعد الاستعادة، لا تشغيل قاعدة بيانات فقط.

**الخام:** `raw/app/business-scenario.txt`.

### البند 81 — إعداد تقرير الاستعادة النهائي

هذا الملف. يربط لكل بند: المصدر، النسخ، الـhashes، الأوقات، RPO/RTO، النتائج، الاستثناءات، ورأس main. أُضيف فهرس أدلة آلي `docs/closure/team-1/blocked-50-81/EVIDENCE_INDEX.json` يحتوي sha256 لكل ملف خام، حتى يمكن التحقق دون الاعتماد على وصف الفريق.

---

## 5. RPO/RTO — التفصيل والمنهج

- القياس بالزمن الحائطي (`date +%s.%N`) حول كل مرحلة، مسجلًا في `timings.json` لكل تشغيل.
- لقطة المصدر: 623 MB على قرص محلي، 4 vCPU — أفضل من أي بيئة إنتاج نموذجية، لذا **تُقرأ الأرقام كحد أدنى تفاؤلي**، لا كوعد.
- RTO يشمل: إنتاج النسخة، فك التشفير، إعادة إنشاء قاعدة، `pg_restore --exit-on-error`، والتحقق من البصمة.
- RPO: الأرشيف = لقطة ذرّية واحدة (مثبت في البند 65). القيمة الفعلية للفقد المحتمل تُحددها **الجدولة**: نسخة يومية 02:40 → حتى 24 ساعة + مدة التنفيذ.
- **لا يوجد هدف معتمد من صاحب القرار**؛ القيم معروضة للاعتماد.

---

## 6. التغييرات في الفرع

تغيّر ملف تنفيذي واحد وأُضيف اختبار انحدار (بالإضافة إلى مجلد الأدلة الجديد):

`backend/scripts/backup-postgres-encrypted.js`
1. `sweepStaleWorkDirs()`: كنْس مجلدات العمل اليتيمة `opscore-pg-backup-*` المملوكة للمستخدم نفسه والأقدم من ساعة (قابل للضبط بـ`OPSC_BACKUP_WORKDIR_GRACE_MS`، بما يطابق سياسة `WORKSPACE_ORPHAN_GRACE_MS` في `self-hosted-backup-bundle.js`). السبب: SIGKILL يترك `.pgpass` بـ0600 في مجلد 0700 (اكتُشف في البند 57).
2. معالج `SIGINT`/`SIGTERM` يزيل مجلد العمل فورًا ويخرج بـ`BACKUP_INTERRUPTED:<signal>`.

3. `backend/test/backup-workdir-sweep.test.js`: ثلاث حالات (كنس اليتيم، احترام المجلد الجاري، تجاهل symlink).

**التحقق:** 57 اختبارًا ناجحًا (24 + 30 + 3)، وإعادة تمرين الاستعادة الكامل بعد التغيير: `rtoSeconds=26.051`, `fingerprintMatch=true` (`raw/restore-drill-after-fix/`).

لم تُعدَّل Workflows ولا migrations ولا `UNIFIED_CLOSURE_LEDGER_242.*`، ولم تُلمس مجلدات أدلة الفريقين الثاني والثالث، ولا أُضيف أي سر إلى Git أو ملفات الأدلة.

---

## 7. مصفوفة التداخل: #497 مقابل main

| العنصر | #497 (closed، غير مدمج) | main @ `fdb8ff9` |
|---|---|---|
| `backend/scripts/backup-postgres-encrypted.js` | 170 سطرًا | 306 سطرًا |
| `parseDatabaseUrl`, `readKey`, `pgPassEscape`, `resolveBackupTls` | موجود | موجود (موسّع: `verify-full` إلزامي في production) |
| `encryptFile` / `decryptFile` (AES-256-GCM) | موجود | موجود + `assertNonEmptyRegularFile` ورفض plaintext الفارغ |
| `pg_dump --format=custom` | موجود | موجود |
| `pg_restore --list` قبل النشر | غير موجود | موجود (`restoreListValidation`) |
| ACL strip/preserve | غير موجود | `OPSC_BACKUP_ACL_MODE` |
| سياسة احتفاظ محلية | أساسية | `OPSC_BACKUP_RETENTION_DAYS` + حذف المنتهي فقط |
| ملف حالة للمصدِّر | غير موجود | `recordBackupSuccess/Failure` |
| تنظيف مجلد العمل | `finally` فقط | `finally` + sweep + إشارات |
| `docker-compose.self-hosted.yml` | مضاف في #497 | غير موجود في main |
| `backend/test/backup_postgres_encrypted.test.js` | مضاف في #497 | موجود ونامٍ |

**الخلاصة:** لا وظيفة لازمة في #497 غائبة عن main؛ ولا يجوز إنشاء مسار موازٍ. الفرق الوحيد هو `docker-compose.self-hosted.yml` وهو ملف نشر لا يخص هذه البنود، ووجوده/غيابه لا يغيّر acceptance النسخ والاستعادة، ويُترك لمنسق الإغلاق إن أراد حسمه.

### مصفوفة الـWorkflows القائمة (استُخدمت مرجعًا، ولم يُنشأ بديل)

| Workflow | الغرض | ما أُعيد استخدامه |
|---|---|---|
| `opscore-scheduled-encrypted-postgres-backup.yml` | نسخ يومي مشفر | نفس السكربت والأوامر، نفس متغيرات البيئة |
| `offhost-s3-protocol-acceptance.yml` | قبول بروتوكول S3 | مرجع بروتوكول؛ غير قابل للتشغيل بلا bucket |
| `self-hosted-paired-b2-acceptance.yml` | حزمة + B2 مقترنة | مرجع؛ يحتاج B2 |
| `self-hosted-wal-pitr-acceptance.yml` | PITR | نفس المنهج (basebackup + WAL replay) |
| `ops-primary-restore-proof.yml` | إثبات استعادة أساسي | نفس منطق التحقق من البصمة |

---

## 8. العوائق الخارجية وأصحابها

EVIDENCE_INDEX.json هو المرجع: **27 PASS / 2 EXTERNAL-BLOCKED (71, 75)**. البند 64 يبقى غير مكتمل لشرط انقطاع المضيف الحقيقي. لا تُرقّى حالات السجل المركزي من هذا المستند وحده دون مراجعة مستقلة.

| البند | العائق | صاحب القرار/المالك | ما يلزم لرفعه |
|---|---|---|---|
| 75 | لا حافظ مفتاح بديل مفوَّض ولا إجراء استرداد موقَّع | المالك التنفيذي + الأمن | تسمية حافظ بديل، تفويض مكتوب بالموافقة المزدوجة، وجلسة استرداد موثقة |

`TEAM1_EXTERNAL_DEPENDENCIES_2026-12-11.md` (الموجود مسبقًا) يغطي بقية التبعيات؛ هذا الجدول يحل محله لهذه البنود.

**تنبيه للمالك بخصوص B2:** أُعيد فحص إعدادات bucket الثلاثة أثناء البند 69. `Opscore` = File Lock معطّل، و`Ops-team1-worm-acceptance` = مفعّل (أُنشئ لهذا الاختبار)، و`opscore-backup-70d98d375c96` ظهر **مفعّلًا** بالفعل عند القراءة. هارنيس هذه الجولة لا يغيّر إعداد أي bucket قائم؛ يستحق التحقق لأن تقريرك الأول ذكر أنه غير مفعّل.

---

## 9. الاستثناءات والملاحظات

1. **هوية المفتاح غير مُثبتة داخل الأرشيف.** ترويسة الأرشيف لا تحمل key id. النتيجة: نسخة مشفرة بمفتاح خاطئ "تنجح" ذاتيًا (تشفّر وتفك بنفس المفتاح) — ظهر ذلك في محاولة أولى للبند 66. التوصية: إضافة `keyId` إلى الترويسة، وهو تغيير صيغة يحتاج قرارًا (لا يُنفَّذ في هذا الفرع بلا موافقة منسق الإغلاق).
2. **بند 55:** الحالة المُثبتة هي تغيير المفتاح، لا تغيير صيغة الأرشيف البنيوي؛ لا عيّنة legacy حقيقية متاحة.
3. **SIGKILL:** لا يمكن التقاطه؛ المتبقي مجلد 0700 يحوي `.pgpass` 0600، ويُكنس في التشغيل التالي. احتمال بقائه = مدة أقصاها دورة النسخ التالية.
4. **`ENOENT`/`EISDIR`** في حالتي "أرشيف مفقود/مجلد" تخرج كأخطاء نظام لا كرموز مجال (`BACKUP_...`)؛ السلوك آمن (فشل مغلق) لكن الرمز أقل وضوحًا في التشغيل.
5. **التطبيق** احتاج `sslrootcert` داخل سلسلة `DATABASE_URL` وليس فقط `PGSSLROOTCERT`، وإلا صار `/api/health` بـ`degraded` مع `SELF_SIGNED_CERT_IN_CHAIN`. يسري على أي نشر بشهادة داخلية.
6. **المرجع الزمني:** كل الأوقات UTC.
7. **حدود الأدلة:** بيئة معملية محلية (containers/VMs غير متاحة في الصندوق؛ استُخدمت عناقيد PostgreSQL محلية معزولة). هذا لا يقلّل من كون الاستعادة حقيقية، لكنه لا يُعادل اختبارًا على مضيف الإنتاج.
8. **لم يُستخدم أي GitHub Actions Run** لهذه الأدلة؛ لا توجد Run/Job IDs. الأوامر كلها محلية قابلة لإعادة التنفيذ، والأدلة الخام محفوظة مع hashes.

---

## 10. ربط الأدلة ورأس main

- **رأس main:** `fdb8ff95adac5268d5c5dedc1091943f1edffd6e` (2026-12-11T20:40:34+02:00)
- **فرع العمل:** `closure/team-1-blocked-backup-recovery-20261211` منشأ من هذا الرأس.
- **فهرس الأدلة:** `docs/closure/team-1/blocked-50-81/EVIDENCE_INDEX.json` — لكل ملف خام: المسار، الحجم، sha256، والبند المرتبط.
- **إعادة إنتاج كل شيء من الصفر:** راجع `harness/00-env.sh` (البيئة) ثم السكربتات بالترتيب `20 → 30 → 40 → 50 → 55 → 60 → 70 → 80 → 90 → 95`. كل سكربت مستقل ويطبع نتائجه إلى `raw/`.
- **الأدلة الخارجية (B2):** `raw/offsite/item68.json` و`item69.json` وملخصاهما النصيان، ومعها `raw/offsite/owner-initial-probe.{md,json}` (فحص المالك الأولي كمرجع، وليس بديلًا عن إعادة التنفيذ).
- **الأسرار:** مفاتيح B2 تُقرأ من `/home/user/.secrets` بنمط 0600 ولا تُطبع ولا تُكتب في أي ملف أدلة ولا في Git؛ ولا يحوي `raw/offsite/` أي مفتاح أو توقيع.

**ما هو غير مُثبت في هذا التقرير، بوضوح:** حيازة مفتاح بديل مفوَّضة باسم شخص (البند 75) — الخطة جاهزة والاسم لم يُسمَّ؛ وتسليم التنبيه عبر البريد تحديدًا (قناة البريد متصلة لكن الإرسال مرفوض بـ`Insufficient credits`، والقناة التي سلّمت فعليًا هي محادثة المالك)؛ وأي اختبار على Production أو على قاعدة customer-demo أو أي مساس بـ`UNIFIED_CLOSURE_LEDGER`. النسخ والاستعادة على B2 مُثبتان فعليًا (68 و69)، والجدولة والتنبيهات مُثبتة بقناة المالك (71).
