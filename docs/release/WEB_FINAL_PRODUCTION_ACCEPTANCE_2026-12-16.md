# V8 Web Production Acceptance — 2026-12-16

## Exact identity and measured scope

| Field | Observed result |
|---|---|
| Main read after #1077 and #1088 | `3c6d52bb33c3e6531de6a29b8ebdf88fbdaaaf7e` |
| Main at the HTTP observation | `6c366d7b9842ca693ee7b68c325b3132c3f86cc7` |
| Live observations timestamp | `2026-12-16T05:23:46.651637+00:00` (not relabelled on document update) |
| Production source SHA | `6c366d7b9842ca693ee7b68c325b3132c3f86cc7` |
| Deployment | `dpl_BMtE4NSyFdxShg2cNtWVXrEXkNG8` |
| Vercel source / gitSource | `cli` / null |
| Health | HTTP 200, healthy, PostgreSQL, 0.11.62 |
| `/api/verify/release` | **UNVERIFIED**, not PASS |
| Alignment after the two reviewed merges | Production is behind main; no redeployment is claimed |

The JSON manifest records each HTTP observation's real timestamp and SHA-256. It is a record of measured scope, not a self-updating certificate or acceptance of unpublished code.

## W-1 live certification remains open

| Certificate | Classification | Exact remaining gap |
|---|---|---|
| Tenant isolation / RLS | BLOCKED | Current-deployment signed dual-tenant sessions and database behavioral proof |
| Signed route coverage / signature integrity | BLOCKED | Full runtime proof and signatures for every required current-deployment route; route counts alone are not acceptance |
| Native PITR / full-data restore | BLOCKED | Actual approved restore to a disposable target, full data hashes and measured recovery; no Production restore or migrations performed |
| Critical API acceptance | PARTIAL | Unauthenticated protected-route requests reject with 401; authenticated business workflows remain untested on current deployment |
| Release attestation / signature | BLOCKED | Exact source archive, valid attestation and same-run verified signing receipt |
| Evidence binding | BLOCKED | Live API still points at `dpl_28Fgc8eccF2uyTRgSuzVp5AyjKcL`, not `dpl_BMtE4NSyFdxShg2cNtWVXrEXkNG8` |

Do not convert NOT_VERIFIED to PASS with flags, document changes, copied CI evidence or a deployment-ID rebind. No production certification, signing key, environment variable, production data or secret was changed.

## W-2 real connection attempt, not inferred Git metadata

Under the explicit V8 authority, Connect Git was attempted for **this project and this repository only**. Vercel returned HTTP 400, code `repo_no_access`, with `You need admin or write access to the repository "opscore-platform" to link it.` Project `link` and deployment `gitSource` remain null. GitHub App installation enumeration returned HTTP 403: the token is not a GitHub-App-authorized user token. A repository-admin PAT does not establish the linked Vercel identity's GitHub App authorization.

**BLOCKED / OWNER_INPUT_REQUIRED**:

1. Sign into Fiber Nexus and the repository owner's GitHub identity.
2. GitHub Settings → Applications → Vercel → grant **only** `mosamiryamany-hub/opscore-platform`; complete any OAuth/GitHub App account association.
3. Vercel project Settings → Git → Connect repository; set production branch `main`.
4. Verify the next approved push to main creates a Git-sourced deployment; retain Deployment ID, source SHA, webhook/event evidence and a fresh live release response. CLI is not a substitute.

## Reviewed changes and source evidence

- #1077 merged as `e186edb5d7d2062f4344d29827831f6b9b947ce6`: YAML permission parser; 11 local tests passed, no failures/skips; permission/inheritance differential matched 66 workflows. Required CI contexts passed before merge, then 11 tests were rerun on the merged main.
- #1088 merged as `3c6d52bb33c3e6531de6a29b8ebdf88fbdaaaf7e`: replaced stale post-V6 current-state claims. Its verify, Vercel contract and isolated PostgreSQL contexts passed before merge. Do not treat this as W-1 certification.
- #1083, #1085 and #1086 remain candidate feature PRs until fresh-head required CI succeeds and each can be reviewed/merged in turn. Mobile builds are not device or commercial acceptance.
- The prior 11-group feature reconciliation register and 18-capability cross-platform matrix are retained as coverage sources, not a newly repeated branch inventory. The selected matrix from #1089 is **not** complete web/mobile parity. Missing native enterprise flows, external providers, push delivery and physical-device acceptance stay open.

## Release judgment

**PARTIAL — WEB DEPLOYED, NOT FULLY CERTIFIED — RELEASE_NOT_READY.**

No unified release identity or FINAL_RELEASE_SHA is issued. Re-read main after every merge, rerun affected tests on that SHA, then deploy only through the separately approved operational path and rerun current-deployment certificates. Physical Android/iPhone, owner signing and live Google/Apple/Microsoft/GitHub accounts remain required.
