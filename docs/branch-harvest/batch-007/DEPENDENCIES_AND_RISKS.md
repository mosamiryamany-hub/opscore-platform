<!-- Batch 007 — documentation only. Generated from git objects; no product change. -->
# Batch 007 — Dependencies and risks

## 1. Dependency graph inside the batch

```
122 (readiness resolver) ──► 122 (gate wiring)      same branch, sequential
124 ──► re-adds backend/scripts/backup-postgres-encrypted.js
            └─ conflicts with 121's evolution of the same file on main
126 ──► edits digital-twin-postgres-live.yml + vercel-deploy.yml
            └─ same workflows later edited by 130/131
133 ──► 134 ──► 135                                 ledger pointer chain
137 ─┬─► 138 ─┬─► 139 ─┬─► 140                       one closure pass, four slices
     └─── migration 087 (already on main)
136 ──► webhook-verify.js (already on main) + ledger edits
```

## 2. External dependencies observed

| Dependency | Where | Consequence |
|---|---|---|
| PostgreSQL 18 + PostGIS + pgvector | 121 (restore proof), 137 (indexes) | neither can be validated here; no Docker, no PG18 in this environment |
| Neon acceptance branch | 126, 131 | branch names are environment facts (`br-muddy-pine-bbrexgxx`); a stale name silently targets nothing |
| Backblaze B2 Object Lock / Versioning | 127 | capability is provider-side; the workflow change only reads it |
| Vercel deployment contract | 126 | `vercel-deploy.yml` is the same file that gates production deploys |
| `UNIFIED_CLOSURE_LEDGER_242.json` | 7 branches | single shared artifact; any merge rewrites the whole closure record |

## 3. Risks, ordered

1. **Ledger corruption (highest).** Seven branches rewrite the ledger; all seven are behind main (worst case CLOSED 77 vs 234). Merging any of them replaces a 242-item record with a stale one. None should ever be merged for its ledger content.
2. **Destructive re-add.** 124 adds `backend/scripts/backup-postgres-encrypted.js` as a new file; main has its own evolved copy. A naive merge would delete main's improvements.
3. **Hot-path edits on stale bases.** 122 (`server.js`, `signed-tenant-context-policy.js`), 128 (`bootstrap-policy.js`) and 129 (`store.js`) touch request-path files while 1–1254 commits behind.
4. **Workflow drift.** 126, 130 and 131 all edit CI/workflow files that main has since hardened; a re-apply can silently drop later guards (branch binding, explicit approval, merge-base ref).
5. **Failing test on the only interesting storage feature.** F7-013 (129) fails 2/2 on its own head. Treating it as a win would be exactly the "assume green" error this harvest is meant to avoid.
6. **Mass-refreshed manifests (121).** 11 of 13 files are hash/manifest refreshes. They look like a feature; they are a side effect.
7. **Provider-capability claims (127).** Versioning/Object Lock are provider state; the branch records them, main has the recording. No claim about actual lock status was made or verified here.
8. **No CI read for 19 of 20 branches.** Only five tests were executed at all. CI status per branch head is `UNVERIFIED` throughout, and no branch was called green.

## 4. Access and safety constraints honoured

* No write to `main`; `main` SHA re-verified after the push.
* No merge, no cherry-pick, no rebase, no branch deletion, no PR.
* `docs/baseline/closure/UNIFIED_CLOSURE_LEDGER_242.json` untouched — ledger values were only **read**.
* No production, Neon, Vercel or B2 mutation of any kind.
