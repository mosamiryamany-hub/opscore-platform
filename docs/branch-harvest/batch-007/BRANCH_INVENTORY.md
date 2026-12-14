<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Batch 007 — Branch Inventory (121–140)

**Repository:** `mosamiryamany-hub/opscore-platform`
**Reference branch:** `main`
**main SHA at start of batch:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
**main SHA at end of batch:** see `BATCH_007_EXECUTIVE_REPORT.md` (re-read after push)
**Documentation ref used:** `harvest/batch-007-docs` (see *Ref naming* below)

## 1. SHA verification result

All twenty branches were compared against the assignment with `git ls-remote origin refs/heads/<branch>`.

* Branches verified: **20 / 20**
* SHA matches: **20 / 20**
* Missing on remote: **0**
* Mismatched: **0**

No branch was silently substituted. No SHA in the assignment was rewritten.

## 2. Ref naming (deviation, disclosed)

A flat branch named `harvest` **cannot be created** in this repository: `refs/heads/harvest/inventory-20261214` and `refs/heads/harvest/batch-006-docs` already exist, and Git forbids a ref that is both a file and a directory (`harvest` vs `harvest/...`). This is the same constraint recorded by Batch 006 in its own register.

Batch 007 documentation is therefore committed to **`harvest/batch-007-docs`**, created directly from `7124c7992e77a95e8ee3d20df51f1be61e7bd766`. This is a documentation-only namespace branch; `main` was never written to.

## 3. Per-branch facts

