<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Batch 007 — Security, licensing and accessibility

## Accessibility — branch 125

| Check | Finding | Evidence |
|---|---|---|
| Violations addressed | command palette changed from `role="listbox"` to `<nav aria-label="Command navigation">`; rows no longer `role="option"` | diff hunk on `fabric-core.js` |
| Room names derived from visible content | commits `962685ee`, `34419977`, `50fa767c` | branch report §1 |
| Policy test | `backend/test/ui-browser-accessibility-policy.test.js` — present on main; executed on branch: **5/5 pass** | E-18 |
| Files touched | `contact-center.html`, `control-rooms.html`, `verify/database.html`, `fabric-core.js`, `ui-browser-audit.js` | branch report §2 |
| Automated audit vs real device testing | Only the policy test was executed. **No browser, no axe run, no real screen reader, no device matrix** was performed in this batch. Nothing here should be read as an accessibility certification. | — |

Verdict: **F7-009 FULLY_ON_MAIN**. Main has the same markup and the same test; nothing to harvest. The certification question (WCAG-level, real devices) remains open and is **not** answered by this branch.

## ReDoS + licensing — branch 127

| Check | Finding | Evidence |
|---|---|---|
| Vulnerable pattern | `/^(licen[cs]e|…)([-._][a-z0-9.\-]+)*(\.[a-z]+)?$/i` — nested quantifier over a class containing `.` and `-` | diff hunk (removed line) |
| Replacement | `/^(?:licen[cs]e|copying|unlicense|copyright|notice)(?:[-._][a-z0-9]+)*(?:\.[a-z]+)?$/i` — non-capturing groups, class no longer contains `.` | diff hunk (added line) |
| Regression corpus | `scripts/__tests__/license-file-pattern.test.mjs` — **on main and referenced by main**; executed on branch: 5/5 pass | E-09, E-19 |
| B2 versioning recording | workflow records Versioning/Object Lock **as read**, not as assumed | `opsc-b2-credentials-acceptance.yml` diff |
| Provider-capability honesty | the branch does not claim Object Lock is enabled; it records what the API returns | — |
| CodeQL linkage | this is the matcher behind the earlier `js/redos` alert; the fix is on main | E-07 |

Verdict: **F7-011 FULLY_ON_MAIN**. The security fix shipped; the branch is a duplicate.

## Bootstrap and runtime role separation — branch 128

| Check | Finding | Evidence |
|---|---|---|
| Diff | 52 commits, 24 files, +630 / **-953** | E-06 |
| Content on main | 1 of 40 sampled lines | E-07 |
| Files on main | `bootstrap-policy.js`, `bootstrap-security-policy.test.js`, `server.js` all exist — in a rewritten form, 1254 commits later | E-03 |
| Verdict | **UNVERIFIED** — cannot claim the branch is stronger, cannot claim main supersedes it, without replaying its tests on a current base | — |

## Access-control observations relevant to this batch

* No branch in 121–140 contains a credential. The only secret-shaped path encountered was `backend/.env.example` (122, 124), which is a template.
* Branch 121 rewrites release hash manifests (`RELEASE_*_SHA256SUMS.txt`, `SALES_PACKAGE_MANIFEST.json`). These are integrity claims about artifacts; refreshing them from a stale base would republish wrong hashes. Flagged in `DEPENDENCIES_AND_RISKS.md` §3.6.
