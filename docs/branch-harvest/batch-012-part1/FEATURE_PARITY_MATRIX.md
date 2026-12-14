# Batch 012 Part 1 — Feature Parity Matrix

| Capability / candidate | Branch | Main comparison | Decision |
|---|---:|---|---|
| PostgreSQL migration/privilege/no-hidden-failure gates | 222 | Most files and tests identical; main schema parser is more robust | MAIN_STRONGER |
| Three enterprise control systems blueprint | 223 | Architecture document only; no executable implementation | DOCS_ONLY |
| Webhook receiver HMAC verification and replay protection | 224 | Source and replay test blobs identical on main | DUPLICATE |
| CodeQL SARIF upload gating | 227 | Branch removes advanced-setup guard; main retains guard | MAIN_STRONGER |
| CodeQL source suppression verification | 228 | Source test identical; main supports empty diff-informed SARIF safely | MAIN_STRONGER |
| Incremental CodeQL SARIF suppression workflow | 229 | Workflow blob identical to main | DUPLICATE |
| DR rclone executable path | 230 | Correct path already on main; main has broader workflow triggers | MAIN_STRONGER |
| Ledger/evidence changes | 221, 225, 226 | Historical documentation/ledger only | HISTORICAL_ONLY |

**Result:** no unique or branch-stronger product feature.
