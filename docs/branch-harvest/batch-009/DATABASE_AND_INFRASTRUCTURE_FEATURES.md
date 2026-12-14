# Batch 009 — Database and Infrastructure Features

| Branch | Asset | Comparison | Classification |
|---:|---|---|---|
| 167 | PostgreSQL backup owner/ACL restore test and backup script | Test capability exists on main; main script is newer and preserves ACL/ownership behavior. | FULLY_ON_MAIN; MAIN_STRONGER |
| 168 | Neon preview migration workflow input | Branch adds explicit preview_branch input; main workflow has since evolved. Caller/child schema, allowlist, project identity and parent-branch guards need dependency review before reuse. | PARTIALLY_ON_MAIN; NEEDS_DEPENDENCY_ANALYSIS |
| 174 | PostgreSQL migration 087 | Migration blob is identical to main. Workflow included a skipped preview migration step; CI success does not prove production application. | FULLY_ON_MAIN |
| 178, 180 | Neon PITR temporary branch capacity | Same exact branch tip SHA. Main already sequences reference clone inspection/cleanup before recovery clone creation and has a more evolved collector. | DUPLICATE; MAIN_STRONGER |
| 179 | Neon Preview evidence/workflow target | Historical evidence note and workflow delta; no new runtime capability proven. | NO_ADDITIONAL_VALUE; NEEDS_DEPENDENCY_ANALYSIS |

No migration was applied, no database was modified, and no production PITR/restore guarantee is claimed by this harvest.
