# OpsCore Non-destructive Cleanup Audit — 2026-11-29

**Repository:** `mosamiryamany-hub/opscore-platform`  
**Reference commit:** `33b745ba0c54b1eb19875bc21a7e5f330542f864`  
**Audit mode:** read-only inventory and risk classification  
**Decision:** `NO_SAFE_REMOVAL_CANDIDATES_VALIDATED`

## 1. Executive result

The recursive Git tree returned 1,029 entries: 970 file blobs and 59 directories. It contains 40 GitHub Actions workflow files, three `package.json` manifests, and three corresponding `package-lock.json` files.

The three package manifests/lockfiles are at the repository root, `backend/`, and `mobile/`. They are distinct workspaces/build contexts; the current evidence does not support treating them as duplicates.

**No file, workflow, branch, Neon database, snapshot, deployment, artifact, or volume was deleted, archived, pruned, renamed, or modified by this audit.** No resource was classified as safe to remove merely because its name looks old, temporary, or redundant.

## 2. Repository inventory

| Inventory | Count | Interpretation |
|---|---:|---|
| Recursive tree entries | 1,029 | GitHub API tree snapshot at reference commit |
| Files (blobs) | 970 | Includes source, tests, docs, assets and lockfiles |
| Directories (trees) | 59 | Repository tree |
| GitHub Actions workflows | 40 | All names listed below |
| Package manifests | 3 | Root, backend and mobile workspaces |
| Lockfiles | 3 | Root, backend and mobile workspaces |

### 2.1 Workflow inventory and disposition

**Core CI, release identity and production evidence — KEEP / CRITICAL**

- `.github/workflows/opscore-ci.yml`
- `.github/workflows/vercel-deploy.yml`
- `.github/workflows/opscore-secure-release.yml`
- `.github/workflows/opscore-final-deployment-binding.yml`
- `.github/workflows/collect-production-isolation-evidence.yml`
- `.github/workflows/diagnose-production-acceptance.yml`
- `.github/workflows/production-public-route-diagnostic.yml`
- `.github/workflows/ops-record-deployment-evidence.yml`
- `.github/workflows/enable-preview-proof-flag.yml`
- `.github/workflows/preview-proof-smoke.yml`
- `.github/workflows/preview-synthetic-accounts-and-proof.yml`
- `.github/workflows/ops-set-production-hold.yml`

These workflows gate CI, deployment identity, production holds, signed evidence, previews, and route diagnostics. In particular, `ops-set-production-hold.yml` can change the Production hold and trigger a Production redeployment; it must be treated as a production control, not a cleanup candidate.

**Database migrations, PostgreSQL acceptance and recovery — KEEP / CRITICAL**

- `.github/workflows/apply-preview-migrations.yml`
- `.github/workflows/apply-production-migration-068.yml`
- `.github/workflows/production-migration.yml`
- `.github/workflows/ops-apply-production-signed-context-migrations.yml`
- `.github/workflows/ops-signed-context-migration-branch.yml`
- `.github/workflows/ops-db-tls-probe-switch.yml`
- `.github/workflows/digital-twin-postgres-live.yml`
- `.github/workflows/integration-gis-crm-postgres-acceptance.yml`
- `.github/workflows/contact-center-crm-postgres-acceptance.yml`
- `.github/workflows/postgres-http-acceptance.yml`
- `.github/workflows/opscore-customer-demo-neon-migrations.yml`
- `.github/workflows/ops-primary-restore-proof.yml`

These workflows govern database schema history, role separation, tenant isolation, HTTP/PostGIS acceptance, TLS, and recovery evidence. Do not remove a migration/rollback/restore workflow based only on the presence of a newer migration or branch.

**Browser, mobile and self-hosted acceptance — KEEP / REQUIRED BY RELEASE OR WORKSTREAM**

- `.github/workflows/digital-twin-browser-acceptance.yml`
- `.github/workflows/pwa-map-browser-acceptance.yml`
- `.github/workflows/mobile-android-preview-apk.yml`
- `.github/workflows/mobile-sdk58-current-main-validation.yml`
- `.github/workflows/mobile-sdk58-resolution.yml`
- `.github/workflows/self-hosted-installer-check.yml`
- `.github/workflows/self-hosted-local-acceptance.yml`

