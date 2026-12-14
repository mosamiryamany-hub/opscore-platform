# Branch 190 — `fix/owner-approval-retry-after-session-failure`

> الدفعة: `batch-010` · رقم الحصر: **190** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 190 |
| الاسم الكامل | `fix/owner-approval-retry-after-session-failure` |
| SHA الرأس | `98eb58e58bbd811283235317f0ad22b0974ea556` |
| تاريخ آخر commit | 2026-12-13T14:26:18+02:00 |
| Ahead / Behind مقابل `main` | **23 / 13** |
| الـcommits المختلفة | 23 (git cherry: +13 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 6 files changed, 82 insertions(+), 23 deletions(-) |
| PR مرتبط | no PR |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-owner-approval-retry-after-session-failure` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `backend/docs/TRANSACTION_SCOPE_REVIEW.json` | DIFFERS(+1/-2) |
| `backend/scripts/release-test-runner.js` | IDENTICAL |
| `backend/src/owner-approval-login.js` | IDENTICAL |
| `backend/test/owner-approval-login.test.js` | IDENTICAL |
| `backend/test/red-team-route-contracts.test.js` | DIFFERS(+1/-2) |
| `tests/self-hosted-local-acceptance.sh` | IDENTICAL |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Owner-approval login retry after an expired/failed session

**المشكلة المعالَجة:** After a session expired mid-approval, the owner-approval login flow returned an error instead of re-establishing the session and retrying once.

**مواضع التنفيذ:** backend/src/owner-approval-login.js gains a bounded single retry; owner-approval-login.test.js covers it; the release-test-runner and the self-hosted acceptance script are touched for the new path.

## 4. المقارنة المباشرة بـ`main`

The three substantive artifacts (owner-approval-login.js, its test, release-test-runner.js, the self-hosted script) are BYTE-IDENTICAL on main. Only TRANSACTION_SCOPE_REVIEW.json and red-team-route-contracts.test.js differ by ±1–2 lines (registry bookkeeping).

## 5. الاختبارات والأدلة

RAN on the sibling head 191 (same source tree for these files): see 191. No separate run needed; source bytes identical.

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`DUPLICATE`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **0** ملف.
- PRs مرتبطة: no PR.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — already absorbed; ±1–2 line registry drift is not portable value.**

---
