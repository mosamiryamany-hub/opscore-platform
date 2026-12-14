# Branch 169 — fix/b2-acceptance-versioning-and-licenses-redos-20261212

- **Live head:** `d9bc8a05edc4b272ce5fd074865a62649963632e` (inventory prefix matches)
- **Main:** `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- **Ahead/behind:** 2 / 64; **merge base:** `a79ece461d48fb8a826a882cc700975bc14d99a6`
- **Files (3):** `.github/workflows/opsc-b2-credentials-acceptance.yml`; `scripts/__tests__/license-file-pattern.test.mjs`; `scripts/generate-third-party-licenses.js`.

## Finding

The production license generator is unchanged in behavior at the compared tip; the substantive addition is a test-only ReDoS regression corpus adjustment. The branch's OpsCore CI run failed, while CodeQL and Vercel succeeded. A passing CI status must not be inferred from the latter two checks.

**Classification:** `BRANCH_UNIQUE_NOT_ON_MAIN` (test-only) + `NEEDS_RUNTIME_VALIDATION`; CI failure retained.

**Local tests:** not run in this inspection. Inspect the failing OpsCore CI job and run the focused test before considering this regression test reusable. No production runtime feature is added.
