# Batch 014 — Dependency and Risk Register

Baseline: 7124c7992e77a95e8ee3d20df51f1be61e7bd766. This is a risk triage, not a completed deletion gate.

| Branch | Dependency surface | Risk | Status / later review |
|---:|---|---|---|
| 231 | integration/contact-center-crm-migration-076-20261128 | Tenant-composite FK/index, migration order, CRM API/UI contracts, contact-center adapters, audit chain. No migration/runtime test executed. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |
| 233 | manus/fix-secure-release-tag-signature | OIDC/attestation permissions, tag/source binding, private archive signature, key custody and workflow triggers. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |
| 234 | ops-closure-tasks | Run-to-commit binding, environment identity, checksums, raw log completeness, reproducibility and stale credentials. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |
| 235 | opscore/stage7-stage8-20261202 | Postgres roles/ACL, migration order, Neon workflow, mobile sync, SBOM provenance and prohibited ledger mutation. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |
| 236 | port/team5-signed-buyer-evidence-v3-20261208 | Signing keys, retention semantics, workflow permissions, evidence provenance and exact-head CI. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |
| 237 | product/buyer-feature-gap-matrix-20261212 | Staleness and unsupported buyer capability claims. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |
| 238 | rebase/gates-17-19-25-189-20261210-fa58 | Regex false negatives, inventory scope, test wiring, observability assumptions and ledger conflict. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |
| 239 | rebind/ledger-1e39edc0-20261206 | Historical pointer/count mismatch and duplicate ledger snapshot. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |
| 240 | release/secure-builder-provenance-8011bc55 | Historical source SHA, OIDC/attestation permissions, lockfiles, release triggers, secret dependencies and compatibility. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |
| 241 | release/v0.11.62.18-commercial-source-package | Historical tag/release ID, asset upload mutation, rights-holder/legal gates, SHA sidecars, signing and release permissions. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |
| 242 | replay/neon-preview-final-20261214 | Neon API, project/branch/endpoint identity, protected environment, credentials and primary-target rejection. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |
| 243 | replay/supply-chain-main-20261214 | Forced RLS Postgres/SQLite parity, signed tenant context, API allowlists, migration order and Neon workflow. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |
| 244 | section3-remaining-proofs | Package availability, DB role setup, migration runtime, secrets, workflow trigger scope, proof assertions and artifact capture. | Partial or not reviewed; inspect exact-head CI, PR consumers, deployments and external services before decisions. |

## Cross-cutting controls

- No branch deletion, merge, cherry-pick, rebase, force-push, product edit, deployment or ledger mutation.
- Branches 235 and 238 contain ledger diffs; those paths were observed only and not copied or edited.
- No local tests or exact-head workflow runs were collected. No branch is certified safe to delete.
- PR/review history, workflow consumers, release/deployment/rollback references, external secrets, recovery procedures and third-party service dependencies remain unreviewed.
