# مقارنة تفصيلية — الفروع 181–200 مقابل `main`

> `main` = `7124c7992e77a95e8ee3d20df51f1be61e7bd766` (هو نفسه SHA خط الأساس المسجل `7124c7992e77a95e8ee3d20df51f1be61e7bd766` — لا انحراف). فرع التوثيق الأساس: `9dbea5791c50283053e040ca964b0fbe09edf8c7`.

## جدول القياس الفعلي

| # | الفرع | SHA | آخر commit | A/B | commits | ملفات | الفرق مقابل merge-base | cherry +/- | التصنيف |
|---|---|---|---|---|---|---|---|---|---|
| 181 | `fix/mobile-login-aura-overflow-20261214` | `ea3fc932ceba` | 2026-12-14 | 8/1 | 8 | 1 | 1 file changed, 1 insertion(+), 1 deletion(-) | +0/-1 | `DUPLICATE` |
| 182 | `fix/neon-migration-target-identity-guard-20261115` | `ffc5ad3f0998` | 2026-11-15 | 1103/20 | 1103 | 3 | 3 files changed, 455 insertions(+), 25 deletions(-) | +20/-0 | `MAIN_STRONGER` |
| 183 | `fix/neon-pitr-sequential-branch-capacity` | `3076045a029d` | 2026-11-29 | 578/2 | 578 | 2 | 2 files changed, 107 insertions(+), 283 deletions(-) | +2/-0 | `MAIN_STRONGER` |
| 184 | `fix/neon-preview-acceptance-rebased-20261213` | `9d5794a66e93` | 2026-12-13 | 15/5 | 15 | 2 | 2 files changed, 13 insertions(+), 2 deletions(-) | +4/-0 | `DUPLICATE` |
| 185 | `fix/neon-preview-acceptance-target-20261213` | `953c39b9fc14` | 2026-12-13 | 21/6 | 21 | 3 | 3 files changed, 41 insertions(+), 3 deletions(-) | +6/-0 | `DOCS_ONLY` |
| 186 | `fix/neon-preview-acceptance-target-main-20261213` | `38e4893de84c` | 2026-12-13 | 17/2 | 17 | 2 | 2 files changed, 13 insertions(+), 2 deletions(-) | +2/-0 | `DUPLICATE` |
| 187 | `fix/neon-preview-auth-bootstrap-20261213` | `3fbcc6d99adb` | 2026-12-12 | 43/4 | 43 | 4 | 4 files changed, 161 insertions(+), 22 deletions(-) | +4/-0 | `DUPLICATE` |
| 188 | `fix/neon-preview-empty-http-db-20261214` | `5aa56d034e77` | 2026-12-14 | 10/16 | 10 | 6 | 6 files changed, 148 insertions(+), 57 deletions(-) | +16/-0 | `DUPLICATE` |
| 189 | `fix/neon-recovery-one-slot-rebased-20261129` | `3076045a029d` | 2026-11-29 | 578/2 | 578 | 2 | 2 files changed, 107 insertions(+), 283 deletions(-) | +2/-0 | `DUPLICATE` |
| 190 | `fix/owner-approval-retry-after-session-failure` | `98eb58e58bbd` | 2026-12-13 | 23/13 | 23 | 6 | 6 files changed, 82 insertions(+), 23 deletions(-) | +13/-0 | `DUPLICATE` |
| 191 | `fix/owner-approval-retry-rebased-20261213` | `2eb499073734` | 2026-12-14 | 14/9 | 14 | 7 | 7 files changed, 93 insertions(+), 24 deletions(-) | +7/-0 | `DUPLICATE` |
| 192 | `fix/postgres-autopilot-schema-20261113` | `4dcd3d172598` | 2026-11-13 | 1136/8 | 1136 | 4 | 4 files changed, 348 insertions(+), 1 deletion(-) | +8/-0 | `HOLD_FOR_EVIDENCE` |
| 193 | `fix/postgres-env-ca-file-20261211` | `09a5cce9c29d` | 2026-12-11 | 157/9 | 157 | 3 | 3 files changed, 70 insertions(+), 3 deletions(-) | +9/-0 | `DUPLICATE` |
| 194 | `fix/postgres-env-ca-file-20261211-r2` | `c67988c245e7` | 2026-12-11 | 156/3 | 156 | 3 | 3 files changed, 70 insertions(+), 3 deletions(-) | +3/-0 | `DUPLICATE` |
| 195 | `fix/postgres-env-ca-file-20261211-r3` | `6abaeab2fa8d` | 2026-12-11 | 155/3 | 155 | 3 | 3 files changed, 70 insertions(+), 3 deletions(-) | +3/-0 | `DUPLICATE` |
| 196 | `fix/production-database-url-fail-closed-20261113` | `96171518b496` | 2026-11-13 | 1136/2 | 1136 | 2 | 2 files changed, 99 insertions(+), 6 deletions(-) | +2/-0 | `DUPLICATE` |
| 197 | `fix/production-hold-staged-gate-20261115` | `32f2e3589591` | 2026-11-15 | 1103/3 | 1103 | 2 | 2 files changed, 22 insertions(+), 1 deletion(-) | +3/-0 | `MAIN_STRONGER` |
| 198 | `fix/production-release-gates-and-migration-verification-20261116` | `67ce5083b2bc` | 2026-11-16 | 1054/12 | 1054 | 8 | 8 files changed, 301 insertions(+), 167 deletions(-) | +12/-0 | `MAIN_STRONGER` |
| 199 | `fix/production-work-order-isolation-probe-guardrails-20261203` | `d6a59cf64dbc` | 2026-12-03 | 546/3 | 546 | 2 | 2 files changed, 10 insertions(+), 4 deletions(-) | +3/-0 | `MAIN_STRONGER` |
| 200 | `fix/read-only-migration-ledger-attestation-2026-11-12` | `f6fd8be439cd` | 2026-11-12 | 1170/18 | 1170 | 9 | 9 files changed, 474 insertions(+), 29 deletions(-) | +14/-4 | `MAIN_STRONGER` |

