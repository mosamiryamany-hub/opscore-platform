# OpsCore — Technical and Commercial Closure Status

**Reconciled:** 2026-11-25  
**Evidence-cut main:** `ad45c4adf7683741b05293d6a7932150ea886231`  
**Seller offer:** OPEN FOR MARKETING AND NEGOTIATION — NO BUYER LICENSE GRANT.  
**Delivery status:** PASS WITH BUYER RESIDUALS — exact-head source archive and Sigstore signature are established; provider-neutral self-hosted Production qualification remains HOLD.  
**Self-hosted production:** BLOCKED — NOT QUALIFIED.  
**Buyer environment:** NOT_ESTABLISHED / NOT VERIFIED.  
**External certification:** NONE CLAIMED.  
**Rights status:** **NO LICENSE GRANT BY DEFAULT.** Marketing and buyer acquisition are open without a pre-sale signature or separate Schedule; if a sale proceeds, the accepted buyer-specific offer/order/contract defines the deliverable and permitted rights.

Current source baseline: main commit `ad45c4adf7683741b05293d6a7932150ea886231`. Secure Release run [45671764767](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/45671764767) completed successfully and issued `OpsCore-release.zip` SHA-256 `5ec2a2124efd313c3f4fc2df19a62f504bb3ea5e2f606825d10502e37c1b8cd8` (2,787,323 bytes), with a Cosign keyless Sigstore bundle. The exact source commit and package SHA-256 must be pinned to the buyer-specific transaction record if a sale proceeds. Main CI run 45671764879 succeeded; Vercel source/contract and isolated PostgreSQL acceptance run 45671764855 succeeded. Production deployment and Production Neon PITR remained SKIPPED, so no Production certification is implied.

The seller may advertise, publish, present, demonstrate, quote and negotiate the source-code candidate before a buyer is known. No pre-sale signature or separate License Schedule is required for these activities. If a sale proceeds, the accepted buyer-specific offer/order/contract records the exact deliverable and the selected rights; no rights beyond those terms are implied.

## Current evidence

### Exact-head release (2026-11-25)

- Source/main: `ad45c4adf7683741b05293d6a7932150ea886231` (GitHub commit verification: valid).
- Secure Release: [run 45671764767](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/45671764767), SUCCESS; artifact `opscore-release-45671764767` (ID `15050735579`).
- Source package: `OpsCore-release.zip`, SHA-256 `5ec2a2124efd313c3f4fc2df19a62f504bb3ea5e2f606825d10502e37c1b8cd8`, 2,787,323 bytes.
- Sigstore bundle: `OpsCore-release.zip.sigstore.json`, SHA-256 `f18aa47ca6f4fbe4421b814350e36eaa05964d4683ff8677985897977f5a8f0b`; Cosign v3.1.4 verification passed for the exact `main` workflow identity and GitHub OIDC issuer; altered archive and wrong identity were rejected.
- Commercial statement: `PASS_WITH_BUYER_RESIDUALS`, `licenseGrant=NONE_PENDING_RIGHTS_HOLDER_DECISION`, `distributionAuthorized=false`, `productionCertification=false`, and `productionAcceptance=NOT_VERIFIED_AT_BUILD`.
- The release archive is a signed source package; it does not by itself grant a buyer a license or prove Production qualification.

