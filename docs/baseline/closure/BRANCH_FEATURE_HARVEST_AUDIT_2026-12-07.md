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
- Fresh live re-count from the 196 GitHub feature-branch refs: 193 unique heads and 3 duplicate-head groups; one branch head changed since the prior inventory snapshot.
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
- Candidate adds unique secret-canary, known-secret-redactor and admin-route RBAC/no-naked-pool tests, but also modifies many shared runtime/workflow files and proposes migration 081. Direct checks show 081 is absent from main; main contains migrations 082 and 084 instead. Do not import 081 until migration ordering and privilege equivalence against 082/084 are proven. No wholesale import or migration import approved.
- Item 21/22/26 remain PARTIAL/PARTIAL/OPEN in the ledger. The 10/10 PostgreSQL 18 evidence remains bound to SHA `889a0ef8ddec0b212ca0261f3be9447e28b68c72`.

## Platform evidence on PR #758

- PR #758 is still Draft and not merged.
- Dedicated Neon acceptance branch `br-broad-cell-bbvg9x3j` was checked: project `sweet-union-58466913`, parent `br-weathered-tree-bbha3dx4`, non-primary, non-default, unprotected, ready. Its actual read-write endpoint is `ep-icy-bird-bbhb40xz.c-15.us-east-1.aws.neon.tech`; the old Vercel Development connection URIs still point to the older branch `br-muddy-pine-bbrexgxx` / endpoint `ep-green-frog-bbyayuh5.c-15.us-east-1.aws.neon.tech`.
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

- 196 GitHub merge-base compare API calls are complete for discovery; this is not a direct full-tree diff. 18 exact file/blob pairs have been checked across GIS, CRM, Webhooks, Backup, Mobile and Branding. Semantic review of all 196 branches remains incomplete.
- Review offhost S3 source delta and execute external provider object-lock/readback/restore drill.
- Review Contact Center room HTML/CSS and Webhook worker/replay deltas.
- Selectively port safe Section 2 candidates only after dependency review and isolated tests; do not import migration 081.
- Obtain same-SHA GitHub required checks, Vercel Preview deployment and Neon isolated acceptance before any closure claim.


## Additional platform-bound verification (2026-12-07)

- Created a dedicated Neon acceptance branch `pr758-b3f4dbd-20261207` (`br-broad-cell-bbvg9x3j`) in project `sweet-union-58466913`, parented to `br-weathered-tree-bbha3dx4`. The branch is ready, non-primary, non-default and unprotected.
- PR workflow run `47712901235` completed successfully, but its migration-apply, migration-hash, and HTTP acceptance steps were **skipped** because the reusable workflow gates those mutating steps to `workflow_dispatch`. The success is not a Neon migration/HTTP PASS.
- The prior PR run `47713583340` failed because the migration runner statically pinned the old Neon branch ID. The review branch now removes that static pin, verifies the endpoint against the Neon API, resolves the selected branch's actual read-write endpoint, and rebinds the three Vercel Development connection URIs in-memory to that branch endpoint. No Vercel secret was changed. The later run `47715756176` was cancelled before any job started; migration application and HTTP acceptance remain unproven.
- Vercel project `opscore-platform` exists as `prj_55IixPihXfnI6YSlkmTC0Vh0sV3J`; the team has no Git-linked projects, and no project settings were changed. A direct GitHub-source deployment was created for PR head `1706cb6752ff3d936745845777a35952274e0210`: `dpl_6oBpeMVma81EyCzL8JSFxRUf96XD`, URL `opscore-platform-n9cd50z0m-fiber-nexus.vercel.app`, state `READY`. Build logs confirm the exact branch and SHA were cloned and the build/deployment completed. No Production deployment was created.
- GitHub checks on the current PR head remain in progress at the time of this update.


### Branch-head freshness limitation

The 196 branch names and current `head_sha` values were all refreshed directly from the live GitHub branches API. Exactly one head changed versus the previous snapshot. The live recount is 193 unique heads and 3 duplicate-head groups. Branch-head freshness is complete; direct full-tree comparison and semantic review of all branch content remain open.

