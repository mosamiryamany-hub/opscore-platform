# 05 — What production is actually running (deployed release verification)

Tool: `scripts/verify-deployed-release.js` (unit-tested in
`backend/test/verify-deployed-release.test.js`, 9 tests, no network in tests).
Raw capture: `deployed-release-identity.json` in this directory.

## The question this answers

CI passing is not deployment proof. The verifier reads the deployment identity the running site
reports about *itself*, resolves the branch head independently from the GitHub API, and compares the
two commits. It also reports every release gate the site itself says is unverified, so a green pipeline
cannot be mistaken for a verified release.

## Measured 2026-12-11T15:21:54Z

| Field | Value |
| --- | --- |
| Production URL | `https://opscore-platform.vercel.app` |
| Deployment id | `dpl_42C6Gg5ASAZ764esoQY3HVMBBpFQ` (production, `method: git`) |
| Deployed commit | `1e39edc00411b932975e737a6e41ce6205475ca7` |
| Commit identity source | `vercel-git-metadata` (native Vercel Git metadata, not a CI assertion) |
| Branch head (`main`) | `8ccfabfe566ca0dc53d672b850ea7a1f23c50436` |
| Comparison | GitHub compare `1e39edc...8ccfabf` → `ahead` by **204 commits**, `behind` 0 |
| Verdict | **`PRODUCTION_BEHIND_BRANCH`** — production is 204 commits behind `main` |
| Runtime health | `healthy`, engine `postgres`, version `0.11.62` |
| Public release proof | `UNVERIFIED` |
| Release archive attestation / signature | `NOT_VERIFIED` / `NOT_VERIFIED` |
| Package fingerprint | `UNVERIFIED` (no value) |
| Production acceptance | `NOT_VERIFIED` |
| Production isolation certification | `NOT_CERTIFIED` |
| Unverified gates reported by the site | 13: `commercialClosure`, `functionalApiRouteAcceptance`, `livePostgresRls`, `neonPointInTimeRecovery`, `postgresHttpAcceptance`, `productionEvidenceDeploymentBinding`, `productionIsolationCertification`, `productionRecoveryBundle`, `productionSessionTenantBoundary`, `releaseArchiveAttestation`, `releaseArchiveSignature`, `signedTenantSessionRouteCoverage`, `tenantRouteSecurityCoverage` |
| Buyer residuals disclosed by the site | 4: mobile store artifacts, native translation review, licensed street map/routing, licensed telephony |

Exit code semantics: `0` in sync, `3` drift, `4` unknown/insufficient evidence, `1` execution error.
The run above exits `3`, which is the correct signal — not a failure of the tool.

## What this settles for the closure items

- **199 (commit→build→artifact→deploy chain)**: the chain is exercised in the repository (secure-release
  workflow, archive digest, HMAC statement, Cosign verify against the pinned workflow identity), but the
  site itself reports the archive attestation and signature as `NOT_VERIFIED` and the deployed commit is
  204 commits behind `main`. The item stays **PARTIAL**; it cannot be closed by attaching CI output,
  because the missing artifact is a *deployed* release chain at the current head.
- **233 (customer-perspective install/upgrade/restore)**: the failure mode is now explicit — there is no
  production deployment of current `main` to run the customer sequence against. Stays **PARTIAL**.
- **234 (core business-flow E2E)**: same root cause plus the device matrix. Stays **PARTIAL**.
- **232 (buyer environment acceptance)**: unchanged, **BLOCKED** — a real buyer environment is required.

## The action that would move these, and who owns it

1. Deploy current `main` to the Vercel production project (owner action: Vercel credentials and a
   release decision; this is a live deployment, not a repository change).
2. Re-run `node scripts/verify-deployed-release.js` and require exit `0`.
3. Produce the release archive attestation and Cosign signature for that exact commit in the same run,
   then re-read `/api/verify/release` until the gates flip from `NOT_VERIFIED`.

Until step 1 happens, every downstream claim about "the deployed release" refers to `1e39edc`, not to
`main`, and must say so.
