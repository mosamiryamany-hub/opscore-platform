# Boundary: acceptance checklists vs executed E2E (items 233–234)

| Artifact | What it is | What it is not |
|----------|------------|----------------|
| `docs/ops/BUYER_ACCEPTANCE_CHECKLIST.md` | Operator checklist rows | Proof that a buyer site completed the row |
| Self-hosted Docker acceptance CI | Executed install/backup/restore on GitHub runners | Buyer VPS acceptance |
| `backend/test/*` node tests | Engineering unit/integration | Device hardware matrix |
| Production deploy workflow | Authorization + contract gates | A completed commercial UAT transcript |

**Rule:** never mark item 234 (core business flows E2E) CLOSED solely because a checklist file exists. CLOSED requires a dated run transcript (or CI run URL) for the specific commit under test.
