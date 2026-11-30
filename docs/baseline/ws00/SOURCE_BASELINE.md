# SOURCE_BASELINE — OpsCore Platform (WS-00)

**Generated (UTC):** 2026-11-30T06:49:02.434908+00:00  
**Method:** GitHub API + live HTTP probes only. No `main` edits. No Neon/Vercel mutations.  
**Classification legend:** Confirmed | Implemented | Unverified | Failed | Blocked | Not Required | Accepted

---

## 1. Repository identity (Confirmed)

| Field | Value |
|-------|-------|
| Full name | `mosamiryamany-hub/opscore-platform` |
| Visibility | public (`private=False`) |
| Default branch | `main` |
| Open issues (API count) | 36 |
| Last push | `2026-11-30T06:32:37Z` |
| **main SHA** | `54023cd9ec46594a36c696e033c9f1a38a83dc6f` |
| main message | fix(licenses): bind third-party inventory to current main SBOM tip |
| main author date | `2026-11-29T17:37:03Z` |

## 2. Live Hosted surface (Confirmed measurements)

| Probe | Result |
|-------|--------|
| `GET /api/health` | See `live_health.json` artifact |
| `GET /api/verify/release` status | **`UNVERIFIED`** |
| sourceCommit (domain) | `4df283b4182a83ddb3931304a8af5a3279146995` |
| productionIsolationCertification | **`NOT_CERTIFIED`** |
| commercialClosure | `UNVERIFIED` |

**Interpretation:** Domain tip and `main` tip are **not the same**. Live remains **UNVERIFIED / NOT_CERTIFIED** relative to current main. Hosted production promotion is **outside WS-00** and requires explicit AUTHORIZE.

## 3. Source tree (Confirmed)

| Metric | Count |
|--------|-------|
| Git tree entries (recursive) | 1059 (truncated=False) |
| SQL migrations `backend/sql/postgres/*.sql` | **76** (000 → 077 inclusive span) |
| Last migration files | `backend/sql/postgres/077_webhook_retry_dlq.sql` |
| Workflows under `.github/workflows` | 41 |
| Test-related paths | 209 |
| Named branches (API pages) | **541** |
| Open PRs | **29** |

### Delivery / runtime markers on main

| Path / marker | Present |
|---------------|---------|
| `install.sh` | yes |
| `backend/docker-compose.self-hosted.yml` | yes |
| `backend/docker/Caddyfile` | yes |
| webhook DLQ modules | yes (partial file set) |
| `backup-postgres-encrypted.js` | yes |
| `scripts/verify-sbom.js` | yes |
| third-party license inventory | yes |
| `pgbackrest` paths | **0** |
| `keycloak` paths | **0** |
| `branding.config` paths | **0** |

## 4. Toolchain (Confirmed from package.json)

| Item | Value |
|------|-------|
| App version | 0.11.62 |
| Node engines | `>=22.23.4 <23` (**not** Node 26) |

## 5. Recent main CI (Confirmed sample)

- `46293777021` Scheduled · completed/success · `54023cd9ec` · dynamic
- `46290606084` OpsCore CI · completed/success · `54023cd9ec` · push
- `46290605929` Push on main · completed/success · `54023cd9ec` · dynamic
- `46290605922` OpsCore secure release · completed/success · `54023cd9ec` · push
- `46290606025` vercel-deploy · completed/success · `54023cd9ec` · push
- `46289270995` vercel-deploy · completed/failure · `1c02a99595` · workflow_dispatch
- `46288743467` Self-hosted installer safety checks · completed/success · `1c02a99595` · push
- `46288743437` Self-hosted Docker acceptance · completed/success · `1c02a99595` · push
- `46288743511` OpsCore CI · completed/success · `1c02a99595` · push
- `46288743860` Push on main · completed/success · `1c02a99595` · dynamic
- `46288743463` vercel-deploy · completed/success · `1c02a99595` · push
- `46251851598` Digital Twin PostgreSQL 18 Isolated RLS an · completed/success · `60a72d7cec` · schedule


Notable: push CI on `54023cd9ec` includes **OpsCore CI success** and **vercel-deploy success** (push path). Manual **AUTHORIZE** runs have **failed** on prior SHAs — do not equate push success with production CERTIFIED.

## 6. Open PR portfolio (Confirmed count=29)

Full machine table: `artifacts/BRANCH_PR_COMMIT_INVENTORY.csv`.

### Structural findings (Confirmed)

1. **GIS / Digital Twin chain** remains multi-hop drafts (#503→#505→#508→#509→#510→#513, plus #498/#499). Depth prevents treating any single green PR as product completion.
2. **Webhook follow-ups** #545–#548 partially **dirty/orphaned** relative to main which already absorbed DLQ baseline + replay path in earlier merges — re-base required before any merge claim.
3. **Buyer delivery #497** large (≈97 commits / 105 files class) — not a small fix.
4. **License #553** superseded in practice by main tip message binding inventory (see main SHA message); still listed open/draft until closed deliberately.
5. **PITR #562/#563** both draft; historical probe job remains **skipped by design** on PRs — green ≠ PITR proven.
6. **541 branches** in API inventory — high branch debt; cleanup is operational hygiene, not a feature.

## 7. Rulesets (Confirmed)

- Active ruleset `protect-main` id `26995740` (branch target).

## 8. Known gaps register (WS-00 view only)

| Gap ID | Classification | Statement |
|--------|----------------|-----------|
| G-HOSTED-CERT | Failed / Unverified | Live `/api/verify/release` = UNVERIFIED, NOT_CERTIFIED; domain not bound to current main tip |
| G-PGBACKREST | Unverified | No pgBackRest paths on main tree |
| G-BUYER-VPS | Unverified | No independent buyer VPS acceptance evidence in this baseline |
| G-MOBILE-PROD-SIGN | Blocked (buyer) | Production store signing / device matrix not in WS-00 scope |
| G-GIS-CHAIN | Implemented (partial) / Unverified product | GIS features on main through 074–075; remaining PR chain draft |
| G-WHITE-LABEL | Unverified | No branding.config on main; #497 open |
| G-NEON-PROTECT | Blocked (plan) | Prior measurement: protected branch quota exhausted on free plan |
| G-COMMERCIAL | Not Accepted | `commercialClosure` remains non-attested commercially |

## 9. WS-00 gate checklist

| Criterion | Status |
|-----------|--------|
| main SHA recorded accurately | **PASS** |
| Open PRs paginated and listed | **PASS** (29) |
| Branches paginated (API) | **PASS** (541) |
| Migrations inventoried | **PASS** (76) |
| Workflows listed | **PASS** (41) |
| Live release probed | **PASS** (UNVERIFIED recorded honestly) |
| No claim that CI green ⇒ commercial closure | **PASS** |
| No main mutation in WS-00 | **PASS** |

### Gate decision

**WS-00 Accepted as documentation baseline only.**  
It does **not** accept product, security, recovery, or commercial closure.

## 10. Explicit non-actions this workstream

- No merge to `main`
- No AUTHORIZE_PRODUCTION_RELEASE
- No Neon/Vercel setting changes
- No deletion of branches
- No technology version upgrades

## Next workstream (only after human acknowledgment of this baseline)

**WS-01 Infrastructure Audit** — GitHub rules/secrets surfaces, Vercel deployments map, Neon project map — still read-only unless separately authorized.
