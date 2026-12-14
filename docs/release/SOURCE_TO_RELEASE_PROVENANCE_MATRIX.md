# Source-to-Release Provenance Matrix

**Updated:** 2026-12-14 · post-#1044 mainline and Vercel deployment verification

| Surface | Verified value |
|---|---|
| GitHub `main` SHA | `c8ac94786b8b4d94bb814f976a42c14ba0d0146b` |
| Vercel Production SHA | `c8ac94786b8b4d94bb814f976a42c14ba0d0146b` |
| Deployment ID | `dpl_Fv2g6gnp8vaYFeSjSi4zvVSPLySa` |
| Deployment URL | `opscore-platform-3pnyj814n-fiber-nexus.vercel.app` |
| Production alias | `https://opscore-platform.vercel.app` |
| Deployment source | CLI |
| Deployment state | READY |
| GitHub Auto Deploy | NOT VERIFIED |

## Production provenance

The Vercel deployment record for `dpl_Fv2g6gnp8vaYFeSjSi4zvVSPLySa` reports state `READY`, target `production`, source `cli`, and metadata commit SHA `c8ac94786b8b4d94bb814f976a42c14ba0d0146b`. Its Git metadata identifies repository `mosamiryamany-hub/opscore-platform` and commit message for #1044. The deployment aliases include `opscore-platform.vercel.app`.

**Production and main are aligned at the SHA above.** The deployment was created through the Vercel CLI. This is not evidence that a GitHub push or pull-request event automatically creates a deployment. GitHub ↔ Vercel Auto Deploy remains **NOT VERIFIED**.

## PR status at this audit

| PR | Status | Evidence / remaining scope |
|---|---|---|
| #1044 | MERGED | Squash result is the current main SHA above. |
| #1045 | OPEN — documentation correction | This PR updates provenance and integration guidance; merge remains subject to final independent review and final-head checks. |
| #1032 | OPEN | Mobile CI changes remain under repair/revalidation. Swift 6.2 archive, reproducible SBOM, source/contract verification and full required gates must pass on its final head. |
| #1039 | DRAFT — selective review only | No bulk merge. Migration 091, service hunks and test deltas require independent value and safety proof. |

## Feature recovery posture

| Feature family | Classification |
|---|---|
| SLA / Twin freshness / MCP / owner approval / provider readiness / portfolio / CA path / supply 090+092+UI | ALREADY_IN_MAIN (subject to current-main evidence for any new closure claim) |
| Signed-context self-hosted gate | MERGED via #1044 |
| Supply 091 + service/test deltas | PARTIAL — selective review on #1039 |
| Mobile commercial signing and physical-device acceptance, items 118, 119, 125–130 | DEVICE_REQUIRED / OWNER_INPUT_REQUIRED until real evidence is supplied |

## Release gates

| Gate | Status |
|---|---|
| main ↔ Production SHA alignment | VERIFIED at `c8ac94786b8b4d94bb814f976a42c14ba0d0146b` |
| Production deployment state | VERIFIED — READY, CLI source |
| GitHub → Vercel Auto Deploy | NOT VERIFIED |
| Mobile commercial signing | OWNER_INPUT_REQUIRED |
| Physical-device acceptance | DEVICE_REQUIRED |
| Buyer acceptance | OPEN / NOT PROVEN |
| FINAL_RELEASE_SHA freeze | NOT AUTHORIZED |

Passing documentation or CI checks does not complete Production approval, commercial mobile signing, physical-device acceptance, or Buyer Acceptance. No final release certification is implied.

Zero Illusion: every release claim must point to immutable evidence tied to the same source SHA.