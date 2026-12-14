# MASTER_FEATURE_INTEGRATION_BLUEPRINT

**Updated:** 2026-12-14 · Executive Assignment V4

## Authoritative baseline

- Reference branch: `main` only.
- Main SHA at this audit: `c8ac94786b8b4d94bb814f976a42c14ba0d0146b`.
- #1044 is merged at this main SHA.
- Vercel Production is READY and reports the same source SHA through deployment `dpl_Fv2g6gnp8vaYFeSjSi4zvVSPLySa`.
- Production deployment source is CLI. GitHub Auto Deploy is **NOT VERIFIED**.

Re-read the live `main` head before each subsequent phase and before every integration decision. This document is a dated audit snapshot, not a substitute for a fresh ref lookup.

## Mandatory integration sequence

1. **#1045 — provenance correction.** Correct all stale SHA/deployment statements, PR description, and PR matrix. Run required checks on the final PR head, obtain an independent documented review, and merge #1045 only after all conditions pass.
2. **#1032 — mobile CI recovery.** Rebase/update on latest `main` without dropping valuable changes. Resolve actual Swift 6.2 concurrency diagnostics in ExpoLocation without `@unchecked Sendable` or disabled checks. Make SBOM generation byte-reproducible without erasing meaningful provenance/content. Pass iOS unsigned archive, SBOM unit/release gate, `vercel-source-verify`, `vercel-contract-verify`, and all required gates on the final head. Do not merge early.
3. **#1039 — selective Supply Chain harvest.** Keep Draft; never merge the whole PR. Audit migration 091, every service hunk, tests, and the remaining changed files. Classify each delta and extract only proven unique/stronger/more-complete behavior into isolated changes based on latest `main`. No automatic copy of service or migration files.
4. **GitHub ↔ Vercel Auto Deploy.** Inspect the repository link and OAuth permissions. If authorization is available, prove a non-production Preview deployment from a controlled push/PR event and verify repo, branch and SHA metadata. Otherwise record AUTO_DEPLOY_BLOCKED with the exact owner/permission dependency. Do not change Production or environment variables.
5. **Commercial mobile and device acceptance.** Obtain owner-controlled signing evidence, commercially signed artifacts tied to the eventual source SHA, and physical-device installation/runtime evidence. Keep items 118, 119, 125–130 DEVICE_REQUIRED or OWNER_INPUT_REQUIRED until evidence exists.
6. **Final integration verification.** Re-read latest `main`; review every candidate PR; run backend, database, security, PostgreSQL 18, RLS, tenant-isolation, concurrency, migration/rollback and mobile gates. Re-run all required checks after the last merge and tie artifacts to the exact final main SHA.
7. **Single-SHA release certificate.** Only after every mandatory gate passes, bind GitHub main, build, SBOM SHA-256, source provenance, tests, database/security acceptance, Android/iOS signed artifacts, physical-device acceptance, Vercel Production SHA and release manifest to one verifiable source SHA.

## Non-negotiable controls

- `main` is the only comparison and integration reference.
- Never merge #1039 wholesale.
- No branch deletion or branch cleanup under this assignment.
- No Production, Vercel settings, or repository-secret changes without separate authorization.
- CLI deployment does not prove Git Auto Deploy.
- Android Preview and iOS unsigned archive are validation artifacts, not commercial releases.
- Do not close ledger items without evidence tied to the current `main` head.
- Do not declare PROJECT_CLOSED or FINAL_RELEASE_SHA while any mandatory gate remains open.
- Passing CI does not equal Production approval, mobile commercial/device acceptance, or Buyer Acceptance.

## Classification vocabulary

Use only evidence-accurate states: VERIFIED, PARTIAL, FAILED, BLOCKED, DEVICE_REQUIRED, OWNER_INPUT_REQUIRED. Feature deltas must additionally be classified as UNIQUE_FEATURE, STRONGER_THAN_MAIN, MORE_COMPLETE_THAN_MAIN, MAIN_STRONGER, ALREADY_IN_MAIN, NO_ADDITIONAL_VALUE, or UNVERIFIED.

Zero Illusion — no closure without evidence, no approval without real execution, and no final release without one proven SHA.