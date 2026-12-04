# Section 1 — Repository baseline and PR governance revalidation

**Repository:** `mosamiryamany-hub/opscore-platform`  
**Main SHA:** `ad25889158151d43f9921782e2949705bde3bc42`  
**Audit date:** 2026-12-04  
**Scope:** items 1–12 of the canonical 242-item ledger. Read-only inspection of main; new work is proposed only through isolated pull requests.

## Section 1 result

| Status | Count |
|---|---:|
| CLOSED | 5 |
| PARTIAL | 5 |
| OPEN | 2 |
| **Total** | **12** |

The section is **not fully closed**. Items 9 and 12 remain open; items 1, 4, 6, 7, 8 and 10 remain partial. No package, workflow, branch or tag was deleted.

## Evidence by item

| ID | Status | Verified evidence and remaining limit |
|---:|---|---|
| 1 | PARTIAL | Current main is `ad25889158151d43f9921782e2949705bde3bc42`. GitHub returned 192 branches and 14 tags. The branch set has 188 unique head SHAs and four duplicate-head groups. All 14 tags point to ancestors of main; some tag names resolve to identical target commits. A complete per-branch purpose/PR/commit map and safe deletion review are not complete. |
| 2 | CLOSED | All four current open PRs were reviewed: #658 (PostgreSQL 18/Docker acceptance harness), #667 (deep mobile experience/invitation signup), #681 (this ledger refresh), and #682 (current-main buyer branding). PR #679 (lockfile version guard) has merged to main as ad25889158151d43f9921782e2949705bde3bc42. PR #678 was closed as a stale-base attempt and superseded by #682. Superseded stale PRs #656, #657, #666, #677 and #680 were closed without merging. #666's invitation flow is represented in #667; #656's unique lockfile guard was transplanted and merged as #679; #657's branding work was rebuilt on current main as #682. |
| 3 | CLOSED | PR #577 merged as `ddc9559b3271ed4ba3cbf0a4c3c40b9355d44d98`, confirmed as an ancestor of main. It supersedes the competing #575/#558 intent by publishing `OPSC_TENANT_CONTEXT_HMAC_KEY` as Vercel sensitive. This does not prove live key rotation. |
| 4 | PARTIAL | PR #497 is closed without merge. PR #657's path comparison against its older `f924218` baseline identified buyer branding as the missing requirement. A current-main replacement is open as #678. Its first CI run exposed a route-inventory/evidence-binding regression; the route was redesigned as an additive field on existing `GET /api/health`, and the corrected run is pending. Backup code presence is not equivalent to external backup/recovery qualification. |
| 5 | CLOSED | PR #556 merged as `51f049a31f739572fe7a6a44fefc79e4b7f2ec7c`, confirmed as an ancestor of main. Its patch includes the DLQ replay/health modules, signed-session authorization, transactional audit, stable idempotency and focused regression tests. |
| 6 | PARTIAL | #656's lockfile drift guard is rebuilt and merged as #679. #559's release-key intent is superseded by merged #650 and #621; #562 merged; #563 is a duplicate unmerged branch; #568 and #522 were re-applied on current main through #626; #528 was explicitly obsolete. The review of #567 is closed; its official locale-adoption proposal remains unmerged and is recorded as a separate product gap. Main's locale manifest has 105 selectable entries, machine-draft/fallback provenance and states 0/105 production-qualified, so official adoption is not established. |
| 7 | PARTIAL | `root-dependency-audit.json` records 14 root dependencies and zero reported vulnerabilities. The committed CycloneDX SBOM records 513 components, 15 distinct license expressions and two unclassified components. This is not a complete workspace-by-workspace usage graph or proof that every package/workflow is needed. |
| 8 | PARTIAL | Node is pinned at 22.23.4 in `.nvmrc`, backend engine range and Docker base image. Compose uses PostgreSQL 18; the self-hosted image pins `postgis/postgis:18-3.7` by digest and installs pgvector. A complete buyer host/OS/runtime qualification matrix is still missing. |
| 9 | OPEN | No package or workflow removals were performed. No candidate has a complete reference graph proving it unused. |
| 10 | PARTIAL | Main's CycloneDX inventory has 513 components. The license inventory binds to SBOM blob `e61ceeadcf37502f1dddea2d3604a1bb182ca401`, but remains `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE` with two unclassified components. Its source anchor is `8046588eefd9f0c0559abf0bb3bd5d0fad19a18a`, not the current main head. |
| 11 | CLOSED | This PR rebinds the JSON and Markdown 242-item ledger to current main, refreshes section 1 evidence, and recomputes totals from all 242 item statuses. |
| 12 | OPEN | `integration/contact-center-crm-migration-076-20261128` is 73 commits ahead and 108 behind main. `integration/gis-crm-migration-sequence-20261128` is 192 ahead and 108 behind. Neither has been cleanly rebased or requalified. |

## Branch inventory findings

The branch listing contains 192 branches with 188 distinct head SHAs. Four same-head groups were found:

- `feat/s8-durable-evidence-storage-20261204` and `feat/s11-persistent-runtime-metrics-20261204` share `442095846653837342379e87e3d6b0253e6018a5`. That commit is already an ancestor of main; this pair has zero unique commits relative to main and is a stale alias candidate.
- `fix/mobile-cross-spawn-7-1-0-20261201` and `fix/mobile-cross-spawn-7-1-0-verify-20261201` share `de546669842a84cdccd4ba27789895b64acc6c39`. The head still has six commits not in main; do not delete based on the duplicate SHA alone.
- `fix/neon-pitr-sequential-branch-capacity` and `fix/neon-recovery-one-slot-rebased-20261129` share `3076045a029d05fe4832408900a2cd7c162d84f3`. The head has two commits not in main; #562 is merged but this branch's residual delta still needs reconciliation.
- `integrate/commercial-closeout-2026-11-11` and `integrate/commercial-closeout-final-2026-11-11` share `a3535c10e0c22cb6edef723959f32c29392b1091`. The head is 63 ahead and 750 behind main with a broad divergent diff; retain pending content-level reconciliation.

## Tag inventory findings

There are 14 tags. Every resolved tag target is an ancestor of main (zero commits ahead), so these are historical release markers, not the current release head. Duplicate target groups:

- `v0.11.62.9-commercial-closure`, `v0.11.62.10-commercial-closure`, and `v0.11.62.11-commercial-closure` all resolve to `a4748f04623efe9cd37c0b9dda8b49284a54e92a`.
- `v0.11.62.19-commercial-source-license` and `v0.11.62.20-commercial-licensed` both resolve to `d62ec709a61446f8a8598bd2d4d23d8be9065630`.

The `commercial-licensed` tag label requires legal review: the current license inventory explicitly says `INVENTORY_ONLY_NOT_LEGAL_CLEARANCE` and the repository carries a no-license-grant notice. No tag was altered or deleted.

## Current open PR set

- #658 — isolated PostgreSQL 18 and self-hosted Docker acceptance harness; unique and not mergeable yet.
- #667 — deep mobile experience and invitation signup; unique and not merged.
- #678 — buyer branding rebuilt on current main; corrected implementation is awaiting required CI checks.
- #679 — lockfile version-drift test rebuilt on current main; OpsCore CI `verify` passed, Vercel/PostgreSQL checks are still running.

## Explicitly not done

- No direct commit to main.
- No merge of #658, #667, #678 or #679.
- No deletion of branches or tags.
- No claim of legal clearance, buyer-host qualification, external backup recovery, or complete dependency minimization.
