# OpsCore Branch Feature Harvest — 2026-12-07

Repository: `mosamiryamany-hub/opscore-platform`
Reference main SHA: `db9733f2920045c506aede7aba14f0965c46ebba`
Review branch: `recovery/section2-tests-and-branch-matrix-20261206`

## Inventory reconciliation

- Classified feature branches in reconciliation source: 196.
- Live GitHub branch refs observed: 198.
- Exact feature-branch list after excluding `main` and the active review branch: 196.
- `OPSCORE_22_BRANCH_INVENTORY_20261206.json` repaired to 196 rows; removed the accidental `main` row and restored:
  - `audit/opscore-22-baseline-reconciliation-20261206` at `8fea7cbc794776151f04d378c16f882a27dcdec7`
  - `ops/ledger-rebind-351f64ae-20261206` at `f38b1df47ec95ec96157667983b6c0fdd5a5a88a`
- Stored snapshot reports 193 unique heads and 3 duplicate-head groups. These are snapshot-derived, not a fresh live re-count.
- Inventory reconciliation is complete; content review of all 196 branches is not.

## Exact-path review results

### GIS / Digital Twin
- Main contains dispatcher-map HTML/JS, digital-twin-room HTML/JS, spatial migrations 073/074/075 and browser acceptance sources.
- `digital-twin-room.js` is byte-identical to the candidate.
- Main dispatcher map uses extracted viewport-query helpers; the older candidate inlines viewport bounds.
- Main dispatcher-map HTML documents foreground trail separation; the candidate's description differs.
- Main browser acceptance source is longer than the old candidate (205 vs 124 lines); main migration 075 is longer (289 vs 257 lines).
- Decision: KEEP_MAIN for source; PARTIAL for browser/RTL/tile-outage operational proof. No wholesale GIS branch import.

### Backup / DR
- The following candidate paths are byte-identical to main: `self-hosted-offhost-backup.js`, `self-hosted-backup-bundle.js`, watchdog script, systemd backup timer, paired-offhost workflow, and self-hosted-offhost-backup test.
- `offhost-backup-s3.js` differs (main 688 lines, candidate 669). Both contain object-lock, versioning, metadata/readback verification paths. The difference is not accepted as a candidate improvement without semantic review.
- Decision: KEEP_MAIN for identical paths; targeted review only for offhost S3 implementation; external provider object-lock/versioning and restore drill remain unproven.

### Contact Center / CRM
- Main and integration candidate are byte-identical for `postgres-contact-center-crm-acceptance.js`, the PostgreSQL acceptance workflow, and migration 076.
- Main and supervisor candidate have identical `contact-center-room.js` and `control-room-workspace-contract.test.js`; room HTML and CSS differ.
- The older supervisor branch migration 073 is not present on main; the integrated migration 076 is present and identical to its integration candidate. Do not import old migration 073.
- Decision: REVIEW_REQUIRED for HTML/CSS only; PSTN/telephony remains external.

### Webhooks
- Main and idempotency candidate are byte-identical for `webhook-idempotency.js`, migration 077 and `postgres-webhook-worker.test.js`.
- `postgres-webhook-worker.js` differs; `webhook-dlq-replay.js` exists on both main and candidate but differs.
- Decision: REVIEW_REQUIRED for worker/replay source deltas and SSRF tests; no wholesale import; live provider delivery is not proven.

### Security / Section 2
- `security/section-2-closure-2026-12-05` diverges substantially from main (118 ahead / 161 behind; 34 changed files in compare output).
- Candidate adds unique secret-canary, known-secret-redactor and admin-route RBAC/no-naked-pool tests, but also modifies many shared runtime/workflow files and proposes migration 081, which collides with main's existing migration 081. No wholesale import or migration import approved.
- Item 21/22/26 remain PARTIAL/PARTIAL/OPEN in the ledger. The 10/10 PostgreSQL 18 evidence remains bound to SHA `889a0ef8ddec0b212ca0261f3be9447e28b68c72`.

## Platform evidence on PR #758

- PR #758 is still Draft and not merged.
- Neon acceptance branch `br-muddy-pine-bbrexgxx` was checked: project `sweet-union-58466913`, parent `br-weathered-tree-bbha3dx4`, non-primary, non-default, unprotected, ready.
- The two workflow allowlists were amended to include this review branch so that the isolated Neon preview job can run. This only permits the acceptance workflow; it is not evidence that the run passed.
- Vercel API returned zero deployments for the reviewed SHA at the time of the check.
- No Production deployment, main write, branch deletion, or ledger item status promotion occurred.

