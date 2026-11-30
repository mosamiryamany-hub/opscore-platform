# INFRASTRUCTURE_AUDIT — WS-01 (read-only)

**Generated (UTC):** 2026-11-30T06:53:41.237469+00:00  
**Baseline main SHA (WS-00 continuity):** `54023cd9ec46594a36c696e033c9f1a38a83dc6f`  
**Method:** GitHub API + Vercel API + Neon API + live HTTP. **No mutations.** No AUTHORIZE. No merges.

Classification: Confirmed | Implemented | Unverified | Failed | Blocked | Not Required | Accepted

---

## 1. GitHub

### 1.1 Repository controls (Confirmed)

| Item | Value |
|------|-------|
| Ruleset | `protect-main` id `26995740` enforcement **active** |
| Bypass actors | `[]` (empty) |
| Rules | deletion, non_fast_forward, required_status_checks |
| strict_required_status_checks_policy | True |
| Actions enabled | True |
| allowed_actions | all |
| sha_pinning_required | False |
| Environments | 1 — `production` with branch_policy protection |
| Actions secrets (names only) | **15** |

### 1.2 Required status checks (Confirmed)

- `verify`
- `vercel-contract-verify`
- `isolated-postgres-rls-and-http-acceptance`


### 1.3 Actions secret inventory (names only — Confirmed)

| Secret name | Last updated (API) |
|-------------|--------------------|
| `DATABASE_URL` | `2026-11-13T19:47:28Z` |
| `NEON_API_KEY` | `2026-11-26T13:58:50Z` |
| `OPSC_DATABASE_URL` | `2026-11-13T19:47:28Z` |
| `OPSC_EVIDENCE_OWNER_URL` | `2026-11-23T14:03:07Z` |
| `OPSC_PG_ACCEPTANCE_HOST` | `2026-11-10T21:18:27Z` |
| `OPSC_PG_ACCEPTANCE_HOST_PREVIEW` | `2026-11-22T20:57:15Z` |
| `OPSC_PG_ACCEPTANCE_URL` | `2026-11-10T21:18:27Z` |
| `OPSC_PG_ACCEPTANCE_URL_PREVIEW` | `2026-11-22T20:56:53Z` |
| `OPSC_PRODUCTION_RESTORE_PROOF_SHA256` | `2026-11-19T10:43:28Z` |
| `OPSC_RELEASE_PACKAGE_ATTESTATION_KEY` | `2026-11-29T07:07:22Z` |
| `OPSC_TENANT_CONTEXT_HMAC_KEY` | `2026-11-26T13:58:52Z` |
| `OPSC_TENANT_CONTEXT_KEY_ID` | `2026-11-26T13:58:52Z` |
| `VERCEL_ORG_ID` | `2026-11-29T07:07:23Z` |
| `VERCEL_PROJECT_ID` | `2026-11-29T07:07:22Z` |
| `VERCEL_TOKEN` | `2026-11-29T03:36:32Z` |


**Note:** Values never retrieved. Presence ≠ correctness. Stale secret risk is operational, not proven by name list alone.

### 1.4 Critical GitHub ↔ Vercel wiring (Confirmed names)

| Secret | Role (inferred from name) |
|--------|---------------------------|
| VERCEL_TOKEN / VERCEL_ORG_ID / VERCEL_PROJECT_ID | Deploy workflow credentials |
| OPSC_RELEASE_PACKAGE_ATTESTATION_KEY | Release HMAC (also mirrored on Vercel) |
| OPSC_TENANT_CONTEXT_* | Tenant context signing |
| NEON_API_KEY / DATABASE_URL / OPSC_*_ACCEPTANCE_* | DB acceptance & migration paths |

---

## 2. Vercel (Fiber Nexus)

### 2.1 Project (Confirmed)

| Field | Value |
|-------|-------|
| Project | `opscore-platform` |
| Project id | `prj_55IixPihXfnI6YSlkmTC0Vh0sV3J` |
| Account / team | `team_GNfb9fwzFwm86So7YnL28l3u` (Fiber Nexus) |
| Git link via API | **None** (`link` empty) — **Confirmed gap:** Vercel project is **not** API-linked to GitHub repo (deployments still carry githubCommitSha in meta when triggered from Actions) |
| Targets | production, preview |

### 2.2 Domains (Confirmed)

| Domain | verified |
|--------|----------|
| `opscore-platform.vercel.app` | True |
| `opscore-platform-75114c17c436347d94.vercel.app` | True |


### 2.3 Production alias binding (Confirmed)

| Target | Deployment id | URL |
|--------|---------------|-----|
| **production** | `dpl_GmvhxAffhNvjyuumUBLYQSTnYgfQ` | `opscore-platform-lry5bqvhi-fiber-nexus.vercel.app` |
| preview | `dpl_SkUkfXNWQme4HuzsBzDSCsABhZoS` | `opscore-platform-50a6hpp74-fiber-nexus.vercel.app` |

**Live domain probe:** `opscore-platform.vercel.app` → deployment **`dpl_GmvhxAffhNvjyuumUBLYQSTnYgfQ`** · commit **`4df283b4182a`** · release **UNVERIFIED** · isolation **NOT_CERTIFIED**.

