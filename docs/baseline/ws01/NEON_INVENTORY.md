# NEON_INVENTORY — I-NEON-API closure (WS-01 residual)
**org_id:** `org-red-bread-35633140`  
**Generated (UTC):** 2026-11-30T06:56:27.507788+00:00  
**Method:** Neon API read-only. No branch protection changes.

| Project | id | PG | Region | Hist (s) | Branches | Primary protected |
|---|---|---|---|---|---|---|
| opscore-customer-demo | `delicate-lake-72003710` | 18 | aws-us-east-1 | 21600 | 2 | **False** |
| opscore-acceptance | `sweet-union-58466913` | 18 | aws-us-east-1 | 21600 | 5 | **False** |
| opscore-native-pitr-canary-20261114 | `withered-snow-96046673` | 18 | aws-us-east-1 | 21600 | 2 | **False** |
| opscore-pitr-free-proof-20261114 | `empty-butterfly-33823503` | 18 | aws-us-east-1 | 21600 | 2 | **False** |
| opscore-production | `summer-leaf-18448271` | 18 | aws-us-east-1 | 21600 | 9 | **False** |
| nexustwin | `orange-cloud-09503728` | 18 | aws-eu-central-1 | 21600 | 1 | **False** |

## Settings (all listed projects)

### opscore-customer-demo
- allowed_ips: `{'ips': [], 'protected_branches_only': False}`
- block_public_connections: `False`
- enable_logical_replication: `False`
- databases (primary): `[{'name': 'opscore_demo', 'owner': 'neondb_owner'}]`
- branches: `[{'id': 'br-divine-pine-bci896ws', 'name': 'demo-app-acceptance-2026-11-25', 'primary': False, 'protected': False, 'default': False}, {'id': 'br-dark-base-bcq85nh7', 'name': 'main', 'primary': True, 'protected': False, 'default': True}]`

### opscore-acceptance
- allowed_ips: `{'ips': [], 'protected_branches_only': False}`
- block_public_connections: `False`
- enable_logical_replication: `False`
- databases (primary): `[{'name': 'neondb', 'owner': 'opscore_owner'}, {'name': 'opscore_acceptance', 'owner': 'opscore_owner'}]`
- branches: `[{'id': 'br-weathered-tree-bbha3dx4', 'name': 'main', 'primary': True, 'protected': False, 'default': True}, {'id': 'br-muddy-pine-bbrexgxx', 'name': 'acceptance-clean-security-2026-11-22', 'primary': False, 'protected': False, 'default': False}, {'id': 'br-empty-boat-bbiv4w12', 'name': 'acceptance-main-parity-072-20261128', 'primary': False, 'protected': False, 'default': False}, {'id': 'br-solitary-band-bbczy982', 'name': 'acceptance/migrations-2026-11-19', 'primary': False, 'protected': False, 'default': False}, {'id': 'br-aged-wave-bbce5pj1', 'name': 'opscore-demo-public-2026-11-25', 'primary': False, 'protected': False, 'default': False}]`

### opscore-native-pitr-canary-20261114
- allowed_ips: `{'ips': [], 'protected_branches_only': False}`
- block_public_connections: `False`
- enable_logical_replication: `False`
- databases (primary): `[{'name': 'opscore_pitr_probe', 'owner': 'opscore_pitr_admin'}]`
- branches: `[{'id': 'br-icy-lake-bc4hm6au', 'name': 'main', 'primary': True, 'protected': False, 'default': True}, {'id': 'br-winter-sun-bcsqbyiz', 'name': 'main_old_2026-11-14T07:51:00Z', 'primary': False, 'protected': False, 'default': False}]`

### opscore-pitr-free-proof-20261114
- allowed_ips: `{'ips': [], 'protected_branches_only': False}`
- block_public_connections: `False`
- enable_logical_replication: `False`
- databases (primary): `[{'name': 'opscore_pitr_canary', 'owner': 'opscore_pitr_owner'}]`
- branches: `[{'id': 'br-withered-shape-bcgv03s1', 'name': 'main', 'primary': True, 'protected': False, 'default': True}, {'id': 'br-snowy-surf-bccpg88n', 'name': 'opscore-free-pitr-restored-probe-20261114 (1)', 'primary': False, 'protected': False, 'default': False}]`

### opscore-production
- allowed_ips: `{'ips': [], 'protected_branches_only': False}`
- block_public_connections: `False`
- enable_logical_replication: `False`
- databases (primary): `[{'name': 'neondb', 'owner': 'neondb_owner'}, {'name': 'opscore_acceptance', 'owner': 'neondb_owner'}, {'name': 'opscore_http_acceptance', 'owner': 'neondb_owner'}]`
- branches: `[{'id': 'br-proud-salad-bcshhdap', 'name': 'main', 'primary': True, 'protected': False, 'default': True}, {'id': 'br-steep-darkness-bcwp4oql', 'name': 'opscore-production-restore-drill-2026-11-29', 'primary': False, 'protected': False, 'default': False}, {'id': 'br-summer-resonance-bceigjta', 'name': 'preprod-gis-crm-073-076-20261128', 'primary': False, 'protected': False, 'default': False}, {'id': 'br-hidden-bird-bckz8qgt', 'name': 'crm-gis-sequence-acceptance-20261128', 'primary': False, 'protected': False, 'default': False}, {'id': 'br-wild-truth-bcahxdgj', 'name': 'opscore-pre-mig-rollback-46219419048', 'primary': False, 'protected': False, 'default': False}, {'id': 'br-muddy-lake-bckrn7md', 'name': 'opscore-snapshot-restore-drill-20261127', 'primary': False, 'protected': False, 'default': False}, {'id': 'br-damp-star-bclcgf7a', 'name': 'signed-rls-gis-acceptance-20261127', 'primary': False, 'protected': False, 'default': False}, {'id': 'br-tiny-truth-bcv92n8t', 'name': 'gis-spatial-acceptance-20261127', 'primary': False, 'protected': False, 'default': False}, {'id': 'br-solitary-dew-bcirgkpe', 'name': 'vercel-dev', 'primary': False, 'protected': False, 'default': False}]`

### nexustwin
- allowed_ips: `{'ips': [], 'protected_branches_only': False}`
- block_public_connections: `False`
- enable_logical_replication: `False`
- databases (primary): `[{'name': 'nexustwin', 'owner': 'neondb_owner'}, {'name': 'neondb', 'owner': 'neondb_owner'}]`
- branches: `[{'id': 'br-plain-lake-b94lns8w', 'name': 'main', 'primary': True, 'protected': False, 'default': True}]`

## Security observations (Confirmed, no change applied)

- **All primary branches `protected=false`** including `opscore-production`.
- **allowed_ips empty** + **block_public_connections false** on inspected settings — network allowlist not tightened.
- **history_retention_seconds = 21600 (6h)** on free plan — PITR window is short; not multi-day enterprise retention.
- Production project hosts DBs named `opscore_acceptance` / `opscore_http_acceptance` on primary — naming does not imply isolation from production compute; treat as same project risk surface.
