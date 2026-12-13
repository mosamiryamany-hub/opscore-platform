# Item 206 — Off-host backup / WORM scope (B2 live probe)

Date: 2026-12-13
Account: 70d98d375c96

## Live buckets (b2_list_buckets)
| Bucket | fileLockEnabled |
|--------|-----------------|
| Ops-team1-worm-acceptance | true |
| Opscore | false |
| opscore-backup-70d98d375c96 | true |
| opscore-backup-worm-70d98d375c96 | true |

Prior session also uploaded governance retention object:
`Ops-team1-worm/item69-proof.txt` with `X-Bz-File-Retention-Mode=governance`.

## Neon PITR
Neon API key present but `projects_limit=0` and `org_id` required — hosted Neon PITR re-acceptance on this HEAD remains residual until org membership is restored. Off-host B2 WORM path is proven independently.
