# Batch 009 — Feature Parity Matrix

| Feature ID | Branch(es) | Feature/theme | Classification | Main comparison and evidence |
|---|---|---|---|---|
| B9-F161 | 161 | Item 60 ledger rebind snapshot | MAIN_STRONGER | Only closure ledger projection; stale snapshot. |
| B9-F162 | 162,171 | Ledger + license/SBOM generated snapshots | MAIN_STRONGER | Main has newer deterministic SBOM generator and current generated inventories; ledger snapshots are stale. |
| B9-F163 | 163 | Alertmanager bounded delivery probe | BRANCH_UNIQUE_NOT_ON_MAIN; NEEDS_RUNTIME_VALIDATION | Branch script adds bounded attempts, timeout, backoff, 4xx no-retry; main script lacks these controls. Four focused tests are present on the exact branch head but were not rerun in this inspection; no head CI run or real-channel receipt verified. |
| B9-F164 | 164,166,172,173,175 | Team1 evidence/ledger rebind variants | MAIN_STRONGER | Ledger and evidence-doc snapshots only; no product runtime feature. |
| B9-F165 | 165 | Paired backup snapshot ID binding | FULLY_ON_MAIN | Test blob is identical to main; main backup script contains ACL preserve behavior and later code. |
| B9-F167 | 167 | Restore owner/ACL preservation proof | FULLY_ON_MAIN / MAIN_STRONGER | Dedicated test blob is identical to main; branch backup script is older/shorter than main. Two revalidation trigger documents are documentation only. |
| B9-F168 | 168 | Neon preview branch parameter in reusable workflow and caller | PARTIALLY_ON_MAIN; NEEDS_DEPENDENCY_ANALYSIS | Branch 168 declares `workflow_call.inputs.preview_branch`, forwards it to `apply-preview-migrations.yml`, and its `vercel-deploy.yml` caller selects a preview branch by event. Main removed the reusable input and caller argument, pins the child branch explicitly, and has a later expanded caller allowlist. This is a configurable workflow contract delta, not a safe standalone feature transplant. |
| B9-F169 | 169 | License matcher ReDoS regression test | BRANCH_UNIQUE_NOT_ON_MAIN (test-only); NEEDS_REVIEW | Generator source blob identical to main. Test replaces frozen regex oracle with explicit classification map. Exact OpsCore CI run 49013477221 failed in unrelated Team-1 PostgreSQL item15 mid-bind connection termination; main verify job, CodeQL and Vercel succeeded. |
| B9-F170 | 170 | Vercel CI base-ref parameter correction | MAIN_STRONGER | Branch has two workflow-only changes; main already contains newer OPSC_BASE_REF handling and broader checks. |
| B9-F171 | 171 | Forward repair SBOM + acceptance v1 | MAIN_STRONGER | Main generator imports deterministic helpers; branch generator is older. Branch acceptance script is v2 text but main version is more current and longer; generated files are snapshots. |
| B9-F174 | 174 | Migration 087 technician-location covering indexes | FULLY_ON_MAIN | Migration blob is byte-identical on main. Branch also carries ledger snapshot changes. |
| B9-F176 | 176 | Explicit licensed telephony buyer residual | FULLY_ON_MAIN | Main release-proof source already contains `licensedTelephony`; branch only adds test assertions/count update on older file. |
| B9-F177 | 177 | CodeQL SARIF upload revert | NO_ADDITIONAL_VALUE | Compare API returned zero changed files; no distinct file delta proven. |
| B9-F178 | 178,180 | One-slot sequential Neon PITR branch capacity | DUPLICATE; MAIN_STRONGER | Same full head SHA on both refs; main already performs sequential reference clone cleanup before recovery clone and has a larger evolved collector. |
| B9-F179 | 179 | Neon Preview target evidence note | NO_ADDITIONAL_VALUE / UNVERIFIED | Two-path docs/evidence delta only; no new runtime capability proven. |

No branch is classified BRANCH_COMPLETE_MAIN_INCOMPLETE.
