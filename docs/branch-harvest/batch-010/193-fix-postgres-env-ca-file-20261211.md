# Branch 193 — `fix/postgres-env-ca-file-20261211`

> الدفعة: `batch-010` · رقم الحصر: **193** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 193 |
| الاسم الكامل | `fix/postgres-env-ca-file-20261211` |
| SHA الرأس | `09a5cce9c29d0ef8c59fbc00a76735dc29263abd` |
| تاريخ آخر commit | 2026-12-11T14:00:13+02:00 |
| Ahead / Behind مقابل `main` | **157 / 9** |
| الـcommits المختلفة | 157 (git cherry: +9 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 3 files changed, 70 insertions(+), 3 deletions(-) |
| PR مرتبط | no PR |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-postgres-env-ca-file-20261211` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `backend/src/adapters/postgres.js` | IDENTICAL |
| `backend/test/postgres-env-ca-file.test.js` | IDENTICAL |
| `backend/test/postgres-ssl-policy.test.js` | IDENTICAL |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Postgres TLS root-CA provisioning from an env/file path

**المشكلة المعالَجة:** Managed Postgres required a custom root CA (verify-full) but the adapter could only use the ambient system store, so production connections could not verify the server certificate.

**مواضع التنفيذ:** backend/src/adapters/postgres.js reads the CA material from the configured env/path and passes it to the driver; two tests cover the CA path and the SSL policy.

## 4. المقارنة المباشرة بـ`main`

All three files BYTE-IDENTICAL on main — fully absorbed.

## 5. الاختبارات والأدلة

RAN in an isolated worktree at head 6abaeab2 (r3, same tree): `node --test test/postgres-env-ca-file.test.js` → exit 0, `# pass 3`, `# fail 0`.

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`DUPLICATE`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **0** ملف.
- PRs مرتبطة: no PR.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — identical on main. Three branches (193/194/195) are disposable variants of one absorbed change.**

---
