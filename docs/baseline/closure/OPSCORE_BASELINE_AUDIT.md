# OpsCore Baseline Audit — 2026-12-07

**Phase:** Read-only inventory (Master Final Closure Plan §2 / §17)  
**Generated:** `2026-12-07T14:22:02.655022+00:00`  
**Main SHA:** `f8a2222e7d83f851a2fad7f3c39100c5efe41e97`  
**Ledger pointer field:** `59cb1a1d744078aaabec52e0f4191089b094c990`  

## Rules applied

- No merge · No branch delete · No Production deploy · No CLOSED promotion

## Confirmed

| Item | Evidence |
|------|----------|
| main SHA | `f8a2222e7d83f851a2fad7f3c39100c5efe41e97` (includes #765) |
| Dependabot open | **0** |
| Ledger item count | **242** unique IDs |
| Ledger counts | CLOSED **77** · PARTIAL **26** · OPEN **64** · BLOCKED **75** |
| Branch count (API) | **201** |
| #765 | Merged (shell-injection inventory tests) |

## Implemented / Unresolved

### PR #766 (`fix/codeql-high-18-14` @ `bf700680`)

- **Intent:** Replace bare SHA-256 token fingerprints with domain-separated HMAC; dual-read legacy; evidence digest HMAC.
- **Files:** `backend/src/security.js`, `backend/scripts/collect-production-recovery-point.js`, `backend/test/security.test.js`
- **Local security.test.js:** pass on branch head
- **CI:** OpsCore CI **failure** (verify); vercel-contract-verify **failure**; vercel-source-verify **failure**
- **CodeQL check-run:** **failure** — reports **2 new high** alerts on the PR (not closed in Security)
- **Classification:** IMPLEMENTED / UNRESOLVED — **do not merge**

### PR #758 (`recovery/section2-tests-and-branch-matrix-20261206` @ `3d251ab6`)

- **Ahead of main:** 38 commits · 20 files
- **CI:** isolated Neon Preview / apply-preview-only **failure**; verify **failure**; vercel gates **failure**
- **Classification:** IMPLEMENTED / UNRESOLVED — **do not merge**

## Unverified

- Full job log body for `Backend release regression suite` (API 403 on job logs for this token)
- Code scanning alert state via REST (403: scanning not enabled for token / repo view)
- Neon Preview bind success for #758
- Production RLS / PITR / off-host backup on current main

## Owner decisions still required (class B samples)

- 163 multi-tenant domains/certs · 167 seed realism · 192 SBOM vs legal clearance · 203 support policy · 229 no-skip policy · 233 buyer install perspective

## External / device (class C)

- Real device mobile · independent security review · store delivery · commercial license review — remain BLOCKED without external evidence

## Explicit non-claims

- OpsCore is **not** fully closed.
- Success of disposable PostgreSQL ≠ Neon Preview ≠ Production.
- CodeQL green on a workflow run ≠ GitHub Security alert closed.
- 101 runtime locales ≠ production-qualified languages.

## Next allowed actions (after this audit is accepted)

1. Fix #766 verify + CodeQL new highs; re-run required checks; only then Ready-for-review + merge.
2. Fix #758 Neon Preview bind + isolated acceptance; review 38 unique commits; only then merge.
3. Per-item 242 reconciliation with evidence classes VERIFIED/STALE/MISSING — no bulk CLOSED.
