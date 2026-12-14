# OpsCore Unified Certification Matrix

**Candidate source:** `main@2947c2fcefd222c966e23ebada4ba2846a713f0f`  
**Snapshot:** 2026-12-14  
**Overall verdict:** NOT_CERTIFIED.

A workflow-level success is recorded only for the exact SHA shown. Skipped, absent or external tests are not success.

| Certification | Scope | Run / artifact | Observed result | Release interpretation |
|---|---|---|---|---|
| OpsCore CI | Backend/API/unit/integration contracts | [49240165180](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49240165180) | SUCCESS on current main SHA | CI evidence only; not a complete enterprise platform certificate. |
| CodeQL | Static security analysis | [49240165185](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49240165185) | SUCCESS on current main SHA | Static analysis pass. |
| Closure Security & Observability | Security/observability gates | [49240165128](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49240165128) | SUCCESS on current main SHA | Workflow gate pass; external runtime integrations remain separate. |
| Disaster Recovery | DR operational acceptance | [49240165330](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49240165330) | SUCCESS on current main SHA | Main DR workflow passed; production target/owner storage scope is separate. |
| Vercel deploy workflow | Source/deploy pipeline | [49240165171](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49240165171) | SUCCESS | Not accepted as production-current: Vercel API reports latest production source 9 commits behind main. |
| Android preview APK | Preview package | [49252808141](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49252808141), artifact [16734234120](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49252808141/artifacts/16734234120) | SUCCESS; artifact ZIP SHA-256 `98730e6612c36a2012d81a6d95bd20ffb1115798f800e98871d7c8e03400f13f` | Preview artifact, not owner-signed commercial distribution. |
| Android candidate release build | Android release variant/source validation | [49255656499](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49255656499), artifact [16735954994](https://github.com/mosamiryamany-hub/opscore-platform/actions/runs/49255656499/artifacts/16735954994) | Candidate-validation SUCCESS; commercial-release job SKIPPED; one-run ephemeral test certificate. ZIP digest `2fc3d49faaee83980fe8aad1e7670da5966897e9ade0bebbf594e40a03222686`. | Not a commercial-signed APK/AAB certificate. |
| PR #1027 checks | Login overflow fix | PR commit `ea3fc932ceba0241a7560ddab14c719d62b033c0` | 21 SUCCESS, 7 SKIPPED, 0 failed, all completed | PR still open; skipped jobs are not certified and independent review is outstanding. |
| iOS Archive | iOS distribution archive | No exact-main archive run/artifact established | NOT_RUN / NOT_ESTABLISHED | Not a device-only test; must run CI/macOS archive where credentials permit. |
| iOS physical install/signing | Owner Apple signing and device install | No evidence | DEVICE_REQUIRED / EXTERNAL_DEPENDENCY | See device register. |
| Web production same-SHA | Production deploy/version check | Latest deployment source `b1d2c2a29a33f6316aa5d2793987c8e8af51f5c4` | FAILS exact-SHA release binding (9 commits behind); no deployment for `2947c2f...` | Blocking. |
| Production database migration/rollback | Production DB target | No production mutation evidence in this audit | NOT_ESTABLISHED | Do not infer from isolated Neon Preview acceptance. |
| External provider acceptance | OIDC, maps, telephony, email, payment, storage/KMS, Manus | No full provider-by-provider round-trip evidence in this audit | EXTERNAL_DEPENDENCY | Requires provider-specific proof. |

## Required test families not yet certified as one release

- Cross-platform E2E on the exact release SHA.
- Full provider-specific authentication and session revocation.
- iOS archive/export validation and owner signing.
- Android owner-keystore signing, APK/AAB internal hash and install/upgrade.
- Physical permission prompts, GPS, background notifications and device performance.
- Supply-chain/finance/Contact Center/Digital Twin feature parity across web and native.
- Production database migration and rollback on the intended production target.
- End-to-end external provider delivery and failure handling.
- Unified artifact manifest and internal SHA-256 verification for every distributable.

## Certificate schema required for each future PASS

Record test ID, platform/scope, exact result, timestamp, environment, exact main SHA, run ID, artifact ID/URI, artifact digest, evidence links and any non-run tests. A missing field invalidates certification.
