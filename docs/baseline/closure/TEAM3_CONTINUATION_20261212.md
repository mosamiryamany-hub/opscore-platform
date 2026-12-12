# OpsCore — Team 3 continuation report (items 159/163/179/194/198/205/206/231/232/233/234/242)

main = `fe9ed2b818c79c6fbb2e4d730ac0fc0f066e18c9` · branch `closure/team-3-integrations-governance-final-20261212`

## Ledger

| Status | Count |
|---|---:|
| CLOSED | 196 |
| OPEN | 0 |
| PARTIAL | 17 |
| BLOCKED | 29 |
| **TOTAL** | **242** |

Promoted in this turn: **198 only**. Evidence strings for 159/163/233/234 were rewritten with this turn's measurements; their statuses did not change.

## Item status

| # | Status | Evidence | Missing input |
|---:|---|---|---|
| 159 | PARTIAL | `backend/src/telegram-delivery.js` + 4/4 tests; live probe `TELEGRAM_NOT_CONFIGURED` missing both vars; webhook foundation 26/26 | Bot token + chat ID + authorised recipient |
| 163 | PARTIAL | 2 domains both `*.vercel.app`; TLS `CN=*.vercel.app` GTS WR1 2026-10-31→2027-01-29; `GET /v5/domains` HTTP 403 `missingToken:true` | Account-domain-scoped token + registered domain + DNS control |
| 179 | BLOCKED | No alert channel symbol or provider module in `backend/src` | Real channel credential + human recipient |
| 194 | PARTIAL | Inventory: 1+1+13 deps, all `UNLICENSED`; fonts all `system-ui`/CSS vars | Lawyer's signed opinion |
| 198 | **CLOSED** | Key present (repo + `production` env); `vercel-deploy.yml:974,979,986,1125`; fail-closed `:980`,`:1126`; zero log sites; `release-proof.test.js` 21/0/0; not rotated | — |
| 205 | CLOSED | Branch `br-flat-firefly-bcjo64a7` HTTP 201; SQL `139/138/296` | — |
| 206 | CLOSED | PITR `br-fancy-wave-bc2kxqxm` @ `2026-12-12T12:01:17Z`, `parent_lsn 0/19B1C910`, SQL identical | — |
| 231 | BLOCKED | No signed third-party report in repo or API | Security firm's signed report |
| 232 | BLOCKED | No buyer, environment or sign-off | The buyer |
| 233 | PARTIAL | `docker info` ServerVersion 29.1.3; Compose v2 2.40.3; `docker compose config` exit 1 `required variable POSTGRES_SUPERUSER_PASSWORD is missing`; `install.sh` 217 lines with gates at 25/59/62/179/213; 6 services declared | `.env.self-hosted` + built images + clean host |
| 234 | PARTIAL | 11 flow files: **51 pass / 4 fail**; all reds fail `cannot start a transaction within a transaction` | Fixing the double-BEGIN defect, then a green run on a post-merge SHA |
| 242 | BLOCKED | CI ≠ review by the owner's own condition | Independent reviewer's signed report |

## The one real code defect found

Three test files fail with the **same** error, which makes it one defect rather than three:

`cannot start a transaction within a transaction` in `critical_work_order_e2e_coherence.test.js`, `outbox_commercial_events.test.js` and `tenant_governance.test.js`.

Reproduced on `fe9ed2b8` against PostgreSQL 16 with `DATABASE_URL=postgres://opscore_test:test@localhost:5432/opscore_live`. Not fixed in this turn: a transaction-ownership change touches the tenant-context path, and shipping it without a full regression run would be the opposite of what this project requires.

## Contradiction still open

Production alias serves `1e39edc00411`; `main` is `fe9ed2b8`.

## Safety

No merge to main, no production deploy, no secret read/printed/rotated, no Neon or Vercel mutation, no CodeQL dismissal. `POSTGRES_PARITY_RESULT.json` mutation from the test run was reverted before commit.
