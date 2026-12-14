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

## V4 live follow-up — 2026-12-14 22:00 UTC

### Read-only GitHub ↔ Vercel verification

The connected Vercel team context returned no linked Git projects. A project search filtered by repository `mosamiryamany-hub/opscore-platform` returned zero projects, while the named `opscore-platform` project exists in the team. Reading its latest Production deployment with Git metadata returned:

- Deployment `dpl_Fv2g6gnp8vaYFeSjSi4zvVSPLySa`: `READY`, target `production`, source `cli`.
- Git metadata SHA: `c8ac94786b8b4d94bb814f976a42c14ba0d0146b`.
- Git metadata identifies `mosamiryamany-hub/opscore-platform`.
- The read-only project context exposed no linked Git project.

This strengthens the Auto Deploy status to **NOT VERIFIED — no Git-linked project was visible in the connected Vercel team context**. It is not proof that no other Vercel team or external integration exists. No Vercel settings or Production resources were changed.

### PR and extracted-harvest status

| PR | Latest verified state | Decision |
|---|---|---|
| #1032 | SBOM release gate PASS on head `3328b87b7ed1cdd9862450961984f46a71eb3e25`; iOS unsigned archive revalidation still running at this snapshot. A prior iOS run on the preceding head failed with Swift 6.2 non-Sendable captures in ExpoLocation. | OPEN; do not merge until current iOS archive and all gates pass. |
| #1039 | All 43 changed paths SHA-compared with current main: 28 byte-identical, 15 differing. Current main is stronger in the PostgreSQL 091 ledger-trigger behavior, service tenant predicates, and route acceptance policy (main expects 396 routes; source branch expects 394). | DRAFT; no bulk merge. |
| #1047 | Isolated purchase-order atomicity change; OpsCore CI, PostgreSQL 18/PostGIS acceptance, Vercel source verification, CodeQL and DR acceptance all completed successfully on its recorded head. | DRAFT; independent review still absent. |
| #1048 | Isolated one-line signed evidence-chunk proof-key correction; CI is running. | DRAFT; await checks and independent review. |

The #1047 extraction preserves the mainline tenant predicates and adds a rollback test for a later purchase-order line insertion failure. The #1048 extraction does not include the source branch's trigger teardown changes or stale route manifest.

### Current release boundary

- Current main remains `c8ac94786b8b4d94bb814f976a42c14ba0d0146b`.
- No PR from this follow-up was merged.
- No branch was deleted.
- No Production deployment, Vercel setting, repository secret, or signing credential was changed.
- `FINAL_RELEASE_SHA`, `PROJECT_CLOSED`, commercial mobile acceptance, physical-device acceptance and Buyer Acceptance remain unclaimed.


## V4 correction — 2026-12-14 22:05 UTC

- #1048 is **CLOSED — REJECTED**, not pending. Its one-backslash JavaScript literal failed the exact signed-route matrix and PostgreSQL acceptance; no mainline change was made.
- #1047's recorded OpsCore CI, real PostgreSQL 18/PostGIS acceptance, Vercel source verification, Vercel contract verification, CodeQL, DR acceptance, and Docker backup/restore jobs all completed successfully. The self-hosted Compose job and Neon Preview/PITR sub-jobs were skipped, and no independent review is recorded. It remains Draft and unmerged.
- #1045's latest Vercel workflow is still pending; no merge decision is made from the earlier successful checks alone.
- #1032's SBOM gate passed on the refreshed head, but the iOS unsigned archive is still in progress at this snapshot. Swift 6.2 concurrency errors from the previous head remain unresolved; do not infer the current archive result.
- #1039's 43-file audit is documented in the integration blueprint. Its SQLite composite-FK improvement requires a forward migration for schema-version-32 databases; it is not safe to copy the historical 091 edit alone.


## V4 latest verification — 2026-12-14 22:08 UTC

### Mobile gates on #1032 head `3328b87b7ed1cdd9862450961984f46a71eb3e25`

| Gate | Result |
|---|---|
| SBOM release reproducibility | SUCCESS |
| Vercel source verification | SUCCESS |
| Vercel contract verification | SUCCESS |
| PostgreSQL acceptance | SUCCESS |
| iOS unsigned archive | FAILED — ten Swift 6.2 concurrency diagnostics |
| Android Preview | IN_PROGRESS |
| Android commercial candidate validation | SUCCESS |
| Android `commercial-release` job | SKIPPED |
| Section 7 / CodeQL / Team 3 / security-observability | SUCCESS |

The Android candidate validation is not a signed commercial artifact. The iOS archive failure and skipped Android commercial-release job keep Mobile acceptance open.

### Independent review availability

Current `.github/CODEOWNERS` assigns all repository paths exclusively to `@mosamiryamany-hub`. The GitHub review lists for #1045 and #1047 are empty. A self-review cannot satisfy the independent-review requirement; these PRs remain unmerged until an independent reviewer is genuinely available.

### Final boundary for this snapshot

- #1045: latest `vercel-deploy` run pending; independent review absent.
- #1047: required code and database gates passed; self-hosted Compose and Neon Preview/PITR sub-jobs skipped; independent review absent.
- #1048: closed rejected, no merge.
- #1039: audited; no whole-PR merge.
- main remains `c8ac94786b8b4d94bb814f976a42c14ba0d0146b`.