| # | Branch | Assigned SHA | Live SHA | Match | Unique commits | Ahead/behind vs main | Merge-base | Files | Insertions | Deletions | Classification |
|---|--------|--------------|----------|-------|----------------|----------------------|------------|-------|-----------|-----------|----------------|
| 121 | `feat/restore-owner-acl-proof` | `63cb047c9855` | `63cb047c9855` | YES | 2 | 144/2 | `cf72706b370d` | 13 | +381 | -29 | FULLY_ON_MAIN |
| 122 | `feat/self-hosted-signed-context-mainline-20261214` | `f485e75e065e` | `f485e75e065e` | YES | 10 | 1/10 | `e96ccbdc5a99` | 8 | +167 | -16 | BRANCH_UNIQUE_NOT_ON_MAIN / PARTIALLY_ON_MAIN |
| 123 | `feat/three-enterprise-control-systems-blueprint-20261212` | `bf0e0031ffcf` | `bf0e0031ffcf` | YES | 1 | 47/1 | `83a6f7ebb6d8` | 1 | +109 | -0 | FULLY_ON_MAIN |
| 124 | `feat/turnkey-buyer-delivery-20261127` | `a894e87e9dce` | `a894e87e9dce` | YES | 90 | 605/90 | `4df283b4182a` | 22 | +733 | -22 | PARTIALLY_ON_MAIN |
| 125 | `fix/a11y-browser-audit-violations-2026-11-30` | `50fa767cf058` | `50fa767cf058` | YES | 5 | 578/5 | `54023cd9ec46` | 6 | +108 | -14 | FULLY_ON_MAIN |
| 126 | `fix/acceptance-neon-branch-binding-20261204` | `ba3e1cff9996` | `ba3e1cff9996` | YES | 2 | 519/2 | `fd6e23cef2e0` | 2 | +14 | -2 | BRANCH_UNIQUE_NOT_ON_MAIN |
| 127 | `fix/b2-acceptance-versioning-and-licenses-redos-20261212` | `d9bc8a05edc4` | `d9bc8a05edc4` | YES | 2 | 64/2 | `a79ece461d48` | 3 | +75 | -2 | FULLY_ON_MAIN |
| 128 | `fix/bootstrap-runtime-role-separation-2026-11-11` | `0f8f4fcd02eb` | `0f8f4fcd02eb` | YES | 52 | 1254/52 | `48ed78a82502` | 24 | +630 | -953 | UNVERIFIED |
| 129 | `fix/candidate-evidence-storage-and-env-restore-2026-11-19` | `8db75f0951fd` | `8db75f0951fd` | YES | 3 | 816/3 | `3f7def88214a` | 3 | +171 | -11 | BRANCH_UNIQUE_NOT_ON_MAIN |
| 130 | `fix/ci-base-ref-for-closure-inventory-20261210` | `72b2e15924c8` | `72b2e15924c8` | YES | 2 | 189/2 | `846bbe146e13` | 2 | +4 | -0 | FULLY_ON_MAIN |
| 131 | `fix/ci-neon-demo-explicit-approval` | `51d6350ea0a2` | `51d6350ea0a2` | YES | 4 | 567/4 | `8045015f335a` | 3 | +90 | -3 | PARTIALLY_ON_MAIN |
| 132 | `fix/closure-forward-repair-sbom` | `53759e2f3052` | `53759e2f3052` | YES | 2 | 552/2 | `01f531a410f1` | 4 | +546 | -515 | FULLY_ON_MAIN |
| 133 | `fix/closure-ledger-consistency-20261210` | `ead8f05fe2cd` | `ead8f05fe2cd` | YES | 5 | 192/5 | `5781fd7f51d2` | 5 | +27 | -20 | MAIN_STRONGER |
| 134 | `fix/closure-ledger-main-pointer-20261210` | `8c825d729b40` | `8c825d729b40` | YES | 2 | 187/2 | `388baf46574c` | 2 | +14 | -5 | DUPLICATE(135) / MAIN_STRONGER |
| 135 | `fix/closure-ledger-pointer-main-272ec40-20261210` | `fe0b2f2e890b` | `fe0b2f2e890b` | YES | 2 | 179/2 | `272ec40dc95b` | 2 | +14 | -16 | DUPLICATE(134) / MAIN_STRONGER |
| 136 | `fix/closure-outbox-replay-20261211` | `d8a5e0403271` | `d8a5e0403271` | YES | 1 | 150/1 | `0510f43ac478` | 5 | +467 | -19 | FULLY_ON_MAIN |
| 137 | `fix/closure-prod-migration-20261211` | `de484f8c452b` | `de484f8c452b` | YES | 2 | 154/2 | `32bfaca73b22` | 3 | +57 | -22 | FULLY_ON_MAIN |
| 138 | `fix/closure-release-evidence-20261211` | `4717b32b285f` | `4717b32b285f` | YES | 1 | 156/1 | `ddd91aa4497a` | 2 | +57 | -17 | FULLY_ON_MAIN |
| 139 | `fix/closure-restore-drill-20261211` | `df55cfa5c317` | `df55cfa5c317` | YES | 1 | 153/1 | `e69385b95e60` | 2 | +23 | -14 | FULLY_ON_MAIN |
| 140 | `fix/closure-testing-evidence-20261211` | `f921c737082a` | `f921c737082a` | YES | 2 | 158/2 | `ef5eec5f529a` | 2 | +102 | -33 | FULLY_ON_MAIN |

Column notes:
* **Unique commits** = `git rev-list --count main..<sha>` (includes merge commits).
* **Ahead/behind** = `git rev-list --left-right --count main...<sha>` rendered `ahead/behind`.
* **Classification** is the *branch-level* verdict; per-feature verdicts are in `FEATURE_PARITY_MATRIX.md`.

## 4. Aggregate

| Metric | Value |
|---|---|
| Branches inspected | 20 |
| Distinct files touched across the batch | 85 |
| Files touched by ≥3 branches | 6 |
| Total unique commits analysed | 191 |
| Commit-equivalent patches already on main (`git cherry` `-`) | 9 |
| Patch-unique commits (`git cherry` `+`) | 179 |

Most-shared paths across the batch (name-level overlap, not semantic duplication):

| Path | Branches touching it |
|---|---|
| `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` | 8 |
| `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.md` | 8 |
| `.github/workflows/opscore-ci.yml` | 4 |
| `backend/test/bootstrap-security-policy.test.js` | 3 |
| `backend/src/server.js` | 3 |
| `backend/src/bootstrap-policy.js` | 3 |

## 5. Report index

`BRANCH_121_REPORT.md` … `BRANCH_140_REPORT.md` — one file per branch.
