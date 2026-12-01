# WS-00 PR Family and Check Review — 2026-12-01

**Snapshot:** 2026-12-01 08:53 UTC  
**Repository:** `mosamiryamany-hub/opscore-platform`  
**Current main:** `c9b3a5cc21990997cfa89a1e8625bb0a1170d076`  
**Scope:** Section 1 / WS-00 only. This is a read-only code, ancestry, workflow and review assessment. No merge or production action is authorized.

## Executive result

- GitHub reports **37 open PRs**. Their current heads were inventoried and compared with current `main`; the separate ancestry CSV is the per-PR register.
- The 37 PRs have **no APPROVED or CHANGES_REQUESTED reviews**. Only three have COMMENTED reviews: #581 (repository maintainer), #510 (GitHub Advanced Security), and #491 (two GitHub Advanced Security comments). The other 34 PRs have no submitted review. #601 and #604 have no review.
- The live branch register contains **575 branch refs**. The CSV was refreshed from six branch API pages and remapped to the 37 currently open PRs. It is a point-in-time inventory, not a per-branch freshness audit.
- The current candidate #601 remains Draft and unmerged. The current candidate #604 remains Draft and unmerged. Neither is eligible for a merge decision.

## High-risk family decisions

| Family | Live relationship / finding | Decision |
|---|---|---|
| Buyer delivery #497 / schema owner #528 | #497 is 90 commits ahead and 34 behind current main; its merge base is historical. #528 is closed unmerged. The branding module/config are unique extractable changes, but the backup implementation and tests on #497 are older than current main. | Do not merge #497 wholesale. Extract branding into a narrow current-main PR if still required. #528 is not a completed migration fix. |
| Backup/recovery #581 → #586 → #593; parallel #585 | #586 is stacked on #581; #593 is stacked on #586. #585 is a separate upload-only S3 adapter branch that overlaps the same transport surface. #593's paired bundle acceptance is real for PostgreSQL 18 and local S3 protocol, but not a customer provider. | Keep the #581→#586→#593 lineage as the main candidate stack; do not stack #585 wholesale on top. Consolidate adapter changes first. |
| Neon PITR #562 / #563 | Both CI and Vercel checks succeeded on their historical heads, but both are diverged from current main and neither has a production probe. #562 checks clone identity/catalog and per-table RLS/FORCE-RLS details more completely; #563 measures recovery-only duration and explicitly records peak temporary-branch count/lifecycle. | Combine #562's stronger per-clone RLS comparison with #563's recovery-only timing and one-branch lifecycle proof. Do not merge either full branch or claim PITR certification. |
| Contact Center i18n #566 / #567 | Both have successful historical CI. #566 uses specific `zgh` and `zh-Hans` codes, labels translations machine-assisted drafts, and runs structural + forensic + deep audit in CI. #567 uses broad `ber` and unqualified `zh`, describes translations as officially adopted and human review as optional, and removes the i18n deep/forensic workflow gate. | #566 is the safer canonical candidate. Do not merge #567's locale catalogue or its reduced CI gates as-is. |
| Accessibility #522 / #568 | Both have successful browser/CI checks. #522 supplies the broad Playwright + axe scan across 15 pages and mobile/tablet/desktop. #568 adds targeted keyboard skip-link, accessible-name, contrast and navigation semantics assertions. #522 is based closer to current main. | Combine #522's browser/axe workflow with #568's unique assertions after confirming the exact test file is executed on the resulting head. |
| GIS chain #496 → #498 → #499 → #503 → #505 → #508 → #509 | A long stacked chain from historical base `3cc84f9...`; the family is 41 commits behind current main. #510 points to the same exact head as #509 (`d7b855...`) and is validation-only, not a second implementation. #513 is stacked on #509 for migration integration. | Treat as one integration lineage. No wholesale merge. Rebase/extract narrow deltas, then rerun all acceptance on the final exact head. |
| Old documentation branches #569/#570/#571 and #582/#583 | #569–#571 share old base `54023cd...` and are each 7 commits behind main; #582/#583 are based on `dae046...` and are diverged. Their successful historical checks do not refresh their ancestry. | Superseded historical evidence unless a specific unique document is extracted onto a clean current-main branch. |

## Workflow evidence and exact blockers

### #601 — security/mobile/release candidate

- Latest observed head: `4c7469d503fc47c85c2c2ea8ed7cfc78b00a8acc`; 20 commits ahead / 0 behind current main; 10 changed files; Draft; no review.
- Exact-head checks: Vercel `46610852955` PENDING; release-inventory preview `46610853066` QUEUED; OpsCore CI `46610852966` QUEUED; Android Preview `46610852949` QUEUED.
- Direct package/lock comparison: main resolves `cross-spawn@7.0.6`; #601 pins `cross-spawn@7.1.0` with an exact override and registry integrity. The advisory remains present on main.
- Latest workflow change adds an unsigned preview statement bound to the generated ZIP's SHA-256 and byte count. This is a useful integrity binding, not a detached signature, commercial attestation, or production release.
- No exact-head PASS, release artifact, Android artifact or independent review is available yet.

