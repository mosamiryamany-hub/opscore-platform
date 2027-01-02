# OpsCore — Direct Closure Execution Mandate
Date: 2027-01-02
Baseline: main @ fd9212690646e2cf85ef9c9d91b8d10324b3a43a
Status: EXECUTION REQUIRED — not an audit-only assignment

## Non-negotiable execution rules
1. Execute fixes on isolated branches and open/update focused PRs. Do not edit `main` directly.
2. Do not merge, deploy, change production configuration, apply production migrations, or mutate production data without a separate explicit owner authorization.
3. Do not report a task closed because a PR exists or CI is green. Closure requires the exact final SHA, required checks completed successfully, relevant runtime/browser/database evidence, and no unresolved acceptance condition.
4. Never use mocks, synthetic provider success, advisory allowlists, weakened tests, or skipped jobs as substitutes for real acceptance.
5. Every work item must end with one of: CLOSED (evidence linked), BLOCKED (specific external dependency + owner + next action), or NOT APPLICABLE (owner-approved scope decision). “Reviewed”, “implemented”, “queued”, and “CI green” are not closure states.
6. Preserve the separation between source-level tests, isolated PostgreSQL evidence, preview evidence, live production evidence, and physical-device/provider evidence.
7. Do not overwrite or rebase another team's branch. Coordinate by PR dependency and exact SHA.

## Current baseline facts
- Current main: `fd9212690646e2cf85ef9c9d91b8d10324b3a43a`.
- PR #1352 (mobile `ws` advisory fix) is open, not merged; head `eba76295c51c59d9b2080807137965a4a017c915`; Android/iOS and the listed PR checks passed. Do not merge it without owner approval. Its CI result does not establish signed store artifacts or physical-device acceptance.
- The production/main Android and iOS release lanes previously failed the mobile audit because vulnerable `ws` 7.x/8.x resolutions remained. Re-run against the exact current main after any authorized integration.
- Auth policy on main is deliberately password-only: `authProviderGate()` returns `local`; legacy `AUTH_MODE` is ignored. Do not attempt to reactivate OIDC by changing environment variables. Treat OIDC as out of release scope unless the owner issues a new product decision.
- PWA source registers `/sw.js`; API paths are network-only. A successful source check is not browser registration/offline proof.
- The production branch pointer and release certificate must be rebound to the final approved deployment SHA before any production-ready claim.

## Team 1 — ChatGPT: mobile, auth, release integrity
**Command: close the mobile and authentication release blockers, not merely inspect them.**
- Continue PR #1352 on its existing branch without merging. Verify lockfile resolution for every `ws` entry in full and production dependency trees; run clean `npm ci`, both audit modes, the fail-closed mobile gate, Android and iOS candidate validation on the final head. Preserve the three advisories as hard failures if present.
- Produce an explicit decision record for password-only auth. Until the owner changes scope, keep the hardcoded fail-closed policy and remove/retire stale OIDC requirements and contradictory deployment instructions from current-facing docs and buyer handoff. Do not revive OIDC code or alter auth policy based on assumptions.
- Validate PWA registration in Chromium at `/sw.js`, then offline navigation and proof that authenticated `/api/*` responses never enter Cache Storage. Attach browser logs and screenshots.
- Re-run signed tenant-context route coverage and a real two-tenant concurrent session test. Prove no cross-tenant reads/writes through actual authenticated requests, with exact tenant/session IDs redacted in public artifacts.
- Reconcile release provenance, SBOM, migration inventory, test-run evidence, and release certification to the exact candidate SHA. No stale evidence pointers.

**Close criteria:** mobile dependency gate + Android/iOS candidate gates pass on final SHA; auth scope docs agree with executable behavior; Chromium PWA tests pass; tenant concurrency evidence passes; provenance/evidence hashes match. Physical-device and store-signing evidence must remain BLOCKED until actual devices/credentials are available.

## Team 2 — Genspark: UI, accessibility, localization, map experience
**Command: finish the customer-facing surfaces and localization defects in code and browser evidence.**
- PR #1354: verify fallback registry loading in strict i18n audit; every fallback ID must exist in source, be unique, and be exempted only from the exact fallback checks. Unregistered keys and missing English source keys must still fail. Add positive and negative tests and regenerate manifests.
- PR #1355: validate dense Warehouse tables at all required viewport widths, both LTR and RTL, with keyboard navigation, focus, overflow and screenshots from real browser runs.
- PR #1356: reconcile MapTiler/i18n ID collisions against the merged source tree, normalize HTML entities before collision decisions, allocate unique IDs only for true semantic collisions, and update locale/fallback/manifest/coverage artifacts atomically.
- PR #1349 and #1348: reconcile locale inventory, dynamic visible strings, fallback counts, central language source and machine-translation notice. Resolve stale base SHAs and cross-PR collisions before proposing integration. Native translator review is a separate evidence gate; do not label source-English fallback as translated.
- PR #1343 / #1341: complete real authenticated API-backed flows for Portal, Warehouse, Storefront and Maps. Browser UI success alone is not proof of persisted business workflows. Verify map provider/geocoding/routing dependencies and tenant isolation.
- Remove or supersede duplicate/contradictory i18n PRs only after comparing their exact diffs and documenting the canonical replacement. Never merge colliding ID maps independently.