## Ledger pointer

The JSON ledger pointer was rebound from `351f64ae1267060978e368a64e2d52f68d4a7379` to `db9733f2920045c506aede7aba14f0965c46ebba`. Counts and all item statuses were preserved:
- CLOSED 77
- PARTIAL 26
- OPEN 64
- BLOCKED 75

This is pointer reconciliation only, not a fresh item-by-item audit or commercial closure.

## Remaining scope

- Review all remaining branch families and all 196 branch diffs; 15 targeted branch comparisons have been performed in this pass.
- Review offhost S3 source delta and execute external provider object-lock/readback/restore drill.
- Review Contact Center room HTML/CSS and Webhook worker/replay deltas.
- Selectively port safe Section 2 candidates only after dependency review and isolated tests; do not import migration 081.
- Obtain same-SHA GitHub required checks, Vercel Preview deployment and Neon isolated acceptance before any closure claim.


## Additional platform-bound verification (2026-12-07)

- Created a dedicated Neon acceptance branch `pr758-b3f4dbd-20261207` (`br-broad-cell-bbvg9x3j`) in project `sweet-union-58466913`, parented to `br-weathered-tree-bbha3dx4`. The branch is ready, non-primary, non-default and unprotected.
- PR workflow run `47712901235` completed successfully, but its migration-apply, migration-hash, and HTTP acceptance steps were **skipped** because the reusable workflow gates those mutating steps to `workflow_dispatch`. The success is not a Neon migration/HTTP PASS.
- The workflow-edit attempt to change those gates was blocked by safety checks; no alternate route was used to bypass that protection. The Neon branch remains an unused, isolated acceptance branch pending a safe, explicitly dispatched run bound to the PR SHA.
- Vercel project `opscore-platform` exists as `prj_55IixPihXfnI6YSlkmTC0Vh0sV3J`, but Vercel reports no Git-linked project for this repository and no Preview deployment for the reviewed SHA. The project’s latest Production deployment is not evidence for the PR SHA and was not changed.
- GitHub checks on the current PR head remain in progress at the time of this update.


### Branch-head freshness limitation

The 196 branch **names** now match the live branch API, but only the two previously missing refs had their current head SHAs resolved during this repair. The other 194 `head_sha` values remain from the 2026-12-06 inventory snapshot. Therefore the 193 unique-head count and 3 duplicate groups are snapshot-derived, and a complete live SHA refresh for all 196 branches remains open. The inventory file explicitly records this limitation.

The JSON ledger is authoritative; the generated Markdown mirror still shows its older pointer and must be regenerated by the repository's ledger generator before it can be treated as synchronized.


### Mobile / Android branch sample

Compared five mobile/Android candidate branches with main. Main contains the native UX/auth components, dependency-resolution workflow, evidence chunking/sync policy modules, Android versioning, manifest verifier and signing init script. Sampled candidate files for BiometricUnlock, MissionRoom, dependency-resolution workflow, Android versioning, manifest verifier, signing init script, evidence-chunks and sync-access-policy are byte-identical to main. LoginGate and the Android commercial workflow differ and require focused semantic review. No wholesale import is justified. Signed Android artifact/device acceptance and iOS signing/device acceptance remain external/unverified.


## Final current-head check snapshot

Current PR #758 head before this final audit-note commit: `1528ec494f883c25079a02195acbbcd8c2da0150` (Draft, base `db9733f2920045c506aede7aba14f0965c46ebba`). GitHub runs were queued/pending: `47713491774`, `47713491768`, `47713491816`, `47713491961`, `47713491847`. The Neon reusable workflow run `47713491875` was cancelled before a job started. The earlier successful Neon run `47712901235` validated the shared branch `br-muddy-pine-bbrexgxx` and returned `DRY_RUN_PASS`, but migration application and HTTP acceptance were skipped. A dedicated Neon branch `br-broad-cell-bbvg9x3j` was created and the caller input was bound to it; no completed workflow run has yet proven migrations/HTTP acceptance on that branch. Vercel still has no linked Git repository or Preview deployment for this SHA.

The latest ledger JSON pointer is updated on this review branch; its generated Markdown mirror remains stale and should be regenerated with the repository's official generator. No item status was promoted.
