# V8 live evidence replacement — 2026-12-16

This replaces the earlier post-V6 snapshot. Earlier SHA/deployment/database observations are historical only and are NOT reused as current certification. No complete branch inventory was repeated.

## Source identity and actual changes

- Main read immediately before this update: `e186edb5d7d2062f4344d29827831f6b9b947ce6`.
- PR #1077 merged as `e186edb5d7d2062f4344d29827831f6b9b947ce6` after its three required contexts were SUCCESS, preserving history.
- Its dependency-free YAML permission parser passed 11 tests, zero failures/skips. Differential comparison against PyYAML matched workflow/job permission values and inheritance markers across 66 workflow files.
- That PR result is not transferred to a later main SHA. Main CI is re-read separately after every merge.

## Production: fresh read-only observation

- Observation recorded at `2026-12-16T05:23:46.651637+00:00`.
- Production deployment: `dpl_BMtE4NSyFdxShg2cNtWVXrEXkNG8`.
- Production source SHA: `6c366d7b9842ca693ee7b68c325b3132c3f86cc7`.
- Vercel API source: `cli`; project `link` is null and deployment `gitSource` is null.
- `/api/health`: HTTP 200, healthy, engine postgres.
- `/api/verify/release`: HTTP 200, **UNVERIFIED**, not PASS.
- The live release API reports an obsolete evidence deployment `dpl_28Fgc8eccF2uyTRgSuzVp5AyjKcL`; `configuredProbeMatchesCurrent` is false. Old evidence is not rebound or activated by this document.
- Protected API probes `/api/v1/operational-codes`, `/api/v1/me` and `/api/v1/notifications` return HTTP 401 without credentials. This only verifies anonymous rejection; it is NOT authenticated business acceptance or tenant isolation.
- Following #1077, Production and main are no longer identical. No new deployment is claimed here.

## Gates deliberately left open

| Gate | Classification | Missing proof |
|---|---|---|
| W-1 production tenant isolation/RLS | BLOCKED | Current-deployment authenticated dual-tenant probes and server/DB evidence |
| W-1 signed route coverage | BLOCKED | Valid signatures and behavioral coverage bound to exact deployment |
| W-1 PITR/recovery | BLOCKED | Real approved restore to a disposable target and full-data comparison; local Docker or branch names do not suffice |
| W-1 functional API acceptance | BLOCKED | Current-deployment authenticated critical business flows |
| W-2 Git Auto Deploy | OWNER_INPUT_REQUIRED | Owner GitHub App grant plus Connect Git; prove Git push creates deployment, never substitute CLI |
| Android/iOS commercial signing | OWNER_INPUT_REQUIRED | Owner commercial signing identities and actual signed artifacts |
| Physical devices 118/119/125–130 | DEVICE_REQUIRED | Named physical Android/iPhone, OS builds, device logs and measured results |
| Full feature parity | PARTIAL | Match residual features in existing register with executable Android/iOS implementations and tests; a selected matrix is not exhaustive |

No secrets, Production data, environment configuration, signing keys or OAuth grants were changed. No branch was deleted. No release certificate or FINAL_RELEASE_SHA is issued.

## Revalidation commands

```sh
gh api repos/mosamiryamany-hub/opscore-platform/commits/main --jq .sha
gh pr view 1077 --repo mosamiryamany-hub/opscore-platform --json state,mergedAt,mergeCommit
gh pr checks 1088 --repo mosamiryamany-hub/opscore-platform
curl --fail https://opscore-platform.vercel.app/api/health
curl --fail https://opscore-platform.vercel.app/api/verify/release
```

**Verdict: PARTIAL / RELEASE_NOT_READY.** Read a new main SHA after any merge; this measured snapshot is not a self-updating certificate.