### #585 and #593 — off-host backup evidence boundary

- #585 protocol acceptance run `46508350745`, job `142164591626`, succeeded. Its log explicitly reports `qualification=LOCAL_S3_PROTOCOL_ONLY`, server `rclone serve s3 loopback`, remote readback PASS, and bucket versioning NOT_TESTED.
- #593 paired off-host acceptance run `46599110742`, job `142475547107`, succeeded. The job creates a loopback S3 server at `127.0.0.1`, uses a disposable PostgreSQL 18 service, and validates paired database/attachment bundle recovery. Its output explicitly reports `qualification=LOCAL_S3_PROTOCOL_ONLY`, `objectLock=NOT_TESTED`, and `bucketVersioning=NOT_TESTED`.
- These are valid local protocol and paired-recovery tests. They do **not** prove a real external S3 provider, Versioning, Object Lock, retention enforcement, or customer off-site recovery.

### Dependency and release-check failures

| PR | Relevant exact run | Observed blocker |
|---|---|---|
| #587 | OpsCore CI `46560642647`, verify job `142346925230` | `release-artifact-attestation.test.js` still asserts the previous cosign-installer commit SHA (`756fe2d...`) after the dependency/action pin changed. This is a stale test expectation, not a green dependency update. |
| #589 | Vercel source verify run `46560656924`, job `142346974659` | SBOM does not include the lockfile's `expo-network@58.0.6`; deterministic SBOM serial check fails. |
| #591 | Vercel source verify run `46560697838`, job `142347116023` | SBOM does not include `expo@58.1.0`; deterministic SBOM serial check fails. |
| #592 | Vercel source verify run `46560720245`, job `142347192814` | SBOM does not include `expo-location@58.0.23`; deterministic SBOM serial check fails. |
| #491 | OpsCore CI run `46439904895`, verify job `141921803059` | `postgres-commercial-acceptance-http.test.js` timed out. Isolated PostgreSQL/RLS acceptance succeeded, but self-hosted Compose was SKIPPED and Neon Preview plus Production PITR probes were SKIPPED. |

#589/#591/#592 must regenerate the SBOM and license inventory from their exact updated lockfiles and pass exact-head verification before they can be considered. #587 must reconcile the test's expected action SHA with the reviewed pin and rerun.

## Other family check evidence

- #497's historical head had successful OpsCore CI, combined GIS/Contact Center PostgreSQL acceptance, Android Preview and Vercel checks (`46158901539`, `46158901443`, `46158901526`, `46158901563`). Those successes do not cure its 90/34 divergence or make its older backup implementation current.
- #562 OpsCore CI/Vercel passed (`46250121279`, `46250121301`); #563 passed (`46291364126`, `46291364105`). No production PITR evidence was produced by those CI runs.
- #566 passed OpsCore CI, UI Browser & Accessibility and Vercel (`46296838650`, `46296838645`, `46296838674`). #567 passed OpsCore CI, UI Browser & Accessibility and Vercel (`46362519734`, `46362519647`, `46362520150`); its successful CI does not include the removed deep i18n gate.
- #522 passed UI Browser, UI Accessibility, Digital Twin Browser, OpsCore CI and Vercel (`46429307321`, `46429307251`, `46429307828`, `46429308930`, `46429307447`). #568 passed UI Browser, Digital Twin Browser, OpsCore CI and Vercel (`46367089085`, `46367089097`, `46367089300`, `46367089093`).
- #593 passed installer safety, Docker acceptance, CodeQL, OpsCore CI, Android Preview and paired-offhost local acceptance (`46599110731`, `46599110794`, `46599110730`, `46599110733`, `46599110750`, `46599110742`). These are candidate-branch checks, not a merge or customer-provider qualification.

## Review and merge safety

- 37 open PRs were checked for submitted reviews. There are no approvals and no changes-requested reviews. The only COMMENTED states are #581, #510 and #491; all other open PRs have no submitted reviews.
- #528 is closed unmerged. It has no current workflow runs and must not be counted as a completed fix.
- Current #604 head: `1bc7f45636766bf41e8e910450b618b5fe624604`; 134 commits ahead / 0 behind main; 10 changed documentation files; Draft; no reviews. Its tree diff is documentation-only, but merging the branch as-is would import its 134-commit ancestry. Keep it Draft; if the evidence is accepted later, transfer the final documents onto a clean branch created directly from current main.
- Current #601 and #604 remain open and unmerged. No change was made to main, Production, Neon, Vercel configuration, AWS, or any external customer environment.

