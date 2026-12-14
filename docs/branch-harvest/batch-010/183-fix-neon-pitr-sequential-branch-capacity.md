# Branch 183 — `fix/neon-pitr-sequential-branch-capacity`

> الدفعة: `batch-010` · رقم الحصر: **183** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 183 |
| الاسم الكامل | `fix/neon-pitr-sequential-branch-capacity` |
| SHA الرأس | `3076045a029d05fe4832408900a2cd7c162d84f3` |
| تاريخ آخر commit | 2026-11-29T19:45:08+02:00 |
| Ahead / Behind مقابل `main` | **578 / 2** |
| الـcommits المختلفة | 578 (git cherry: +2 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 2 files changed, 107 insertions(+), 283 deletions(-) |
| PR مرتبط | #563 closed, not merged |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-neon-pitr-sequential-branch-capacity` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `backend/scripts/collect-production-recovery-point.js` | DIFFERS(+90/-383) |
| `backend/test/production-recovery-point-collector.test.js` | DIFFERS(+22/-25) |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** PITR recovery evidence collector using one temporary branch slot at a time (sequential create/measure/delete)

**المشكلة المعالَجة:** Neon plan branch limits were exhausted when two temporary recovery branches existed simultaneously; evidence collection failed with capacity errors instead of running to completion.

**مواضع التنفيذ:** Sequential two-pass recovery: create temporary read-only child branch #1, measure row-hash/RLS/policy manifests, delete it, then create child #2 at the same historical timestamp. Only branches created by the invocation may be deleted.

## 4. المقارنة المباشرة بـ`main`

STRUCTURAL REGRESSION RISK. main's collector additionally implements `evidenceDigestV1` (HMAC-SHA256 domain-separated digest), `redactCredentials()` (strips postgres URI passwords and password/secret/token assignments) and a fixed-identifier `safeReason()` allow-list. The branch version has none of these — it would re-introduce credential material into recovery evidence.

## 5. الاختبارات والأدلة

RAN: `node --test test/production-recovery-point-collector.test.js` in an isolated worktree → exit 0, `# pass 13`, `# fail 0`. NOTE: this validates the branch's own older suite, not superiority — main's suite is larger and is what gates `verify`.

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`MAIN_STRONGER`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **2** ملف.
- PRs مرتبطة: #563 closed, not merged.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — porting deletes main's credential-redaction and digest hardening. Keep branch only as historical reference for the sequential-slot idea, which main already implements.**

---
