# Branch Harvest Report 017 — chore/main-hygiene-deep-clean-20261214

- Branch head / PR #1034 head: `66503aeae7702ee18f3d5bcbdb3f941cbb957352`
- Main comparison SHA: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Merge base: `b24735835356440aefc693f770eb1feceed397b1`
- Compare: 4 ahead / 4 behind; 27 changed paths.
- PR #1034: merged at `a12941a2b7d069f9de8f760b95451c0c6367e801`.
- Whole-branch disposition: `MAIN_STRONGER` with specific deletion caveats.

## 1. Changed path groups

1. `.gitignore` — explicitly keeps logs/raw evidence trackable; identical to current main (blob `0c1a2b7738a89906c2da7270b24c78fdde50993c`).
2. Nine root status snapshots updated with a SUPERSEDED banner pointing to the 242-item ledger and release report. All nine checked blobs are identical to current main.
3. `docs/architecture/MAIN_TREE_HYGIENE_2026-12-14.md` — identical to current main (blob `0004c9cb29bac1f172ac8ee8311ff7bf49e66b23`).
4. `mobile/docs/ARCHITECTURE.md` — identical to current main (blob `e595ce5dd1722e134704a24db83bedb1b6ffcf1c`).
5. `mobile/scripts/verify-mobile.js` — identical to current main (blob `442f5cbd1c681ac4618ce762c7cd157dae6fb078`); it verifies the integrated `POST /api/v1/auth/mobile-login` route rather than requiring a patch file.
6. Fifteen zero-byte raw harness residuals were removed by the merged PR, according to its body.
7. `mobile/backend-patch/README.md` and `server.mobile-login.diff` were removed by the PR after verifying the route was integrated.

No new product feature, API route or SQL migration is created by this branch.

## 2. Main comparison and caveat

The current main contains the same .gitignore, root status banners, hygiene report, mobile architecture and mobile verification script.

However, current main now also contains the historical reference files `mobile/backend-patch/README.md` (1,207 bytes) and `mobile/backend-patch/server.mobile-login.diff` (852 bytes), plus at least one zero-byte raw evidence file `docs/closure/team-1/blocked-50-81/raw/faults/item64-retry.txt`. These paths were absent from the branch after its cleanup. Therefore the branch's deletion subset is not the current main state; later main history retained/reintroduced these paths. Do not treat the PR's cleanup as authority to delete the current-main copies or to prune other raw evidence without fresh inspection.

The README itself says the mobile login route is integrated and the diff is retained only as audit/reference material. Main's verification script checks the actual backend route, so the obsolete patch is not a required build step.

## 3. PR and CI evidence

PR #1034 merged. PR-head runs:
- CodeQL `49276121032`: success.
- Section 7 Mobile Residual Acceptance `49276121279`: success.
- Closure Security and Observability `49276120935`: success.
- Team 3 mobile/deployment acceptance `49276120974`: success.
- OpsCore CI `49276121508`: success.
- Vercel deploy `49276121334`: success.
- Android Preview APK `49276121179`: success.
- Android Commercial Release `49276121240`: success.

These are PR-head workflow results, not proof of every device, owner-signing or commercial acceptance. The PR itself says this is a hygiene pass, not a full line-by-line certification.

## 4. Decision

- Superseded root banners, mobile architecture, verification script and hygiene documentation: `DUPLICATE` / already on main.
- Main's integrated mobile-login endpoint and verifier are stronger than a manually applied patch.
- Historical patch and raw evidence deletions: do not repeat; current main retains/reintroduced some of these artifacts, and every path must be checked before any new cleanup.
- No feature needs porting.
- Branch deletion: candidate after final dependency sweep; preserve PR #1034 and its merge commit provenance. Do not use this report to delete current-main evidence files.
- No ledger change, product source change or branch deletion was performed.

## 5. Evidence

- [Branch](https://github.com/mosamiryamany-hub/opscore-platform/tree/chore/main-hygiene-deep-clean-20261214)
- [PR #1034](https://github.com/mosamiryamany-hub/opscore-platform/pull/1034)
- [Merge commit](https://github.com/mosamiryamany-hub/opscore-platform/commit/a12941a2b7d069f9de8f760b95451c0c6367e801)
- [Current main mobile verifier](https://github.com/mosamiryamany-hub/opscore-platform/blob/7124c7992e77a95e8ee3d20df51f1be61e7bd766/mobile/scripts/verify-mobile.js)
- [Current main hygiene record](https://github.com/mosamiryamany-hub/opscore-platform/blob/7124c7992e77a95e8ee3d20df51f1be61e7bd766/docs/architecture/MAIN_TREE_HYGIENE_2026-12-14.md)
