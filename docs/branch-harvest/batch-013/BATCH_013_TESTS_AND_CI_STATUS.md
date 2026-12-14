# Batch 013 — Tests and CI Status

Main comparison baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`.

| Branch | Workflow / run | Result | What it proves / does not prove |
|---|---|---|---|
| 245 | 43416603958 OpsCore CI; 43416603947 Digital Twin PG18; 43416603997 Vercel | SUCCESS / SUCCESS / SUCCESS | Exact-head CI only; no production OIDC exchange or endpoint telemetry |
| 246 | No branch-specific Actions runs returned | NOT VERIFIED | Raw branch evidence exists, but no branch Actions execution verified |
| 247 | 48737664514 Closure Security; 48737664465 DR; 48737664632 CodeQL | SUCCESS / SUCCESS / SUCCESS | Tests may skip without OPSC_T1_PG_URL; not proof every real-PG test executed |
| 248 | 48740436743 DR; 48740436649 CodeQL; 48740436674 preview migrations | SUCCESS / SUCCESS / SKIPPED | Preview migration was not applied by that run; no production apply claim |
| 249 | 48671652806 S3-S5 PG18/self-hosted; 48671652761 OpsCore CI; 48671652975 Vercel | SUCCESS / SUCCESS / SUCCESS | Does not prove external buyer/demo sign-off |
| 250 | 48745930346 Vercel; 48745930259 CodeQL; 48745930274 Closure Security | SUCCESS / SUCCESS / SUCCESS | CI success with no path-level diff; not legal rights-holder approval |
| 251 | 49041837002 Closure Security; 49041836991 CodeQL; 49041836997 DR | SUCCESS / SUCCESS / SUCCESS | No tenant-B browser evidence confirmed |
| 252 | Main archive workflow #48989812886 | SUCCESS | Exact main evidence package records item 53 invalid archive rejected by real PG18 pg_restore and item 54 empty custom archive restored; main workflow adds concurrent-dump path trigger. Branch general CI is secondary; branch capability is integrated. |
| 253 | 48624194794 Closure Security; 48624194948 Section 7 Mobile; 48624194906 Vercel | SUCCESS / SUCCESS / SUCCESS | CI does not prove physical-device acceptance |
| 254 | 48647299965 Closure Security; 48647299952 DR; 48647299981 CodeQL | SUCCESS / SUCCESS / SUCCESS | No replay-conflict runtime/device evidence independently verified |
| 255 | 49273185193 Closure Security; 49273185234 DR; 49273185259 CodeQL | SUCCESS / SUCCESS / SUCCESS | Does not establish production release certification |
| 256 | No branch-specific Actions runs returned | NOT VERIFIED | Current main has newer route-manifest gate |
| 257 | 46439905156 Combined GIS/Contact Center PG18; 46439904888 Vercel; 46439904895 OpsCore CI | SUCCESS / SUCCESS / FAILURE | Overall branch CI failure retained; Neon references are stale |
| 258 | 48783868124 Section 7 Mobile; 48783868372 Closure Security; 48783868331 CodeQL | SUCCESS / SUCCESS / SUCCESS | CI does not authorize ledger rewrites or status changes |

## Test execution boundary

No local test commands were executed during this harvest pass. Workflow results above are exact-head GitHub Actions records returned by the API. A green workflow is not equivalent to runtime, production, physical-device, buyer or legal acceptance. A skipped job is not a pass.