The JSON ledger is authoritative; the generated Markdown mirror still shows its older pointer and must be regenerated by the repository's ledger generator before it can be treated as synchronized.


### Mobile / Android branch sample

Compared five mobile/Android candidate branches with main. Main contains the native UX/auth components, dependency-resolution workflow, evidence chunking/sync policy modules, Android versioning, manifest verifier and signing init script. Sampled candidate files for BiometricUnlock, MissionRoom, dependency-resolution workflow, Android versioning, manifest verifier, signing init script, evidence-chunks and sync-access-policy are byte-identical to main. LoginGate and the Android commercial workflow differ and require focused semantic review. No wholesale import is justified. Signed Android artifact/device acceptance and iOS signing/device acceptance remain external/unverified.


## Final current-head check snapshot

Current PR #758 head at this audit-note update: `1706cb6752ff3d936745845777a35952274e0210` (Draft, base `db9733f2920045c506aede7aba14f0965c46ebba`). The GitHub `apply-preview-migrations` run `47715756176` was cancelled before a job started; OpsCore CI and other checks were still in progress/queued at the last poll. The previous Neon run `47713583340` failed on the static branch-ID mismatch; no migration apply or HTTP acceptance passed. The branch now uses API-bound endpoint identity and dynamic endpoint resolution, but requires a fresh run. Vercel Preview `dpl_6oBpeMVma81EyCzL8JSFxRUf96XD` is READY for this exact SHA; this does not establish database or HTTP acceptance.

The latest ledger JSON pointer is updated on this review branch; its generated Markdown mirror remains stale and should be regenerated with the repository's official generator. No item status was promoted.

## Exact live branch and blob reconciliation — 2026-12-07

- Refreshed all 196 feature branch SHAs from GitHub; 1 head changed, 193 unique heads and 3 duplicate-head groups were re-counted live.
- Completed 196 GitHub merge-base comparison API calls. Important limitation: base...head is merge-base discovery metadata, not a direct complete tree comparison. It is not reported as 196 full semantic file reviews.
- Completed 18 exact blob/path checks. GIS: migration 074 identical, map JS/browser acceptance/075 differ. CRM: supervisor branch contains legacy 073 while main contains 076; 073 must not replace 076; room HTML/CSS differ, room JS identical. Webhooks: migration 077, worker test and idempotency helper identical; worker and DLQ replay differ. Backup S3 script differs. Mobile App and package manifest differ. Branding config differs and candidate-only browser branding script requires route/cache review. Migration 084 from fix/734 is byte-identical to main.
- Main does not contain migration 081; it contains 082 and 084. Do not import 081 until the sequence and semantic equivalence are proven.
- Item states remain 21 PARTIAL, 22 PARTIAL, 26 OPEN, 33 OPEN; ledger totals remain 77/26/64/75.
- The review branch changed the Neon identity check from a static branch ID to Neon API verification and dynamic endpoint binding. The new branch endpoint and source URI mapping are documented in the JSON matrix.
- Vercel Preview for SHA 1706cb6 is READY. The next PR head after this audit update will require its own Preview deployment if any further commit is made.

## Neon workflow contract correction — 2026-12-07

- The first API-bound endpoint patch left two downstream HTTP acceptance host assertions pinned to the old endpoint. Corrected both acceptance and cleanup host variables to consume the endpoint resolved from the selected Neon branch API response.
- Updated the preview workflow guard test to assert Neon API endpoint resolution, in-memory connection URI rebinding, API-verified migration identity, and dynamic HTTP/cleanup host binding; removed assertions for the obsolete static identity pin.
- Updated the migration runner's API identity test fixture to use the actual read-write endpoint ID/host for branch br-broad-cell-bbvg9x3j.
- This is a workflow/test correction only. No migration application, HTTP acceptance, Vercel secret mutation, merge, or Production action has occurred.
