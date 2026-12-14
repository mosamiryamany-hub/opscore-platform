# Batch 009 — Tests and CI Status

Workflow runs below were queried for each exact full branch head SHA (pull_request event). `SUCCESS` means the named GitHub workflow concluded success, not that the feature is commercially accepted. `NONE` means no run was returned for that head.

| Branch | CI / workflow result |
|---:|---|
|161|OpsCore CI, CodeQL, Closure Security/Observability, Section 7, Vercel: SUCCESS|
|162|OpsCore CI, CodeQL, Closure Security/Observability, Section 7, Vercel: SUCCESS|
|163|No workflow run returned for exact head; branch report claims 4/4 focused unit tests, not independently rerun here.|
|164|OpsCore CI, Vercel, Closure Security/Observability, CodeQL: SUCCESS|
|165|Self-hosted paired backup B2, paired offhost acceptance, DR acceptance, OpsCore CI, S3-S5, Security, CodeQL: SUCCESS; Vercel: FAILURE|
|166|OpsCore CI, Vercel, Closure Security/Observability, CodeQL, Section 7: SUCCESS|
|167|Offhost S3 protocol, S3-S5, DR acceptance, OpsCore CI, Security, CodeQL: SUCCESS; Vercel: FAILURE|
|168|OpsCore CI, Vercel: SUCCESS|
|169|OpsCore CI: FAILURE (run 49013477221); CodeQL and Vercel: SUCCESS. Failed job: `digital-twin-postgres-18-postgis-acceptance / isolated-postgres-rls-and-http-acceptance`; failing step: `Run Team-1 PostgreSQL 18 acceptance regression tests`; failing subtest: `item15: backend terminated mid-bind leaves no row and no tenant state`, uncaught `Connection terminated unexpectedly` (`ERR_TEST_FAILURE`). The main `verify` job succeeded. This is not evidence of a ReDoS matcher test failure.|
|170|OpsCore CI, Vercel, Security, CodeQL: SUCCESS|
|171|OpsCore CI, Vercel: SUCCESS|
|172|OpsCore CI, Vercel, Closure Security/Observability, CodeQL, Section 7: SUCCESS|
|173|OpsCore CI, Vercel, Closure Security/Observability, CodeQL, Section 7: SUCCESS|
|174|Combined GIS/Contact Center PG18, OpsCore CI, S3-S5, Security, CodeQL, DR acceptance: SUCCESS; Vercel: FAILURE; apply-preview-migrations: SKIPPED|
|175|OpsCore CI, Closure Security/Observability, Section 7, CodeQL: SUCCESS; Vercel: FAILURE|
|176|OpsCore CI, Vercel: SUCCESS|
|177|No workflow run returned for exact head.|
|178|OpsCore CI, Vercel: SUCCESS|
|179|OpsCore CI, Vercel, Closure Security/Observability, CodeQL, S3-S5: SUCCESS|
|180|Same head and workflow evidence as 178; OpsCore CI, Vercel: SUCCESS|

Local test execution in this inspection environment: **not run**. No missing workflow is labelled green. Branch 169 CI failure is preserved with the exact failing acceptance subtest; passing independent workflows do not override it.
