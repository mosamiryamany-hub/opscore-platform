# Branch 199 — `fix/production-work-order-isolation-probe-guardrails-20261203`

> الدفعة: `batch-010` · رقم الحصر: **199** · المرجع: `main` @ `7124c7992e77a95e8ee3d20df51f1be61e7bd766` · تاريخ الفحص: 2026-12-14

## 1. تثبيت الهوية

| الحقل | القيمة |
|---|---|
| رقم الحصر | 199 |
| الاسم الكامل | `fix/production-work-order-isolation-probe-guardrails-20261203` |
| SHA الرأس | `d6a59cf64dbc76c9e61cfed4ff984fdec861f863` |
| تاريخ آخر commit | 2026-12-03T21:19:03+02:00 |
| Ahead / Behind مقابل `main` | **546 / 3** |
| الـcommits المختلفة | 546 (git cherry: +3 غير ممتص / -0 ممتص) |
| الحجم مقابل merge-base | 2 files changed, 10 insertions(+), 4 deletions(-) |
| PR مرتبط | no PR |
| الحالة على الريموت | LIVE (تحقق عبر `git ls-remote`، مطابق للسجل) |
| وسـم أرشيفي يغطي الرأس | `archive/harvest/fix-production-work-order-isolation-probe-guardrails-20261203` |

## 2. مقارنة blob مقابل `main`

| الملف | الحالة |
|---|---|
| `backend/scripts/collect-production-session-isolation.js` | DIFFERS(+5/-55) |
| `backend/test/production-session-isolation-collector.test.js` | DIFFERS(+2/-4) |

`IDENTICAL` = نفس كائن الـblob الموجود على `main` بالبايت (مستوعب). `DIFFERS(+a/-b)` = فرق فعلي مقاس عبر `git diff --numstat origin/main <sha> -- <path>`.

## 3. الميزة/التغيير وموضع التنفيذ

**الميزة:** Guardrails on the production work-order session-isolation probe (timeout + error-code capture)

**المشكلة المعالَجة:** The isolation probe could hang on a slow endpoint and lost the upstream error code when a denial occurred, so isolation failures were indistinguishable from timeouts.

**مواضع التنفيذ:** Branch version: `httpJson(base, method, pathname, {token, body})` — no extra header passthrough, `AbortSignal.timeout(15000)`, and NO `safeHttpErrorCode()`.

## 4. المقارنة المباشرة بـ`main`

main is STRONGER: it restores the `headers: extraHeaders` passthrough, raises the timeout to 30000 ms, and adds `safeHttpErrorCode(response)` plus `isIsolationDenial` covering 401/403/404. 55 lines larger than the branch, i.e. the branch deletes main's guardrails.

## 5. الاختبارات والأدلة

RAN on this head in an isolated worktree: `node --test test/production-session-isolation-collector.test.js` → exit 0, `# pass 7`, `# fail 0` — against the branch's reduced suite (main's suite is 4 lines larger and asserts more).

> قاعدة التحقق المطبقة: وجود كود ≠ اكتمال ميزة؛ وجود workflow ≠ تنفيذ إنتاجي؛ تقرير أو artifact لا يُقبل دليل قبول دون التحقق من محتواه.

## 6. التصنيف

**`MAIN_STRONGER`**

## 7. فحص الاعتماديات وترشيح الحذف

- إشارات إلى اسم الفرع داخل `.github` و`backend/scripts` و`scripts` و`docs/ops` على `main`: **0** ملف.
- PRs مرتبطة: no PR.
- وسـم أرشيفي دائم يشير إلى الرأس: نعم.
- النتيجة: **`DELETE_CANDIDATE_PENDING_DEPENDENCY_AUDIT`** — لا يُسمح بالحذف في هذه الدفعة تحت أي ظرف.

## 8. التوصية

**DO_NOT_PORT — porting would remove safeHttpErrorCode and halve the timeout.**

---