Preview APK or browser acceptance is not a substitute for Production signing, physical-device testing, or live authenticated acceptance. Keep these separate gates until their coverage and required-check dependencies are mapped.

**Neon branch/snapshot hygiene — MANUAL / DESTRUCTIVE-CAPABLE / REVIEW BEFORE ANY CONSOLIDATION**

- `.github/workflows/neon-primary-manual-snapshot.yml`
- `.github/workflows/ops-neon-primary-snapshot.yml`
- `.github/workflows/neon-prune-ephemeral-branches.yml`
- `.github/workflows/ops-neon-hygiene.yml`
- `.github/workflows/ops-delete-named-neon-branches.yml`

The two primary-snapshot workflows overlap in listing/creating snapshots but are not functionally identical: the newer rotation workflow includes an exact-ID, separately confirmed fallback deletion path for plan-limit recovery. The branch-hygiene workflows also overlap in branch inventory but have different deletion contracts:
- `neon-prune-ephemeral-branches.yml` requires one exact branch ID/name and a typed confirmation, then checks primary/default/protected flags, keep IDs, allowlisted ephemeral prefixes, and protected-name markers.
- `ops-neon-hygiene.yml` offers list-only or confirmed ephemeral pruning, using `scripts/neon_hygiene.py`; the script restricts deletion to narrowly named ephemeral prefixes and protected markers.
- `ops-delete-named-neon-branches.yml` requires two exact IDs and names plus a typed confirmation and rejects primary/default/protected branches, but does not enforce the same narrow ephemeral-prefix/protected-name policy in the reviewed version. This is a hardening candidate, not evidence that the workflow is unused.

Do not consolidate or invoke any of these workflows until the target selection, retention policy, capacity plan, protected-branch plan, and rollback consequence are approved.

**Security key lifecycle and branch protection — KEEP / HIGH RISK**

- `.github/workflows/rotate-preview-tenant-hmac.yml`
- `.github/workflows/rotate-production-tenant-hmac.yml`
- `.github/workflows/protect-production-neon-branch.yml`

The Production HMAC workflow requires manual typed confirmation and creates an overlapping key without disabling prior keys; it also updates write-only Vercel secret entries. These operations are high risk and require owner review. The Neon protection workflow must remain because Production main is currently unprotected and the Neon plan limit blocks adding another protected branch.

**Preview redeployment — KEEP / REVIEW TRIGGER CONTRACT**

- `.github/workflows/redeploy-preview.yml`

Inspect its consumers and preview target restrictions before any changes. A Preview redeployment path is not redundant with the Production release path.

## 3. Current Neon branch inventory — read-only

The live Neon API returned 8 Production-project branches and 5 Acceptance-project branches at the time of this audit.

### Production project `opscore-production` (`summer-leaf-18448271`)

| Branch | ID | Role/name signal | Action |
|---|---|---|---|
| `main` | `br-proud-salad-bcshhdap` | Primary/default | KEEP |
| `crm-gis-sequence-acceptance-20261128` | `br-hidden-bird-bckz8qgt` | Acceptance evidence | KEEP pending lineage review |
| `preprod-gis-crm-073-076-20261128` | `br-summer-resonance-bceigjta` | Pre-production migration/evidence | KEEP |
| `opscore-snapshot-restore-drill-20261127` | `br-muddy-lake-bckrn7md` | Restore drill | KEEP |
| `signed-rls-gis-acceptance-20261127` | `br-damp-star-bclcgf7a` | Signed-RLS acceptance | KEEP |
| `gis-spatial-acceptance-20261127` | `br-tiny-truth-bcv92n8t` | GIS acceptance parent | KEEP |
| `vercel-dev` | `br-solitary-dew-bcirgkpe` | Vercel Development linkage | KEEP |
| `opscore-pre-mig-rollback-46096156409` | `br-billowing-fog-bcjo8m7h` | Pre-migration rollback point | KEEP |

All eight currently report `protected=false`. This is a plan/branch-governance blocker; it is not authorization to delete or unprotect any existing branch.

### Acceptance project `opscore-acceptance` (`sweet-union-58466913`)

