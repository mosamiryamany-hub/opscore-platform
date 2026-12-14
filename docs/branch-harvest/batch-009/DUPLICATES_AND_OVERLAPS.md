# Batch 009 — Duplicates and Overlaps

| Group | Branches | Finding |
|---|---|---|
| Ledger/evidence rebind family | 161,162,164,166,172,173,175 | Rewrites ledger JSON/Markdown and dated evidence snapshots; not new product runtime behavior. Main is the authoritative current state. |
| License/SBOM snapshots | 162,171 | Overlapping commercial license and SBOM generated artifacts; main generator is newer/deterministic. |
| Restore ACL proof | 165,167 | Test artifacts overlap; item-48 test is blob-identical on main; branch backup script older than main. |
| Neon PITR one-slot capacity | 178,180 | Exact same full tip SHA `3076045a029d05fe4832408900a2cd7c162d84f3`; one work unit, not two. Main has the sequential lifecycle already. |
| CodeQL SARIF | 177 | Zero changed paths in compare response. |
| Neon preview target | 168,179 | Workflow contract vs evidence note; do not treat documentation as a runtime capability. |