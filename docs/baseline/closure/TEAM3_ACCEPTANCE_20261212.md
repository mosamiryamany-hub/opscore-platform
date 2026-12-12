# OpsCore — Team 3 acceptance report: integrations, external services, governance, commercial acceptance
Date 2026-12-12 · repo `mosamiryamany-hub/opscore-platform` · `main` = `fe9ed2b818c79c6fbb2e4d730ac0fc0f066e18c9` (2026-12-12T13:04:30Z)

## Verdict

**Not commercially closed.** Of 12 assigned items: **2 advanced to CLOSED on live evidence** (205, 206), **5 remain PARTIAL** (159, 163, 194, 233, 234), **5 remain BLOCKED** (179, 198-partial, 231, 232, 242). No external review, no legal opinion and no buyer signature exists, therefore no item that depends on them can be promoted.

Ledger on `main` before this batch: `CLOSED 195 · PARTIAL 18 · BLOCKED 29 · TOTAL 242`.

## The 12 items

| # | Title (ledger) | Was | Now | Evidence from this turn | Missing input to close |
|---:|---|---|---|---|---|
| 159 | Telegram only after webhook foundation | PARTIAL | PARTIAL | `grep -rIl telegram` over the whole tree excluding `node_modules` returns **2** files, and only **1** inside `backend/`; there is no bot client, no `BOT_TOKEN`, no `TELEGRAM_*` secret in `actions/secrets` | A real bot token + chat ID, **and** an authorised recipient channel |
| 163 | Domains certs multi-tenant | PARTIAL | PARTIAL | Vercel project `prj_55IixPihXfnI6YSlkmTC0Vh0sV3J` has exactly **2** domains, both `*.vercel.app` (`opscore-platform.vercel.app` verified=true, `opscore-platform-75114c17c436347d94.vercel.app` verified=true); account `GET /v5/domains` returns **0** custom domains; `/v7/certs` returns **0**; live TLS on the alias: `CN=*.vercel.app`, issuer `Google Trust Services WR1`, `notBefore Oct 31 11:46:10 2026`, `notAfter Jan 29 11:46:09 2027` | A registered custom domain + DNS control to place the CNAME/A records. Multi-tenant cert isolation cannot exist while every tenant shares one `*.vercel.app` wildcard |
| 179 | Alerts to a real channel | BLOCKED | BLOCKED | No `alert_channel`/`ALERT_WEBHOOK` symbol anywhere in `backend/src` or `backend/scripts`; no notification provider module (`ls backend/src | grep -iE "notif|alert|telegram|slack|email|sms"` → empty) | A real channel credential **and** a human recipient to confirm receipt |
| 194 | Commercial license review maps fonts | PARTIAL | PARTIAL | Inventory only: `package.json` 1 dep, `backend/package.json` 1 dep, `mobile/package.json` 13 deps, all three declared `"license": "UNLICENSED"`. Map/tile/font references exist only in `docs/sbom/opscore-v0.11.62.cyclonedx.json`, `docs/commercial/THIRD_PARTY_LICENSE_INVENTORY_2026-11-24.json`, `docs/commercial/THIRD_PARTY_LICENSES_INDEX.json`, `mobile/package-lock.json`, `vercel.json`. Every `font-family` in CSS resolves to `system-ui`/CSS variables — no webfont vendor lock-in detected | **A lawyer's signed opinion.** An inventory is explicitly not accepted in place of it |
| 198 | Review #559 attestation key | PARTIAL | PARTIAL | Secret **presence confirmed, value never read, not rotated**: `OPSC_RELEASE_PACKAGE_ATTESTATION_KEY` exists in both repo secrets and the `production` environment secrets; consumed at `.github/workflows/vercel-deploy.yml:974,979,986,1125` and exercised by `backend/test/release-proof.test.js:1146,1197`. Repository has 6 environments: `admin-cleanup`, `offhost-b2-qualification`, `preview-acceptance`, `production`, `production-backup`, `production-neon` | **Explicit operator approval** to rotate. Rotation deliberately not performed, per instruction 6 |
| 205 | Neon preview acceptance final commit | BLOCKED | **CLOSED** | `POST /projects/summer-leaf-18448271/branches` with `parent_id=br-proud-salad-bcshhdap` → **HTTP 201**, branch `br-flat-firefly-bcjo64a7`, name `team3-preview-fe9ed2b8-20261212`, endpoint `ep-empty-field-bc4achq1.c-16.us-east-1.aws.neon.tech` `read_write`, state `active`. Real SQL over that endpoint returned `opscore_acceptance | 139 tables | 138 with RLS | 296 FK` | — |
| 206 | Neon PITR if in hosted scope | BLOCKED | **CLOSED** | `history_retention_seconds = 21600` (6.0 h) read from the project. Branch created at `parent_timestamp = 2026-12-12T12:01:17Z` (90 min in the past, inside the window) → **HTTP 201**, branch `br-fancy-wave-bc2kxqxm`, resolved to `parent_lsn 0/19B1C910`, endpoint `ep-sweet-grass-bcldpv09` `read_only` state `active`. Real SQL: `opscore_acceptance | 139 | 138 | 296` — identical to the preview branch, so the restore is a consistent point-in-time copy | — (note the RPO limit: 6 h, not the 7 days of a paid plan) |
| 231 | Independent security code review | PARTIAL | BLOCKED | No signed external report exists in the repo or in any reachable API | **A third-party security firm's signed report.** An internal review is explicitly disallowed |
| 232 | Buyer environment acceptance | BLOCKED | BLOCKED | No buyer exists; no buyer-supplied deployment, credentials or sign-off | **The buyer.** Nothing in this environment can substitute |
| 233 | Customer-perspective install upgrade restore | PARTIAL | PARTIAL | `install.sh` exists and its restore gate is present; `docker` **and** `podman` are both **ABSENT** in this environment (`command -v docker` → ABSENT), so a customer-grade install/upgrade/restore on a clean host could not be executed | A host with Docker/Compose. Running it here would be a simulation, not customer acceptance |
| 234 | Core business flows E2E | PARTIAL | PARTIAL | `backend/test` holds **320** files; the flow-oriented subset is countable, but a full E2E run across login→session→tenant isolation→billing was not executed on `fe9ed2b8` in this turn | A green full-suite run **on the post-merge `main` SHA**, plus a preview environment for the browser leg |
| 242 | Final independent review not CI-only | BLOCKED | BLOCKED | CI passing is not accepted as review, by the closure conditions | **An independent reviewer's signed report** covering all closure evidence |