| Branch | ID | Role/name signal | Action |
|---|---|---|---|
| `main` | `br-weathered-tree-bbha3dx4` | Primary/default | KEEP |
| `acceptance-clean-security-2026-11-22` | `br-muddy-pine-bbrexgxx` | Active PR #549 Preview migration acceptance | KEEP |
| `acceptance-main-parity-072-20261128` | `br-empty-boat-bbiv4w12` | Migration parity evidence | KEEP |
| `acceptance/migrations-2026-11-19` | `br-solitary-band-bbczy982` | Migration acceptance lineage | KEEP pending evidence review |
| `opscore-demo-public-2026-11-25` | `br-aged-wave-bbce5pj1` | Demo acceptance branch | KEEP |

All five currently report `protected=false`. No branch was deleted, reset, renamed, protected or unprotected during this audit.

**Database naming boundary:** the Production Neon primary currently contains databases named `neondb`, `opscore_acceptance`, and `opscore_http_acceptance`. The full application schema and `opscore_security.context_hmac_keys` table are present in `opscore_acceptance`; `opscore_http_acceptance` is a distinct database. Do not infer the active Vercel Production connection target from the database name alone; the deployed connection URI was not read.

## 4. High-risk workflow findings

1. **Production hold control:** `ops-set-production-hold.yml` has a typed confirmation but its job condition in the reviewed version does not constrain dispatch to `refs/heads/main`. It can switch the Production hold and request redeployment. Add a main-ref gate and exact project/org identity validation before any invocation.
2. **Named Neon branch deletion:** `ops-delete-named-neon-branches.yml` verifies two IDs, names, and branch protection flags but lacks the narrower ephemeral-name allowlist used by the other hygiene workflow. Keep it unused pending hardening.
3. **Snapshot deletion:** `ops-neon-primary-snapshot.yml` allows exact snapshot deletion after a separate high-risk confirmation if snapshot plan limits block replacement. The old snapshot inventory and recovery consequences must be reviewed first.
4. **Production HMAC rotation:** typed confirmation and overlapping-key logic exist, but a key rotation changes DB and Vercel credentials. Never invoke it as routine cleanup.
5. **Neon protected-branch quota:** the attempt to protect Production main was rejected because the plan has reached its protected-branch quota. No other protected branch was unprotected to make room.

## 5. Consolidation candidates — NOT approved removals

| Candidate pair/group | Why review it | Why not delete now |
|---|---|---|
| `neon-primary-manual-snapshot.yml` / `ops-neon-primary-snapshot.yml` | Both list and create Primary snapshots | Newer workflow adds exact-ID deletion fallback and stricter concurrency; confirm users/workflow references first |
| `neon-prune-ephemeral-branches.yml` / `ops-neon-hygiene.yml` | Both list and prune ephemeral branches | Different confirmation and selection semantics; one exact branch vs batch allowlist |
| `ops-delete-named-neon-branches.yml` | Overlaps branch deletion purpose | Different exact-two-ID behavior; missing narrow allowlist is a security-hardening issue, not a reason to remove before references are mapped |
| Mobile SDK validation workflows | Both validate SDK/current-main constraints | Different branch/build resolution coverage; review actual consumers and required checks |

No consolidation was performed. No workflow was disabled or renamed.

## 6. Immediate hardening backlog

1. Add `github.ref == 'refs/heads/main'` to the Production hold workflow job condition.
2. Validate the exact Vercel team and project IDs before changing the Production hold; require a unique Production variable record and check the write result before redeploying.
3. Add the same exact ephemeral prefix and protected-name checks to the two-branch Neon deletion workflow, reject duplicate IDs, and add non-canceling concurrency.
4. Ensure both snapshot workflows validate the exact Primary branch identity before creating/deleting snapshots.
5. Verify GitHub Environment reviewer protection for Production key-rotation and Production hold workflows.
6. Reconcile Neon protected-branch quota with the account owner; do not remove another branch's protection to free capacity.
7. Build a reference map of all workflow callers, required-check names, scripts, secrets, artifacts and external manual runbooks before any consolidation.

## 7. Cleanup decision

- Safe removals validated: **0**
- Workflows removed/disabled: **0**
- Files removed: **0**
- Neon branches/snapshots deleted: **0**
- Production deployments/aliases changed: **0**
- Data or secret values read: **0**

**Final cleanup status: AUDIT COMPLETE — NO SAFE REMOVAL CANDIDATES VALIDATED.**  
This is a positive, non-destructive result: every potentially redundant item requires dependency/owner evidence before removal. The next useful cleanup is tightening the safeguards of high-risk manual workflows, not deleting operational controls.