**Divergence:** main tip `54023cd9ec46` ≠ domain commit `4df283b4182a`. Newer READY deployments exist (e.g. `1c02a9959524`, `ac4f52e6c19b`) but **are not** the production alias target.

### 2.4 Recent deployments (Confirmed sample)

| uid | state | target | commit |
|-----|-------|--------|--------|
| `dpl_SkUkfXNWQme4HuzsBzDSCsABhZoS` | READY | None | `737a97f8c349` |
| `dpl_21f7hvYvYk3hCnZBuE5kJxMTAJTW` | READY | production | `1c02a9959524` |
| `dpl_fjv5oBUcZBRNAzGHxbgAQM5unvJr` | READY | production | `60a72d7cec41` |
| `dpl_Hne1onmLjvvXa2frAqzatydqMgtb` | READY | production | `ac4f52e6c19b` |
| `dpl_FFmy9uD7BBUoAdZ1RmNzu46tSdG1` | READY | production | `ac4f52e6c19b` |
| `dpl_6JqDcvxJD9NbUoBcBRn6N93j7jmv` | READY | production | `ac4f52e6c19b` |
| `dpl_GmvhxAffhNvjyuumUBLYQSTnYgfQ` | READY | production | `4df283b4182a` |
| `dpl_4VtfQ4X3iHu5JAseicXAoCserJLB` | READY | production | `4df283b4182a` |
| `dpl_5RwfDHqxJE2XzHHi8ffLfxaF1SYX` | READY | production | `11a777a49fa9` |
| `dpl_Gfiqc69Y2LWa7MUqp54ngjT9wARn` | READY | production | `11a777a49fa9` |


### 2.5 Environment variables (names only — Confirmed count=49)

Stored as `artifacts/VERCEL_ENV_NAMES.csv` (key|target|type|id). **Values not read.**

Notable production attestation keys present by name:

- `OPSC_RELEASE_PACKAGE_ATTESTATION_KEY` (sensitive, id `XrMFsz6VSQ5RwWQ6`)
- `OPSC_PRODUCTION_PROBE_DEPLOYMENT_ID`
- `OPSC_PRODUCTION_ISOLATION_CERTIFICATION` (historically plain NOT_CERTIFIED in prior probes)
- `OPSC_TENANT_CONTEXT_KEY_JSON` / HMAC key material names

---

## 3. Neon

### 3.1 API access with provided key (Blocked / degraded)

| Observation | Detail |
|-------------|--------|
| `GET /projects` | **400** `org_id is required` |
| `GET /users/me` | plan **free**, `projects_limit` **0**, email `mosamiryamany@gmail.com` |
| Organizations endpoint | empty / unusable for listing in this session |
| Known historical project ids | not re-validated this run when list API failed |

**Classification:** Neon infrastructure map is **Unverified under current API key identity**. Prior conversation evidence (not re-proven this run) referenced projects such as `opscore-production` / PostgreSQL 18 — those claims are **not** re-confirmed in WS-01 without successful project list.

**Action required (human):** supply org_id or a Neon API key with project list scope, or confirm org membership in console. WS-01 does **not** invent project inventory.

---

## 4. Dependency map (Confirmed edges)

```
GitHub repo opscore-platform
  ├─ Ruleset protect-main → required checks → Actions
  ├─ Actions secrets → Vercel API + Neon URLs (names only)
  └─ workflow_dispatch AUTHORIZE path → Vercel deploy + env publish
Vercel project opscore-platform (Fiber Nexus)
  ├─ Domain opscore-platform.vercel.app → dpl_GmvhxAff… @ 4df283b (UNVERIFIED)
  ├─ Other READY dpls @ newer SHAs (not aliased)
  └─ Env vars → Postgres/Neon connection names (sensitive)
Neon
  └─ [Unverified this run — API org_id barrier]
```

## 5. Infrastructure gaps (WS-01)

| ID | Classification | Statement |
|----|----------------|-----------|
| I-GIT-LINK | Confirmed gap | Vercel `link` to GitHub empty in API |
| I-ALIAS-LAG | Confirmed | Production alias on older commit than main |
| I-CERT | Failed/Unverified | Live NOT_CERTIFIED |
| I-NEON-API | Blocked | Cannot list projects with current key response |
| I-SECRET-FRESHNESS | Unverified | Secret names present; value correctness not tested this run |
| I-CUSTOM-DOMAIN | Confirmed absence | Only `*.vercel.app` domains listed |

## 6. WS-01 gate

| Criterion | Status |
|-----------|--------|
| GitHub controls documented | **PASS** |
| Actions secret **names** inventoried | **PASS** |
| Vercel project/deploys/domains/env **names** | **PASS** |
| Production alias vs main divergence recorded | **PASS** |
| Neon map complete | **FAIL / Blocked** (API) |
| No production mutation | **PASS** |
| No commercial closure claim | **PASS** |

### Gate decision

**WS-01 Partially Accepted:** GitHub + Vercel maps **Accepted as documentation**. Neon map **not Accepted** until org-scoped API access is restored. Overall infrastructure audit **does not** unlock production AUTHORIZE by itself.

## 7. Explicit non-actions

- No secret value reads beyond prior operational necessity
- No env writes, domain re-alias, AUTHORIZE, or PR merges
- No Neon settings changes
