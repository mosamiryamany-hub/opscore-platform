# Section 1 — Current-main revalidation (2026-12-05)

**Audited main:** `0257d6851534dfa694b8987ac4bf4d1aca4a54ff`  
**Generated (UTC):** 2026-12-05T19:40:28.904Z
**Scope:** Section 1 items 1–12. This report supersedes the 2026-12-04 and earlier Section 1 snapshots. It does not claim every branch has been compared to the latest tip.

## Current disposition

| Item | Status | Current finding |
|---:|---|---|
| 1 | PARTIAL | 222 branch refs / 218 unique heads / four duplicate-head groups enumerated. The prior 219 refs were compared against parent main bc57deb; closure branches #706/#707/#708 were separately compared against current main. A full 222-ref comparison against current main remains outstanding; the independent tag inventory is complete (14 refs, 11 unique resolved targets, all ancestors of main). |
| 2 | CLOSED | Open PR overlap reviewed. Current open PRs are #708 (current-main ledger refresh), #694 (Sections 2/3 reconciliation), and #688 (Section 2 security); unmerged feature branches are not credited as main implementation. |
| 3 | CLOSED | PR #577 is in main; duplicate HMAC publication paths #575/#558 are superseded. Live key rotation/custody is not claimed. |
| 4 | CLOSED | PR #497 is closed unmerged. Current backup/restore implementation is carried by merged #693/#696; off-host provider qualification remains separate. |
| 5 | CLOSED | PR #556 is in main with DLQ replay, signed-session administration, transactional audit and idempotency coverage. |
| 6 | CLOSED | The requested PR family was reviewed; closed-unmerged/obsolete proposals are not counted as main implementation. |
| 7 | PARTIAL | Current-main mobile dependency audit reports 26 HIGH vulnerabilities across 497 dependencies (0 CRITICAL); major-version remediation and device compatibility remain open. |
| 8 | CLOSED | Current Node, PostgreSQL, PostGIS, Docker Engine and Compose pins were rechecked. |
| 9 | PARTIAL | 11 workflow files changed or were added since the prior main snapshot; complete current caller/trigger and dependency-use inventory remains outstanding. |
| 10 | CLOSED | SBOM reproducibility sub-gate passed; this is not legal clearance. Main's current Vercel deployment also passed after PR #707. |
| 11 | PARTIAL | Candidate ledger is 242 unique rows with 101 CLOSED / 61 PARTIAL / 77 OPEN / 3 BLOCKED; PR #708 checks succeeded but it remains unmerged, so main still contains stale JSON/Markdown/board. |
| 12 | PARTIAL | Integration branches remain divergent on current main: contact-center 73 ahead / 177 behind (29 changed paths); GIS/CRM 192 ahead / 177 behind (48 changed paths). Selective file-level reconciliation is still required. |

**Section 1 total: 7 CLOSED / 5 PARTIAL / 0 OPEN / 0 BLOCKED.**

## Additional current-main branch comparisons

The following high-relevance branch heads were compared directly to main 0257d685 (these are branch diffs, not proof that every changed item is absent from main):

| Branch | Ahead | Behind | Changed paths |
|---|---:|---:|---:|
| feat/section4-backup-dr-closure | 264 | 43 | 47 |
| fix/section4-remaining-closure | 1 | 42 | 5 |
| feat/section5-self-hosted-closure | 1 | 41 | 8 |
| feat/section7-8-closure | 1 | 3 | 7 |
| feat/section8-operational-closure | 5 | 2 | 11 |
| security/section-2-closure | 118 | 62 | 33 |
| closure/sections-2-3-reconcile | 75 | 3 | 58 |
| docs/gis-mobile-engineering-closure | 1 | 63 | 1 |

The Section 2 candidates overlap in PostgreSQL runtime, server, SQL, workflows and security-test paths. The Section 4 branch has extensive backup/off-host changes and is highly divergent. Neither family is suitable for blind merge.

