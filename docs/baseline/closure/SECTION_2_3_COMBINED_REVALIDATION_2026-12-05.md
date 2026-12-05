# Combined closure revalidation — Sections 2 and 3
Date: 2026-12-05
Repository: mosamiryamany-hub/opscore-platform
Working branch: security/section-2-closure-2026-12-05
PR: #688 (Draft; no merge or production deployment)

## Scope and verified baseline

This file joins execution tracking only. It does not combine or transfer closure credit between sections.

### Section 2 — security, items 13–35

Last committed branch ledger: **16 CLOSED / 7 PARTIAL / 0 OPEN / 0 BLOCKED** (23 items).
The 7 partial items remain #13, #17, #19, #27, #28, #29 and #34. They are not promoted by source edits or older CI runs.

Current branch source-level improvements:
- #17 adapter path: transaction begins before signed assertion creation; assertion binds backend PID and transaction ID; tenant and signed-context GUCs are transaction-local; release commits, clears legacy residue, resets and checks session state, and destroys on cleanup failure.
- #19 pg-database.js: the sole direct pool.query is the ping() health probe; tenant exec/run/get/all require the active tenant-bound client. The inventory test explicitly classifies pg-sync-worker.js.
- Worker cleanup uses rollback for open transactions, RESET ALL, and destroys on reset failure.

These source changes do not yet close #17 or #19. In particular, pg-sync-worker.js still accepts a bindSignedSessionContext compatibility path that can bind with isLocal=false when no transaction is active. All callers and the compatibility contract must be mapped and migrated or explicitly proven non-tenant before #17 can close.

### Section 3 — database and migration integrity, items 36–49

The main register docs/baseline/closure/SECTION_3_STATUS_2026-12-05.md records **14/14 CLOSED** with no PARTIAL, BLOCKED or deferred item. No outstanding Section 3 item is currently listed to add to the open queue.

Independent spot-checks:
- Run 47506890759: isolated PostgreSQL 18 acceptance job completed SUCCESS, including clean migration application, fault-injected DDL/ledger rollback, constraints, real deadlock, tenant worker and HTTP/PostGIS acceptance. Preview Neon and production PITR jobs were SKIPPED and are not counted.
- Run 47514788410, at main SHA b3419cd4ad85de49cb05e818ff0bbc8e01cf73cc: the read-only production migration parity step completed SUCCESS and measured PostgreSQL 18.7, PostGIS 3.6.4, pgvector 0.8.6, 79/79 migrations, zero pending, 140 public tables and 137 RLS tables; migration tip was 080_sync_events_technician_trail.sql. The overall workflow failed only at its evidence-commit push because the main ruleset required three status checks. No artifact was created by that run; the immutable job log contains the successful measurement. This is not a workflow-level PASS.

## Fresh-CI failure analysis

The last observed Section 2 run on commit 833f328a44273273f42492c615689c5b3415d8d4 is historical, not current-head evidence:
- OpsCore CI failed because the #19 inventory test's allowlist omitted the already enumerated pg-sync-worker.js callsite. The current branch test now includes that explicit classification; fresh CI must confirm it.
- Vercel/deploy-bound PostgreSQL acceptance failed because the HTTP acceptance process attempted to listen on an already occupied loopback port (EADDRINUSE). This is a test-harness collision, not evidence of a production outage. The port-allocation correction must be exercised on the current head.
- The disposable PostgreSQL acceptance job in OpsCore CI passed on that old head; it does not validate the newer transaction-bound adapter commit.

The current branch is diverged from main: **117 commits ahead / 16 behind**, merge base 4fa436f89406c04816bd1d615b4a73262f057e25. No blind merge or force update is permitted.

## Migration 081 production boundary

The security branch contains 081_revoke_public_execute_on_app_functions.sql; the measured production database remains at migration 080. Do not apply 081 to production as an isolated migration. First prove the exact application revision, all dependent function call paths, owner/default ACL behavior, rollback/restore procedure and post-migration acceptance on an isolated clone. Then run a separately approved, controlled production change with a verified recovery path. This document does not authorize production mutation.

## Remaining closure sequence

1. Reconcile the 16-commit main divergence without discarding security work; review every conflict and re-run source inventory.
2. Obtain fresh required checks on one exact reconciled head. Do not reuse the red 833f run or historical green artifacts as current-head evidence.
3. Close #17 only after the worker compatibility path and every remaining session-context consumer are transaction-bound or proven non-tenant, then pass PostgreSQL 18 pool reuse, rollback, crash-after-bind and forged/stale assertion tests.
4. Close #19 only after a fresh inventory gate passes and every remaining direct pool use is classified and justified.
5. Close #13 with live Tenant A/B isolation across files, GIS, notification fanout, worker, DLQ and background tasks.
6. Close #27/#28 with full adversarial HTTP and browser-executed SQLi/privilege escalation, XSS/CSRF, expiry and revocation evidence.
7. Close #29 only with a controlled cross-deployment overlap/rollback/soak drill; no production key is read or rotated during this work.
8. Close #34 with secret-read denial, fail-closed deploy rejection and commit/run/deployment audit binding. No second-human-review claim is made.
9. Re-run the Section 3 migration-parity evidence workflow after the final reconciled main revision; fix evidence publication under branch protection without bypassing required checks.

## Safety boundary

No main mutation, PR merge, production migration, production secret read/rotation, production deployment, or PR #667 modification is performed by this closure work. A section is closed only when the exact final commit has reproducible test/runtime evidence and its acceptance criteria are met.