## WS-00 status

Section 1 remains **IN PROGRESS**. The branch/PR audit has produced a current inventory and concrete family decisions, but final exact-head checks for #601, independent review, refreshed release inventories and clean evidence-branch ancestry remain outstanding. Do not begin Section 2 until Section 1 is independently accepted.


## PR #601 release-preview failure triage — 2026-12-01 09:04Z

Previous head `4c7469d503fc47c85c2c2ea8ed7cfc78b00a8acc`, run `46610853066`, completed FAIL only at archive checksum-line verification. The exact error was `PREVIEW_CHECKSUM_LINE_INVALID_OR_DUPLICATE`. The workflow source used a double-escaped newline regex; the package generator writes SHA-256 records separated by real newline characters. The validator therefore treated the multi-line file as one line.

Correction is on PR #601 only: workflow commit `e88290c1d9757b89c45176b3e3321514dbdc3c0b` changes the split to a physical CRLF/LF expression; commit `7fd75a8edbdaa12d315b055252b7409a33f8e109` adds `backend/test/release-inventory-preview-workflow.test.js`, and the release test runner auto-discovers all `*.test.js` files. This is a code-reviewed root-cause correction, not yet a passed test: current exact-head runs are Vercel `46613075173` PENDING, release preview `46613075035` QUEUED, OpsCore CI `46613075122` QUEUED, Android Preview `46613075044` QUEUED. No artifact is available yet.


## Independent preview artifact inspection and mobile provenance correction — 2026-12-01 09:14Z

Artifact from run `46613075035`, artifact ID `15469427869`, belongs to predecessor head `7fd75a8edbdaa12d315b055252b7409a33f8e109`, not the current candidate. GitHub reported outer artifact size 3,270,814 bytes and digest `sha256:a58dbd86df5c8f194254d03365563332a23d1468b453cdb1d2cf22ad07a7a63b`; independently computed outer ZIP SHA-256 matched. Its nested `OpsCore-release-preview.zip` is 3,147,851 bytes with SHA-256 `176e4a6ba465c7764c6a0ced3bab075bcd930904828f8ff97a6c15c0eade40a8`. I independently verified all 1,017 integrated-manifest files, all 1,017 checksum entries, every file digest and byte count, exact archive file set, and the external archive statement's SHA-256/byte count.

Artifact contents: CycloneDX 1.6 PASS, 491 components / 245 dependency edges, generated from backend and mobile lockfiles; third-party license inventory source commit `7fd75a8...`, source SBOM blob `56efa412cdd5626a808b13132bd4c37a9713e267`, 491 components, 15 distinct license expressions, 2 unclassified, status `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE`; backend and root runtime audits 0 findings; mobile full and production audits 0 findings across 497 dependencies; `cross-spawn@7.1.0` present in SBOM and inventory as MIT. Integrated package version `0.11.62`, mobile version `0.1.16`.

The archive statements correctly say `commercialClosure=NOT_ATTESTED`, `licenseGrant=NONE_PENDING_RIGHTS_HOLDER_DECISION`, `distributionAuthorized=false`, `productionCertification=false`, and `productionAcceptance=NOT_VERIFIED_AT_BUILD`; pipelineId and pipelineUrl are null. The artifact is a valid integrity-checked **non-distributable preview**, not a signed release, legal clearance or production certification.

**Provenance defect found:** `mobile/mobile-audit-gate-result.json` inside this artifact records commit `f7eada65763c8f8501cbdea88e5c5bb84ffe1e67`. GitHub confirms this is the synthetic PR merge commit with parents current main `c9b3a5...` and PR head `7fd75a8...`. The workflow checked out the exact PR head, so audit contents came from that tree, but `mobile/scripts/audit-gate.js` incorrectly wrote `GITHUB_SHA` into the evidence field.

Fix on PR #601 only: `mobile/scripts/audit-gate.js` now resolves `CI_COMMIT_SHA` or checked-out `git rev-parse HEAD`, rejects a mismatch, and no longer trusts `GITHUB_SHA`; the preview workflow passes `github.event.pull_request.head.sha` to the mobile audit step; `backend/test/mobile-audit-provenance.test.js` guards this. Latest head is `6d84dadbc82b649e3e49b3738dfcbc7cdcd882fa` (27 ahead / 0 behind, 13 files). Exact-head runs: release preview `46614624039` QUEUED; OpsCore CI `46614623101` QUEUED; Android `46614623107` QUEUED; Vercel `46614623263` PENDING. The predecessor artifact cannot be used as the latest-head release evidence; a new artifact must prove the corrected audit commit field equals `6d84dadbc82b649e3e49b3738dfcbc7cdcd882fa`.
