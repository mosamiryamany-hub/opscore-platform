# Batch 011 — Feature Parity Matrix

| Capability / candidate | Branches | Main comparison | Decision |
|---|---|---|---|
| Neon archived acceptance branch wake-up | 202 | Main has wake-up and state reporting, current Neon project/branch IDs and broader triggers | MAIN_STRONGER |
| Dispatcher map external assets opt-in | 203 | Regression test blob identical; main dispatcher map/server are newer and include additional trail behavior | MAIN_STRONGER |
| PostgreSQL WAL/PITR acceptance workflow | 213 | Main workflow adds concurrent pg_dump acceptance and more evidence assertions | MAIN_STRONGER |
| Third-party license attribution bundle | 214 | Generator and bundle exist on main; main regex is stricter and workflow is newer | MAIN_STRONGER |
| DAST baseline | 210 | Workflow blob identical to main; branch additions are docs only | DUPLICATE / DOCS_ONLY |
| Other branch changes | 201, 204–209, 211–212, 215–220 | Closure evidence, status reports, commercial documentation or ledger snapshots | DOCS_ONLY / HISTORICAL_ONLY |

**Result:** no feature classified UNIQUE_COMPLETE, UNIQUE_PARTIAL, or BRANCH_STRONGER.
