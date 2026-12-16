# Web E2E Acceptance

Status: **PARTIAL** — deployment health proven; authenticated journeys not executed.

## Measured against the live deployment

| Probe | Result |
|---|---|
| `GET https://opscore-platform.vercel.app/api/health` | **HTTP 200** · `status=healthy` · `version=0.11.62` · `engine=postgres` · `time=2026-12-16T17:13:31.794Z` |
| `GET /api/verify/release` | **HTTP 200** · `sourceCommit=8908803b0b28f87de250b3ef90f995b17b53d4c2` · `status=UNVERIFIED` |
| Production deployment | `dpl_AnvqxRtpE9RgvWQrKsvna2A5bG7P` · READY · `githubCommitSha=8908803b0b` |

## Not executed, and why

No browser-automation tool is available in this environment, and no authorised test account credentials were supplied. Therefore the following journeys are **NOT ACCEPTED**: login/logout, Google/Apple/Microsoft/GitHub OAuth, org/user/permission management, CRUD, inventory/procurement/sales/shipping, finance/invoices/reports, GIS maps, notifications/workflows, file upload/download, console and network error capture, responsive breakpoints.

`sourceCommit` on Production (`8908803b`) is three merges behind main (`26f19b68`; missing #1098, #1099, #1100), so even a successful E2E on the live site would not certify main.

## Owner input required

An authorised test account (email + password, or a provider test identity) and approval to run destructive CRUD inside a non-Production tenant.
