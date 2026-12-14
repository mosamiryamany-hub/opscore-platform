# Batch 009 — Evidence Index

- Original inventory: `archive/harvest-inventory-20261214:docs/architecture/BRANCH_HARVEST_MASTER_INVENTORY.md`
- Inventory blob SHA: `d669d074ab4c3422aed25e1bcf77bd04da79854d`
- Main baseline: `7124c7992e77a95e8ee3d20df51f1be61e7bd766`
- Harvest baseline: `db9b5efbe8b180d29740f23dfcb904666d8b7744`
- Branch inventory and full live SHAs: `BRANCH_INVENTORY.md`
- Per-branch compare API: 20/20 returned merge-base, ahead/behind and file delta; all ahead=2.
- Exact duplicate head: 178 and 180 at `3076045a029d05fe4832408900a2cd7c162d84f3`.
- Blob checks: alert verifier, backup/ACL test, license generator, migration 087, release-proof, PITR collector, SBOM generator and acceptance script.
- Batch 007 archived source: `archive/harvest-batch-007-docs@2444d4cab265093bddb82ebba93b454f5fb3de1e`; its executive report is present at `harvest:docs/branch-harvest/batch-007/BATCH_007_EXECUTIVE_REPORT.md`.
- Workflow runs queried by exact branch head SHA and `pull_request` event; detailed table in `TESTS_AND_CI_STATUS.md`.
- No main, ledger, PR, product branch or deployment writes were performed.