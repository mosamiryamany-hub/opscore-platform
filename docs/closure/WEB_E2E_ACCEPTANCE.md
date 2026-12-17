# Web E2E Acceptance

Status: **PARTIAL — live health proven; release and authenticated business-flow acceptance not certified**.

## Measured on 2026-12-17
| Probe | Result |
|---|---|
| `GET https://opscore-platform.vercel.app/api/health` | **HTTP 200**; `status=healthy`; version `0.11.62`; engine `postgres`. |
| `GET https://opscore-platform.vercel.app/api/verify/release` | **HTTP 200**, status **UNVERIFIED**; `sourceCommitIdentitySource=unverified`; source commit `9acf609578270f6f8f0c96fb3e418f36d411ef07`. |
| Current Production deployment | `dpl_7AxBaq4DqBxBVr4qsweQBMP5Ci5h`; state `READY`; source `cli`; commit `9acf609...`. |
| Current measured repository main | `86f5d9c6541321cdd47d483cd25963619233c728` (current main; application evidence base `0b6d5dd6...`). |
| Production evidence binding | **NOT_VERIFIED**; held probe deployment `dpl_28Fgc8eccF2uyTRgSuzVp5AyjKcL` does not match current deployment. |
| Signed tenant-route coverage | **0/68** routes verified; Production isolation certification **NOT_CERTIFIED**. |

## Not accepted
No authenticated customer/worker/admin end-to-end suite has been accepted against the current Production deployment. Health endpoint success does not certify login, OAuth, tenant isolation, Commerce, WMS, Finance, GIS/Dispatcher, Digital Twin, notifications, file upload/download, Contact Center, workflow mutation, or error/retry journeys.

## Required closure
- Bind current release evidence to the exact current deployment ID and approved main SHA.
- Complete production behavioural tenant/session tests and 68-route signed-tenant coverage.
- Run authenticated, non-destructive buyer-approved web journeys in the correct test tenant and attach logs/evidence.
- Complete Production PostgreSQL acceptance and recovery evidence. Do not substitute SQLite contracts, Preview evidence, old deployment evidence, or a healthy-only HTTP probe.
