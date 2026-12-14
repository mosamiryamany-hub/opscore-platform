<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Batch 007 — Features not present on main

Five features have no counterpart on main. None of them is merged, closed, or declared ready.

## F7-003 — Self-hosted signed-context release readiness (branch 122)

* **File:** `backend/src/signed-context-readiness.js` — absent from main (`git cat-file -e main:…` = missing).
* **Tests:** `backend/test/signed-context-readiness.test.js` — executed on the branch worktree: **3 tests / 3 pass / 0 fail**.
* **Behaviour added:** a resolver that decides release readiness for `OPSC_RELEASE_PROOF_MODE=self-hosted` separately from the Vercel path, and refuses `OPSC_SIGNED_TENANT_CONTEXT_SELF_HOSTED_ENABLED` unless `OPSC_REQUIRE_SIGNED_TENANT_CONTEXT=true`.
* **Why it matters:** main has `OPSC_RELEASE_PROOF_MODE` in 5 files but no readiness resolver, so the self-hosted release decision is spread across call sites.
* **Residual risk:** the branch also edits `server.js` and `signed-tenant-context-policy.js`, both hot paths; only the focused unit test was run.

## F7-007 — PostgreSQL SSL configuration contract test (branch 124)

* **File:** `backend/test/postgres-ssl-config.test.js` — absent from main.
* **No test executed** in this batch (`UNVERIFIED`). The branch is 605 commits behind main, so the SSL contract it asserts may be obsolete.

## F7-008 — Buyer delivery status and security rotation blockers (branch 124)

* **Files:** `docs/buyer-delivery/TURNKEY_IMPLEMENTATION_STATUS_20261127.md`, `docs/buyer-delivery/SECURITY_ROTATION_BLOCKERS_20261127.md` — absent from main, which carries only `docs/buyer-delivery/PUBLIC_BRANDING_CONTRACT.md`.
* Documentation only. Values inside were **not** re-verified; treat as historical.

## F7-010 — Neon acceptance branch binding (branch 126)

* **Change:** an explicit `preview_branch` workflow input (default `br-muddy-pine-bbrexgxx`) so the acceptance migration/HTTP child workflow cannot pick a branch implicitly.
* **Evidence:** the literal `preview_branch` appears in **0** main files and **2** branch files.
* **Residual risk:** both edited workflows have moved 519 commits forward on main; a naive re-apply could drop later hardening.

## F7-013 — Candidate evidence storage isolation (branch 129)

* **File:** `backend/src/candidate-evidence-storage.js` — absent from main.
* **Tests:** executed on the branch worktree — **0 pass / 2 fail** (`AssertionError: expected true, actual false`; `TypeError` in the cleanup test).
* **Status:** unique, but **not promotable** until the failing assertion is fixed and rerun. Recorded as a defect, not a feature win.

## Also recorded but not counted as a feature

* Branch 122's `backend/.env.example` additions (`OPSC_SIGNED_TENANT_CONTEXT_SELF_HOSTED_ENABLED`) — configuration surface of F7-003/F7-004.
* Branch 124's `backend/test/backup_postgres_encrypted.test.js` — exists on main already.
