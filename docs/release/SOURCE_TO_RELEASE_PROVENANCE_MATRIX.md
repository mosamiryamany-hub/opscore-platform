# Source-to-Release Provenance Matrix

**Updated:** 2026-12-14 (post #1044 merge + production alignment audit)

| Surface | Value |
|---|---|
| **GitHub main** | `c8ac94786b8b4d94bb814f976a42c14ba0d0146b` |
| **Vercel Production (last CLI align)** | `7124c7992e77a95e8ee3d20df51f1be61e7bd766` |
| **Deployment ID** | `dpl_27hvAxDp68zcLusqDTa19MJPwVYW` |
| **Production aliases** | opscore-platform.vercel.app, opscore-platform-fiber-nexus.vercel.app, opscore-platform-75114c17c436347d94.vercel.app |
| **Deploy source** | CLI (not native GitHub auto-deploy) |
| **Git repository link on Vercel** | Not confirmed — auto-deploy remains an open requirement |

## Production vs main

At the CLI production publish, Production SHA matched main at `7124c799`.
After merge of **#1044**, main advanced to `c8ac94786b8b4d94bb814f976a42c14ba0d0146b`. Production must be republished from the new main tip before claiming continued single-SHA alignment.

## PR status

| PR | Status | Notes |
|---|---|---|
| **#1044** | MERGED as `c8ac947` | Self-hosted signed-context readiness; CI green |
| **#1045** | This documentation PR | Reflects live production + post-merge main |
| **#1032** | Open · 3 failing checks | ExpoLocation Swift 6.2 concurrency; SBOM_BYTES_NOT_REPRODUCIBLE |
| **#1039** | Draft · dirty | Selective harvest only; migrations 090/092 already on main |

## Feature recovery posture (runtime)

| Family | vs main |
|---|---|
| SLA / Twin freshness / MCP / owner-approval / provider readiness / portfolio / CA path / supply 090+092+UI | ALREADY_IN_MAIN |
| Signed-context self-hosted gate | MERGED via #1044 |
| Supply 091 + service deltas | PARTIAL — selective review on #1039 |
| Mobile commercial signing / DEVICE_REQUIRED 118–130 | OWNER_INPUT_REQUIRED |

## Certification status

| Gate | Status |
|---|---|
| main ↔ Production single SHA | Met at 7124c799; re-publish required after #1044 |
| GitHub→Vercel auto deploy | OPEN |
| Mobile commercial / device certs | OPEN |
| FINAL_RELEASE_SHA freeze | NOT YET |

Zero Illusion: merge of #1044 and CLI prod publish do not equal full enterprise certification.