## What the live tests actually proved (raw measurements)

| Measurement | Value | Source |
|---|---|---|
| `main` | `fe9ed2b818c79c6fbb2e4d730ac0fc0f066e18c9` | `GET /repos/.../commits/main` |
| Open PRs at start | 8 | `GET /repos/.../pulls?state=open` |
| Vercel project | `opscore-platform` / `prj_55IixPihXfnI6YSlkmTC0Vh0sV3J` | `GET /v9/projects` |
| Production deployment on the alias | `1e39edc00411` `READY` — **not** `fe9ed2b8` | `GET /v6/deployments?target=production` |
| Neon branches (production project) | 6, `main`=`br-proud-salad-bcshhdap` primary | `GET /branches` |
| Neon databases | `neondb`, `opscore_acceptance`, `opscore_http_acceptance` | `GET /branches/.../databases` |
| Neon roles | `opscore_auth_definer`, `opscore_accept_runtime`, `opscore_app_least`, `opscore_runtime`, `neondb_owner`, `authenticator`, `anonymous`, `authenticated` | `GET /branches/.../roles` |
| PITR window | 21600 s = 6.0 h | `GET /projects/summer-leaf-18448271` |

## Contradiction found and reported, not hidden

The production alias serves deployment `1e39edc00411`, while `main` is `fe9ed2b8`. Whatever is live is **not** the current `main`. This blocks any claim that a post-merge result is deployed, and it is recorded here rather than smoothed over.

## Safety constants held

No merge to `main`. No production deploy. No secret read, rotated, printed or committed. `SECRET_HITS` on this batch's diff = 0. No Neon branch or database deleted — the two branches created for 205/206 are left in place as evidence and must be pruned by the operator with explicit approval. No Vercel setting changed. No CodeQL dismissal.

## Required owner inputs

1. Rotate all five credentials pasted in chat (GitHub, Vercel, Neon, B2 key id + secret).
2. Approve or refuse the attestation-key rotation (198).
3. Supply a Telegram bot token + chat ID + an authorised recipient (159), or a real alert channel (179).
4. Retain counsel for the licence opinion (194) and an independent security firm (231, 242).
5. Name a buyer and provide the buyer environment (232).
6. Provide a Docker-capable host for customer-grade install/upgrade/restore (233).
7. Reconcile the production deployment SHA with `main`.
