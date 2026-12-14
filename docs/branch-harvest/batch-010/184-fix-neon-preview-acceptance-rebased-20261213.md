# Branch 184 — `fix/neon-preview-acceptance-rebased-20261213`

> الدفعة: `batch-010` · رقم الحصر: **184** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 184 |
| الاسم الكامل | `fix/neon-preview-acceptance-rebased-20261213` |
| SHA الرأس | `9d5794a66e936256ab23a507275010eff4c64e79` |
| تاريخ آخر commit | 2026-12-13T23:50:12+02:00 |
| Ahead / Behind مقابل `main` | **15 / 5** |
| الـcommits المختلفة | 15 (git cherry: +4 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 2 files changed, 13 insertions(+), 2 deletions(-) |
| PR مرتبط | #1015 closed, not merged |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-neon-preview-acceptance-rebased-20261213` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `.github/workflows/digital-twin-postgres-live.yml` | IDENTICAL |
| `docs/closure/final-blocked-22/ITEM_205.md` | DIFFERS(+34/-39) |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Preview acceptance workflow targeting (branch-name allow-list widening)

**المشكلة المعالَجة:** The Neon Preview acceptance job was skipped on the feature branch because its `if:` allow-list named only three historical branches.

**مواضع التنفيذ:** `.github/workflows/digital-twin-postgres-live.yml` — the branch adds its own name to the pull_request branch allow-list so the isolated Preview job executes.

## 4. المقارنة المباشرة بـ`main`

The workflow file is byte-identical on main: the allow-list edit is already present, so the branch makes no new change. Only ITEM_205.md carries 34/39 lines of divergent prose.

## 5. الاختبارات والأدلة

Workflow YAML parses; behaviour is branch-name gated and cannot be exercised as-is (the branch name is not main). Recorded as gap, not a pass.

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`DUPLICATE`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **1** ملف.
- PRs مرتبطة: #1015 closed, not merged.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — workflow identical on main; ITEM_205.md divergence is stale documentation, not evidence.**

---
