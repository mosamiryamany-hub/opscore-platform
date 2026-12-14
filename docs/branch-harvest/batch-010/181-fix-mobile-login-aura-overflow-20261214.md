# Branch 181 — `fix/mobile-login-aura-overflow-20261214`

> الدفعة: `batch-010` · رقم الحصر: **181** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 181 |
| الاسم الكامل | `fix/mobile-login-aura-overflow-20261214` |
| SHA الرأس | `ea3fc932ceba0241a7560ddab14c719d62b033c0` |
| تاريخ آخر commit | 2026-12-14T10:39:33+02:00 |
| Ahead / Behind مقابل `main` | **8 / 1** |
| الـcommits المختلفة | 8 (git cherry: +0 غير ممتص / -1 ممتص) |
| الحجم مقابل merge-base | 1 file changed, 1 insertion(+), 1 deletion(-) |
| PR مرتبط | #1027 closed (not merged), 2026-12-14T10:42:50Z |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-mobile-login-aura-overflow-20261214` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `mobile/src/components/LoginGate.js` | IDENTICAL |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Login screen aura overflow clipping

**المشكلة المعالَجة:** Decorative absolute-positioned aura circles (auraCyan/auraViolet) escaped the login screen and produced horizontal scroll / visual bleed on narrow Android viewports.

**مواضع التنفيذ:** StyleSheet key `screen` gains `overflow:'hidden'` in mobile/src/components/LoginGate.js (line 176). Single-token style change; no logic, no state.

## 4. المقارنة المباشرة بـ`main`

main already carries the identical byte: `git rev-parse origin/main:mobile/src/components/LoginGate.js` == `git rev-parse <branch>:...` = identical blob. The three-dot diff shows the +overflow delta only because the branch predates main's incorporation.

## 5. الاختبارات والأدلة

No test file on this branch or on main for the style key; only manual visual verification is possible. Not runnable — recorded as gap.

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`DUPLICATE`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **0** ملف.
- PRs مرتبطة: #1027 closed (not merged), 2026-12-14T10:42:50Z.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — content already on main.**

---
