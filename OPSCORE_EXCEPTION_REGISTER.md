# OPSCORE EXCEPTION REGISTER
Generated: 2026-12-10T21:08:52+00:00

| # | Exception | Blocks | External dependency |
|---|---|---|---|
| E1 | No PostgreSQL 18 instance reachable in this environment | items 14,15,26,38,40,44,45,49 | DATABASE_URL / Neon prod |
| E2 | No physical device / keystore | mobile + Android release items | device farm + release signing key |
| E3 | Production destructive ops require separate approval | PITR / backup restore | human approval |
| E4 | Branch protection: `protect-main` active; `Ops core` **disabled** | all merges | ruleset re-enable decision |
| E5 | 5 of 9 governance files were absent from main | closure reporting | this change creates them |