## Current main and RLS repair

- Main is protected and currently points to `0257d6851534dfa694b8987ac4bf4d1aca4a54ff`.
- PR #707 merged as this exact commit. It adds migration `081a_attachment_legal_holds_signed_rls.sql`, enables and forces RLS on `public.attachment_legal_holds`, uses the signed-context-backed tenant accessor, adds permissive and restrictive tenant policies, and adds the table to both hierarchy RLS passes.
- PostgreSQL 18 acceptance runs `47554728333` and `47554728340` passed the live test `RLS live: attachment legal holds enforce the signed tenant boundary on the real table` under `opscore_runtime` with NOBYPASSRLS. Test output reports zero skipped tests.
- Main push checks on the merge commit: OpsCore CI `47555622484`, Vercel `47555622540`, CodeQL `47555622455`, Demo migrations `47555622517` — all successful.
- This does not establish buyer-host acceptance, production deployment, external provider qualification, or legal clearance.

## Git tag inventory

The repository exposes 14 tag refs. All five annotated tag objects were resolved to their commit targets, yielding 11 unique target commits. All 11 targets compare as ancestors of current main 0257d685 (ahead 0, behind only). No tag points to branch-only or unmerged work. Duplicate target groups: tags `.9`, `.10`, `.11` share target `a4748f04`; tags `.19` and `.20` share target `d62ec709`.

## Branch inventory

- Current GitHub branch enumeration: 221 refs, 217 unique head SHAs, four duplicate-head groups.
- Duplicate groups: `feat/s8-durable-evidence-storage-20261204` / `feat/s11-persistent-runtime-metrics-20261204`; the two mobile cross-spawn branches; the two Neon recovery branches; and the two commercial-closeout branches.
- The prior audit compared 219 refs against parent main `bc57deb62a743989ab8f1ed50d9af3019338ef53`. This report does not misstate that as a full comparison against the new main tip.
- The closure branches were individually compared to current main: #706 ledger branch = 11 ahead / 1 behind (closed as superseded); #707 RLS branch = 12 ahead / 1 behind (merged); #708 current ledger branch = 0 behind current main (open).
- Branch-only implementation remains excluded from main closure credit.

## Current open PRs and dispositions

- #708: open, non-Draft current-main ledger refresh based directly on 0257d685; 0 commits behind.
- #694: open Section 2/3 reconciliation; no merge or implementation credit.
- #688: open Draft Section 2 security candidate; no merge or implementation credit.
- #707: merged; item 138's signed legal-hold RLS gap is closed at the tested PostgreSQL 18 boundary.
- #706: closed unmerged as superseded by #708; its branch remains for historical traceability.
- #694: 75 ahead / 3 behind current main, 55 changed files; latest recorded CI/Vercel/PG18 runs were cancelled. Do not merge without fresh current-main rebase and exact-head acceptance.
- #688: 118 ahead / 62 behind current main, 31 changed files; no exact-current-head workflow runs. Do not count its branch-only work as main closure.
- Historical PRs #704/#695 and superseded #698 are closed; historical branches are retained and not credited as merged.

## Remaining Section 1 work

1. Complete a fresh exact 222-ref compare against current main. Tag inventory is complete (14 refs / 11 unique targets, all ancestors of main).
2. Re-run full mobile dependency audit/remediation and compatibility acceptance for item 7.
3. Rebuild the full workflow caller/trigger and dependency import-use inventory for item 9.
4. Reconcile both integration branches file-by-file against current main; do not merge either whole branch blindly.
5. Merge the refreshed 242-item ledger only after the exact-head validation confirms JSON, Markdown, all 14 section tables, and 242 item rows agree.

## Governance

This report records the current engineering evidence only. No production or buyer database was modified. No branch-only work is counted as main implementation. No production, buyer-host, external provider, physical device, or legal-clearance certification is implied.
