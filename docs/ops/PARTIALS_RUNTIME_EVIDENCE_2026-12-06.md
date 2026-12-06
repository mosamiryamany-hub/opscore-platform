# Runtime evidence for residual partials — 2026-12-06

**Main tip at dispatch:** `06e4646a0c3a`  
**Collector:** workflow_dispatch from authorized maintainer session.

## Item 205 — Neon Preview acceptance on current main lineage

| Field | Value |
|-------|-------|
| Run | [47630921777](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47630921777) |
| Workflow | `apply-preview-migrations` |
| Branch input | `br-muddy-pine-bbrexgxx` |
| Database | `opscore_acceptance` |
| Result | **success** (`apply-preview-only`) |
| Notes | Applied migrations + HTTP commercial acceptance + HMAC ephemeral key revoked. Head SHA of run: `06e4646a0c3a` (includes post-082 lineage; 083 present on tip). |

**Classification:** CLOSED-IN-REPO + OPERATIONAL proof on isolated Preview. Not production Neon apply.

## Items 73 / 78-related — WAL / PITR acceptance

| Field | Value |
|-------|-------|
| Run | [47630942422](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47630942422) |
| Workflow | Self-hosted PostgreSQL 18 WAL PITR acceptance |
| Result | **success** |
| Scope | Simulated RPO/RTO in CI, not production SLA certification |

## Items 68–69 protocol path — paired offhost acceptance

| Field | Value |
|-------|-------|
| Run | [47630943997](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47630943997) |
| Workflow | self-hosted-paired-offhost-acceptance |
| Result | **success** |
| Scope | Real S3 API protocol + PG18 paired bundle recovery harness (provider-agnostic). Live B2 write requires separate authorized run. |

## Live B2 paired write (68–69 commercial object store)

| Field | Value |
|-------|-------|
| Run | [47630940845](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/47630940845) |
| Result | **failure** at Install PostgreSQL 18 client (container apt) |
| Follow-up | Workflow hardened off nested container to host runner + apt retries (this PR). Re-dispatch after merge required for CLOSED on live B2 object. |

## Still EXTERNAL / buyer-bound

| IDs | Reason |
|-----|--------|
| 50, 75 | Patch ref / key custody assignment |
| 70–71 | Client-server schedule + alerts |
| 206 | Hosted Neon PITR window proof |
| 232, 235 | Buyer VPS + hardware measure |
| 77, 80–81, 89, 100 (full) | Full isolated DR matrix on buyer hosts |