**Close criteria:** strict i18n audit has zero unregistered/duplicate IDs; locale/fallback manifests are reproducible; required pages pass browser/accessibility/RTL/responsive tests; authenticated API+DB workflows pass; map data/provider behavior is evidenced. Human translation and external provider credentials remain explicitly BLOCKED where unavailable.

## Team 3 — Base44: email, newsletter, outreach and provider delivery
**Command: make delivery safe, consent-based, idempotent and demonstrably real.**
- Reconcile PR #1345 → #1346 → #1353 as a single dependency chain. Resolve divergence between #1345 and #1346 before rebuilding downstream #1353 on the corrected base. Do not merge #1344 independently where it overlaps Gmail adapter/config/server/tests.
- Enforce approved-content gating, recipient consent/double opt-in, suppression, campaign-scoped claims, lease expiry/retry, idempotency, bounded retries, DLQ and audit trails. Test concurrent workers against real PostgreSQL, not only in-memory concurrency.
- Gmail: verify OAuth consent, refresh-token handling, MIME/header preservation including List-Unsubscribe, injection rejection, and real inbox delivery with a connected test mailbox. Do not claim delivery based on mocked HTTPS or unit tests.
- Resend/outreach (#1332 and #1338): prove consent capture, confirmation, suppression and unsubscribe flows; provider delivery evidence must be real and credentials must remain secret.
- Ensure owner approval is required before any bulk or external campaign send. No unsolicited scraping, fabricated recipients, or automated posting that violates provider terms.

**Close criteria:** exact final PR chain passes tests; concurrency/idempotency/DLQ evidence passes on PostgreSQL; real provider delivery and unsubscribe evidence is attached where credentials are available; otherwise provider integration is BLOCKED with the exact credential/consent dependency.

## Team 4 — Manus: infrastructure, data, recovery, self-hosting and operations
**Command: close the infrastructure acceptance gaps using disposable/preview environments first.**
- Complete self-hosted clean install, upgrade/reinstall preservation, backup/restore, object-storage upload/download/ACL/backup restore, and documented RPO/RTO with repeatable evidence.
- Validate Neon PITR historical branch restore and isolated Preview migrations only in authorized disposable branches. Do not touch production branch or apply production migrations.
- Prove observability with correlated logs, metrics, traces, actionable alerts and a fault-injection run; a workflow named “observability” is not sufficient without runtime evidence.
- Validate demo isolation and wipe safety using the stated multi-tenant/technician/work-order scenario. Ensure no demo fixture or synthetic data contaminates production.
- Review mapping stack operational dependencies (tiles, geocoding, routing/ETA), backup, rate limits, licensing and cost. Report real cost assumptions, not “zero cost”.
- Resolve PR #1347's ephemeral-port test failure root cause. The current branch now allows `PORT=0` only for the HTTP listener while all other positive integer config remains strict; rerun the full acceptance matrix on the new head. The previous failure was `INVALID_CONFIG_PORT`, not a remaining random-port collision.
- Investigate stale/behind PR bases and old open PRs. Classify each as active, superseded, obsolete, or blocked; do not leave conflicting drafts presented as release-ready.

**Close criteria:** clean install/upgrade and restore pass; PITR/Preview evidence is real and exact; storage permissions and recovery pass; observability runtime fault evidence passes; demo isolation passes; all infrastructure claims have environment and SHA provenance.

## Cross-team integration and exact dependency order
1. Fix and validate isolated branch defects first: #1347 port-zero config/test; #1354 strict fallback audit; #1356 canonical ID collision; #1355 responsive table; #1352 mobile ws.
2. Reconcile dependent stacks: #1341 + #1356 map/i18n; #1343 + #1354 + #1355 portal/warehouse/storefront; #1345 → #1346 → #1353 email chain; #1348/#1349 against the canonical locale source.
3. Run all required checks on each final head and refresh stale base pointers. A green check from an older SHA is not accepted.
4. Produce one release evidence index listing every gate, final SHA, run URL, artifacts, environment, timestamp, result and owner.
5. Request owner approval for any merge to main. Only after approved merges may a production release be separately proposed; deployment remains unauthorized by this mandate.

## Immediate blockers that must not be hidden
- No owner decision has authorized OIDC reactivation. Current policy is password-only.
- No physical Android/iOS device evidence or store-signing proof is established by CI.
- Live tenant concurrency, browser PWA offline behavior, external Gmail/Resend delivery, production PITR and production storage recovery require real environment evidence.
- PRs with green CI remain unmerged and are not part of main until separately approved.
- Historical or stale evidence must be rebound to the exact candidate and deployment SHA.

## Reporting format (mandatory)
For every assigned item, report:
- Item / PR / branch / exact head SHA
- Root cause
- Code or configuration change actually made
- Commands/workflows executed and exact run IDs
- Test totals: pass / fail / skipped
- Runtime environment and whether evidence is real, isolated, preview, or production
- Remaining dependency, named owner and next executable action
- Final state: CLOSED / BLOCKED / NOT APPLICABLE

Do not return an audit-only summary. Make the smallest root-cause code change, add regression coverage, run the relevant acceptance suite, and continue until every item is CLOSED or has a concrete external blocker. Never call a skipped or unavailable test a pass.