## منهجية القياس

- `git rev-list --left-right --count origin/main...<sha>` لكل فرع (A/B).
- `git cherry origin/main <sha>` لتمييز الـpatches الممتصة (`-`) من غير الممتصة (`+`).
- `git diff --numstat origin/main <sha> -- <path>` لكل ملف، و`git rev-parse origin/main:<path>` مقابل `git rev-parse <sha>:<path>` لكشف التطابق البايتي (blob identity).
- `git ls-remote --heads origin` للتأكد من بقاء الفروع العشرين LIVE ومطابقة أسمائها للسجل الأصلي.
- `git tag --points-at <sha>` لتأكيد وجود وسـم أرشيفي دائم لكل رأس.

### ملاحظة منهجية جوهرية

الفرق الثلاثي (`main...branch`) يقيس ما فعله الفرع نسبةً إلى **merge-base**، لا نسبةً إلى رأس `main` الحالي. لذلك يظهر فرق في فرع محتواه موجود بالفعل على `main`. الحكم في هذه الدفعة مبني على **مقارنة الـblob** (بايت ضد بايت) وليس على الفرق الثلاثي وحده، وهذا ما كشف أن `181` و`193/194/195` و`190/191` و`187` و`188` و`200` (ملف الـSQL) مستوعبة فعلاً.

## الفروع الثلاثة المتشابهة (184/185/186) ومتوأمتا (183/189)

- `184`, `185`, `186`: ثلاث محاولات لتغيير واحد — توسيع allow-list للوظيفة `Isolated Neon Preview` داخل `digital-twin-postgres-live.yml` بـ2–3 رموز.
- `183` و`189`: **نفس SHA الرأس** `3076045a029d05fe4832408900a2cd7c162d84f3` — لا محتوى مستقل.
- `193`, `194`, `195`: ثلاث إعادات لنفس تغيير CA-file؛ الملفات الثلاثة مطابقة بايتياً على `main` في الثلاثة.

### إحصاء

- فروع بمحتوى وظيفي مستقل غير مستوعب: **0**
- فروع مستوعبة/مكررة: **12**
- فروع توثيق فقط: **1**
- فروع `main` أقوى فيها: **6**
- فروع معلقة لأدلة: **1**