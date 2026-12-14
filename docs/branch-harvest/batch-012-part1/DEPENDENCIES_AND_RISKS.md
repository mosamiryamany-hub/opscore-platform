# Batch 012 Part 1 — Dependencies and Risks

- Branch 222 contains older/simpler schema parsing logic; main's balanced-parenthesis parser should be retained.
- Branch 224's historical ledger edits were excluded; the implementation and tests already exist on main.
- Branch 227's unconditional SARIF upload can violate the repository's Advanced Setup boundary; main's guard is retained.
- Branch 228's strict expectation that two suppressed results appear in SARIF can fail under diff-informed SARIF behavior; main's source-level test provides the durable source contract.
- Branches 221, 225 and 226 modify closure ledger/evidence snapshots; no ledger file was edited by this harvest.
- Branch 230's runner-writable rclone path is already present on main.
- Commit author/committer timestamps were not exposed by the available commit metadata response; no dates were guessed.
