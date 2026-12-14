# Batch 009 — Branch Inventory (161–180)

- Repository: `mosamiryamany-hub/opscore-platform`
- Source: `archive/harvest-inventory-20261214:docs/architecture/BRANCH_HARVEST_MASTER_INVENTORY.md`
- Source inventory blob: `d669d074ab4c3422aed25e1bcf77bd04da79854d`
- Main SHA at start: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Harvest SHA at start: `db9b5efbe8b180d29740f23dfcb904666d8b7744`
- Sequence rule: rows 161–180 of the original 251-row branch table, not alphabetic reselection.
- All 20 branch refs resolved through GitHub and their live head commit SHAs resolved in full.

| # | Branch | Inventory SHA (12-char prefix) | Live full SHA | Match | Ahead | Behind | Files in merge-base diff |
|---:|---|---|---|---|---:|---:|---:|
|161|closure/item60-snapshot-id-evidence-20261212|519836bc44bb|519836bc44bb68b4188065793978fafd64fc6735|YES|2|102|2|
|162|closure/ledger-82-86-118-127|58778e927341|58778e9273417ae69511b55d3b6bb0a370a2eb46|YES|2|110|7|
|163|closure/team-4-final-20261212|a1420fd85e20|a1420fd85e2038a286994065165758108c24bed4|YES|2|109|9|
|164|closure/team1-evidence-rebind-20261212|2990c9b0e945|2990c9b0e9454982e3916fb258215dfbdffa85f6|YES|2|98|2|
|165|closure/team1-snapshot-id-binding-20261212|dcebb15855d6|dcebb15855d67ee1cbf0248bbcb51ec1a409f7e2|YES|2|109|2|
|166|docs/rebind-ledger-after-871-20261211|5e864ef9b0aa|5e864ef9b0aadee51f0b18447c375ae683a3bd95|YES|2|160|2|
|167|feat/restore-owner-acl-proof|63cb047c9855|63cb047c98551fed7c2148edcdf74f4facc52bee|YES|2|144|13|
|168|fix/acceptance-neon-branch-binding-20261204|ba3e1cff9996|ba3e1cff99965cc1997fcff64cc6a90906726634|YES|2|519|2|
|169|fix/b2-acceptance-versioning-and-licenses-redos-20261212|d9bc8a05edc4|d9bc8a05edc4b272ce5fd074865a62649963632e|YES|2|64|3|
|170|fix/ci-base-ref-for-closure-inventory-20261210|72b2e15924c8|72b2e15924c8bd0e645882faee9f43879d71e5bf|YES|2|189|2|
|171|fix/closure-forward-repair-sbom|53759e2f3052|53759e2f30527e57f92363fda33e3b70a67c43f5|YES|2|552|4|
|172|fix/closure-ledger-main-pointer-20261210|8c825d729b40|8c825d729b4026eb5fa599f82a78160e62ec83f2|YES|2|187|2|
|173|fix/closure-ledger-pointer-main-272ec40-20261210|fe0b2f2e890b|fe0b2f2e890b52454bfa57d17653084829ad234a|YES|2|186|2|
|174|fix/closure-prod-migration-20261211|de484f8c452b|de484f8c452bd26cb8c20243659866b2ed0d0a8c|YES|2|154|3|
|175|fix/closure-testing-evidence-20261211|f921c737082a|f921c737082ae9cba366dad79e8f4363992ced45|YES|2|158|2|
|176|fix/explicit-telephony-buyer-residual-2026-11-26|06777a927b24|06777a927b24bcc50e6d1460f3eaa98fbc0d2b28|YES|2|659|2|
|177|fix/item196-codeql-sarif-upload-20261211|df91e5f73f1b|df91e5f73f1b64942bf712524fe614e6aa809c51|YES|2|168|0|
|178|fix/neon-pitr-sequential-branch-capacity|3076045a029d|3076045a029d05fe4832408900a2cd7c162d84f3|YES|2|578|2|
|179|fix/neon-preview-acceptance-target-main-20261213|38e4893de84c|38e4893de84ca9557e5cedb24f100d6a6d010d45|YES|2|17|2|
|180|fix/neon-recovery-one-slot-rebased-20261129|3076045a029d|3076045a029d05fe4832408900a2cd7c162d84f3|YES|2|578|2|

The two final rows (178 and 180) resolve to the same full commit SHA. They are two branch refs but one identical tip/work unit. All rows were compared to the same main SHA above.