# Batch 006 — Dependencies and risks

| Risk | Branches | Detail |
|---|---|---|
| Stale ledger promotion | 104,105,109 | Promoting branch ledger JSON would **regress** main (~289KB) |
| Stale closeout docs | 102,103 | main gates/checklists have grown; blind copy loses content |
| Merge noise | 116 (122 ahead), 119 (65 ahead) | Large ahead counts include history already integrated by other paths; rely on blob equality not commit count |
| Generated artifacts | 120,102 | SHA256 sidecars / SALES_PACKAGE_MANIFEST diffs are churn, not features |
| Unverified test delta | 116 | Branch enterprise-supply-chain tests longer — needs line-level diff before any future harvest |
| External | none new | No DEVICE_REQUIRED claimed from these branches in this batch |

**Dependencies:** MCP tools depend on contact-center backend already on main. Supply chain depends on migrations 090–092 (mostly on main). Owner approval depends on OIDC/session stack on main.
