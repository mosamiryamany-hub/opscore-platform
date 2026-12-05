# Team5 ledger rebind — CLOSED-IN-REPO vs EXTERNAL

| Class | Meaning |
|-------|---------|
| CLOSED-IN-REPO | Code, workflow contracts, docs, and/or sanitized live API snapshot are on `main` |
| OPERATIONAL | Requires current production domain/commit binding or live Neon org inventory |
| COMMERCIAL / EXTERNAL | Buyer site, hardware, independent human review, store signing |

Item 241: independent on-disk verifier exists (`scripts/verify-buyer-evidence-package.js`). Full commercial chain still needs buyer-controlled HMAC key custody and retained CI artifacts.

Live evidence collector is exercised in `.github/workflows/team5-live-platform-evidence.yml` on path changes / dispatch (GitHub token for rulesets).