Historical pre-PR #436 evidence snapshot for `f71b8eee32631c833dda8115af8508ae1ccc1a63`:
**Historical evidence snapshot (2026-11-24 10:43 UTC; pre-PR #436):** main `f71b8eee32631c833dda8115af8508ae1ccc1a63`.
- [OpsCore CI](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/45377527984): `verify` PASS (1,021 passed / 0 failed / 3 skipped).
- [Vercel source/contract and PostgreSQL acceptance](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/45377522840): `vercel-source-verify` PASS (18/18); `vercel-contract-verify` PASS (3/3); isolated PostgreSQL RLS/HTTP acceptance PASS (3/3); deploy-bound PostgreSQL 18 acceptance PASS (30/30).
- [CodeQL](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/45377523517): Actions, JavaScript/TypeScript and Python PASS.
- Production deployment, Neon Preview migration/HTTP acceptance and historical Production Neon PITR: SKIPPED. SKIPPED is not PASS.
- Exact-head Secure Release archive for `f71b8eee32631c833dda8115af8508ae1ccc1a63`: NOT ESTABLISHED.
- Buyer-controlled self-hosted production acceptance: NOT RUN.
- `backend/docs/API_INVENTORY.json`: unchanged, SHA-256 blob `2ece147beaa36867e56f051d597ffa86d0a979e8`, 60,357 bytes.

- NOT RUN: buyer-controlled self-hosted production acceptance.

## Seller-hosted Vercel availability — measured 2026-11-24

- Vercel project `opscore-platform`: `live=false`.
- The Production deploy job for snapshot SHA `f71b8eee...` was `SKIPPED`; this workflow created no Production deployment for that SHA.
- Public `GET /api/health` and `GET /api/verify/release` both returned HTTP `402 Payment Required` with `x-vercel-error: DEPLOYMENT_DISABLED` at approximately 10:22 UTC on 2026-11-24.
- A verified project-domain association does not prove that the domain is currently aliased to a live deployment.
- Team context reports plan `Pro`; the available charges endpoint reports usage attribution only, not invoice, outstanding balance or payment-good-standing status. The specific account suspension/billing cause is therefore NOT VERIFIED.

This seller-hosted service outage is separate from CI and from the proposed buyer-owned deployment model. Do not advertise the seller-hosted demo/API as live until Vercel re-enables the project and the current main commit is deployed and measured.

## Technical disposition

The intended source-code offer is for buyer-controlled infrastructure, with seller-hosted Vercel/Neon services excluded. However, provider-neutral self-hosted production is not yet supported by current code:
1. Signed tenant-context activation is coupled to Vercel Preview/Production environment and release-readiness conditions.
2. A separate Ed25519 self-hosted release-attestation verifier is now wired to the existing `/api/verify/release` endpoint through explicit `OPSC_RELEASE_PROOF_MODE=self-hosted`. It verifies trusted operator-signed claims only; it does not independently collect archive/TLS/database measurements, open traffic or qualify end-to-end production.
3. Neon-specific PostgreSQL migration targeting validates Neon endpoint/project/branch identity and expects a Neon owner role; a generic customer-managed PostgreSQL target is not implemented or qualified.
4. The current PostgreSQL Compose file is not a complete application production stack with durable storage, ingress, secrets, monitoring and recovery.

The detailed source-level findings and required corrective plan are in [Self-Hosted Buyer Edition](docs/commercial/SELF_HOSTED_BUYER_EDITION_2026-11-24.md).

## Security, product and buyer residuals

- The backend Docker build context excludes environment files, local databases, uploads/data and build residue. Docker image build-context verification passed before merge and again in CI.
- Expo mobile source only; no signed native binaries, physical-device acceptance or store publication.
- Machine-assisted translations remain disclosed; native-speaker review is not established.
- Licensed maps/road-routing and external provider accounts/credentials/live acceptance are not included.
- Payment processing is disabled until a provider is configured and its signed webhook/payment flows are tested.
- No accredited ISO 27001, SOC 2, PCI DSS or other external certification is evidenced.

## Legal disposition

Package metadata remains `UNLICENSED`; `NO_LICENSE_GRANT_NOTICE.txt` controls. L1 internal use does not include resale; L2 resale/redistribution applies only in the forms stated in the accepted buyer-specific transaction terms. Third-party components remain under their own licenses and are not re-licensed by this package.

**Final status: OPEN / HOLD.** A marketing conversation may describe the source candidate within these limits. Do not deliver or describe it as a qualified self-hosted production system until technical blockers, exact-artifact evidence, buyer acceptance and legal authority are resolved.


---

## Superseding evidence cut — 2026-11-30

**Source baseline:** `main` at `dae046f7369e6c19888f56987289e2c2649b73a2` (verified from the repository commit history on 2026-11-30). This section supersedes earlier source-SHA and platform-state claims above where they conflict. Earlier sections remain historical evidence.

### Current source and CI evidence

- Current `main` is `dae046f7369e6c19888f56987289e2c2649b73a2`.
- The exact-main check-run inventory contains **13 checks: 9 SUCCESS, 4 SKIPPED, 0 failures**. Successful jobs include `verify`, `vercel-source-verify`, `vercel-contract-verify`, isolated PostgreSQL/RLS/HTTP acceptance, the PostgreSQL 18 self-hosted fresh-Compose acceptance, and the three CodeQL language analyses. Production deployment, Neon Preview migration/HTTP acceptance, Production Neon PITR, and the PR-only digital-twin wrapper were skipped. These skips are not passes.
- Main evidence is tied to runs `46431596086`, `46431596400`, and CodeQL run `46431596246`.

### Reusable branch evidence — not merged into main

**PR #581 — encrypted paired self-hosted backup and atomic restore**
- State: OPEN / DRAFT / NOT MERGED.
- Exact head: `472cedc11d3f7a2189f3760eddafe7e57b94a51f`; base: `dae046f7369e6c19888f56987289e2c2649b73a2`.
- Exact-head checks: **18 total; 13 SUCCESS, 5 SKIPPED, 0 failures**. Successful checks include source verification, contract verification, CodeQL, isolated PostgreSQL acceptance, digital-twin PostgreSQL/PostGIS acceptance, fresh self-hosted Compose acceptance, local-runtime acceptance, and installer guards.
- The local-runtime log records three interrupted-rollback recovery scenarios, each followed by `RESTORE_RECOVERY=PASS`; the run also reports real Compose install/health/backup/staged-restore/data-recovery success and disposable-resource cleanup.
- The isolated PostgreSQL evidence reports a 346-route caller-bound tenant matrix, a 139-table logical restore, and a separate 67-route signed-tenant route-coverage artifact. These are disposable CI database results, not Production Neon or buyer-host certification.
- The self-hosted Compose job also verifies fresh PostgreSQL startup, migration/role/RLS checks, the resolved service-secret boundary, webhook-worker DLQ smoke, health, and cleanup.
- Scope exclusions remain: no customer VPS/buyer host, no Production deployment/database, no off-host backup, no independently administered key custody, and no external recovery-site drill.
- Code review findings still open in the branch: `MAX_TOTAL_BYTES` is `Number.MAX_SAFE_INTEGER`; stdin and bundle streams do not have a practical configured total-size cap; authenticated plaintext is staged in a temporary file and cleanup is not guaranteed after SIGKILL. Keep #581 HOLD until these are addressed and reverified. The PR description itself still references older run labels and must be reconciled with the exact current run IDs before acceptance.

**PR #582 — independent off-host backup gap**
- State: OPEN / DRAFT / NOT MERGED.
- Exact head: `c7d4cc94c019aff9f1d78c150a0ec6c2ab9842bc`; base: `dae046f7369e6c19888f56987289e2c2649b73a2`.
- Exact-head checks: **16 total; 10 SUCCESS, 6 SKIPPED, 0 failures**. The self-hosted fresh-Compose job and deployment/Neon Preview/Production PITR jobs were skipped.
- This is a report-only P0 finding. It does not implement an external backup destination, schedule, retention, read-back, or full external restore.

**PR #580 — reject empty encrypted PostgreSQL artifacts**
- State: OPEN / DRAFT / NOT MERGED; exact head `4b30dc272b929f3350c7f11fae48905b8b27faba`.
- The diff adds non-empty/readable-file checks, rejects zero-ciphertext envelopes, and protects pre-existing outputs on exclusive-create collisions. It does not prove a full restore, off-host retention, or Production recovery. Its results are not part of `main`.

**PR #579 — explicit release-attestation result semantics**
- State: OPEN / DRAFT / NOT MERGED; exact head `e570865bc74b72e985462255ffcbc2850296e2e0`.
- The diff correctly separates HMAC attestation verification from detached Sigstore verification; it explicitly leaves detached verification `NOT_VERIFIED`. It does not close the detached-signature verification requirement and is not part of `main`.

### Live Vercel evidence

- The accessible Vercel project record is `prj_55IixPihXfnI6YSlkmTC0Vh0sV3J`, with `live=false` and an empty project-domain list.
- Its latest Production-target deployment is `dpl_21f7hvYvYk3hCnZBuE5kJxMTAJTW`, state `READY`, but its Git source SHA is `1c02a995952462637f7c3f0147dd4f945a9c2178`, not current `main`. Git comparison shows current `main` is 10 commits ahead of that deployed SHA.
- That deployment reports an empty alias list. READY is a build/deployment state; it is not proof that the current source is serving the production domain.
- Access to the previously referenced `fiber-nexus` team scope was denied/not resolvable through the current Vercel connection. Therefore custom-domain routing and the full historical team/project binding remain unverified in this evidence cut.

### Live Neon evidence

- Production project: `opscore-production` / `summer-leaf-18448271`, PostgreSQL 18, organization plan `free_v3`, history retention **21,600 seconds (6 hours)**.
- Default Production branch: `br-proud-salad-bcshhdap` (`main`), READY, PRIMARY, DEFAULT, but `protected=false`.
- Automatic snapshot schedule on that branch: **empty**.
- One manual snapshot is listed: `snap-aged-thunder-bcsxc1a5`, created 2026-11-19. This is not scheduled off-host backup evidence.
- Nine Production project branches were visible, including restore/PITR/GIS acceptance artefacts. Their existence is useful evidence of prior recovery and feature work, but branch presence alone does not establish a successful, parity-checked Production restore.
- No Production database was modified during this inspection.

### Closure-register integrity and decision

- The 242-item ledger currently in `main` was generated against `10108717133b834d10f8a3457dc5b0c701e6ad7c`, not the current `dae046f7369e6c19888f56987289e2c2649b73a2`. Its recorded counts (2 CLOSED / 23 PARTIAL / 150 OPEN / 67 BLOCKED) are therefore a **historical evidence cut**, not a newly reconciled current-main scoreboard.
- The repository's Phase-0 matrix also names an earlier evidence head (`579463562e6d2b56ae031f569575d2ada621e0bc`); the 546-branch inventory and 32-PR inventory were captured at the earlier Phase-0 cut and must be refreshed before being treated as current.
- `COMMERCIAL_CLOSURE_STATUS.md` previously identified an older 2026-11-25 source SHA; `COMMERCIAL_CLOSURE_GATE_RESULT.json` is dated 2026-11-02. Neither is a current-head commercial attestation.
- Do **not** promote the old 2/242 count as a current result, and do not increase the CLOSED count from branch-only tests. Rebuild the 242-item evidence mapping against one frozen current-main SHA before issuing a new scoreboard.
- Current commercial disposition remains **OPEN / HOLD — NOT COMMERCIALLY CLOSED**. No Production certification, buyer-host acceptance, independent off-host recovery, legal rights grant, or distribution authorization is established by this evidence cut.

**Safety boundary:** This evidence refresh is documentation-only. No merge, Production deployment, Production database mutation, Vercel promotion, Neon branch mutation, or release/distribution authorization was performed.


### Follow-up live verification — 2026-11-30 (after the superseding evidence cut)

This follow-up was collected read-only after the section above. It does not replace the frozen `main` SHA or change any production resource.

**Repository inventory**
- `main` remains `dae046f7369e6c19888f56987289e2c2649b73a2`.
- Current paginated branch search returned **456 unique branch names** (page counts: 100 + 100 + 100 + 100 + 56). The earlier 546-branch figure belongs to the Phase-0 evidence cut and is not the current live result.
- The current open-PR search returned **28 open pull requests**. This is a point-in-time search result, not a count of all historical PRs.
- PRs #579, #580, #581 and #582 remain OPEN / DRAFT / NOT MERGED. No PR was merged during this refresh.

**PR #581 — refreshed exact-head test evidence and independent review**
- Exact PR head remains `472cedc11d3f7a2189f3760eddafe7e57b94a51f`, base `dae046f7369e6c19888f56987289e2c2649b73a2`; 18 files changed (1,734 additions / 210 deletions; 65 commits).
- Self-hosted Docker/local runtime acceptance: [46459529233](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/46459529233) — SUCCESS; local-runtime-acceptance job completed successfully.
- Installer safety checks: [46459529214](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/46459529214) — SUCCESS; Bash syntax, installer guards, encrypted paired recovery contract, JavaScript syntax, and bundle/storage tests completed successfully.
- Vercel source/contract workflow: [46459529217](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/46459529217) — workflow SUCCESS; source verification and disposable PostgreSQL acceptance passed. Production deployment, Neon Preview acceptance and Production Neon PITR jobs were SKIPPED.
- OpsCore CI: [46459529340](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/46459529340) — workflow SUCCESS; verify, PostgreSQL 18/PostGIS acceptance and fresh self-hosted Compose acceptance passed. Neon Preview acceptance and Production Neon PITR jobs were SKIPPED.
- A technical review note was added to PR #581 as a COMMENT review with inline findings. GitHub rejected REQUEST_CHANGES because the connected account is the PR author; no blocking review state is claimed. Findings: the attachment-size limit is effectively unlimited (`Number.MAX_SAFE_INTEGER`); database and encrypted-bundle stdin streams have no practical input cap; and plaintext database/bundle scratch files in `/tmp` can survive abrupt process/host termination because `finally` cleanup is not guaranteed. These findings do not negate passing recovery tests, but prevent commercial acceptance until addressed and retested.
- Reuse the passing run evidence above. Do not rerun these unchanged suites; after code changes, rerun the affected bundle/storage/installer tests and the real Compose recovery acceptance on the new exact head.

**Vercel — refreshed deployment binding**
- Accessible project remains `opscore-platform` / `prj_55IixPihXfnI6YSlkmTC0Vh0sV3J`, `live=false`, with an empty project-domain list.
- Most recent deployment record overall is `dpl_SkUkfXNWQme4HuzsBzDSCsABhZoS` (READY, target null), from branch `fix/i18n-100-no-legacy-pricing-2026-11-29`, commit `737a97f8c34930fec575a42c43c8b4922dcb1490`.
- Most recent deployment record explicitly targeted at Production remains `dpl_21f7hvYvYk3hCnZBuE5kJxMTAJTW` (READY), source commit `1c02a995952462637f7c3f0147dd4f945a9c2178`. It is not current `main` and the project exposes no associated domains in the accessible project record. READY does not prove active domain routing or current-source service.
- No Vercel deployment, promotion, alias or project setting was changed.

**Neon Production — refreshed exposure and branch inventory**
- Project `summer-leaf-18448271` (`opscore-production`) remains PostgreSQL 18 with 21,600-second (6-hour) history retention.
- Default/primary branch `br-proud-salad-bcshhdap` (`main`) remains READY but `protected=false`.
- Project network settings report an empty IP allowlist, `protected_branches_only=false`, and `block_public_connections=false`. These are unresolved Production access-hardening controls; no settings were changed.
- Live branch listing returned **9 branches**. Automatic snapshot schedule remains unconfigured; the previously observed manual snapshot is not equivalent to scheduled independent off-host backup.
- No Production Neon branch, endpoint, role, setting, snapshot, or data was modified.

**Execution order that preserves quality**
1. Keep #581 unmerged until size/resource budgets and crash-resilient plaintext scratch handling are implemented, documented, and tested on the new exact head.
2. Review #580 as a separate, narrow hosted PostgreSQL backup hardening change; do not conflate it with the self-hosted paired bundle or claim full restore from its unit tests.
3. Keep #582 as a documented P0 blocker until an independently administered off-host destination, credentials/IAM, immutable retention, read-back, and a full isolated restore drill are actually configured and evidenced. Do not invent a provider or insert placeholder integrations.
4. Treat Neon Production IP restrictions, branch protection, and retention/snapshot policy as a separate owner-approved change window. Do not mutate Production as part of repository cleanup.
5. Restore verifiable Vercel binding for the current main commit and intended domain before any deployment/promotion decision.
6. Reconcile the 242-item ledger against one frozen `main` SHA only after the evidence mapping is rebuilt. No CLOSED-count increase is made by this follow-up.

**Disposition remains OPEN / HOLD — NOT COMMERCIALLY CLOSED.** This follow-up is evidence documentation and PR review only. No merge, deployment, Production database change, Vercel promotion, Neon mutation, license grant, or distribution authorization occurred.
