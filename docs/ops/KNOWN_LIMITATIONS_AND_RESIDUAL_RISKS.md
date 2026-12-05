# Known limitations and residual risks (item 239)

| Area | Limitation | Residual risk |
|------|------------|---------------|
| Neon free plan | Short PITR retention | Longer RPO on hosted free tier |
| Magic-byte malware gate | PE/ELF first-chunk only | Need external AV for full coverage |
| Mobile store builds | Signing keys external | No claim of Play/App Store publication from CI alone |
| Map licenses | Engineering NOTICE ≠ commercial clearance | Legal review before sale |
| GitHub Actions on public repo | Free minutes / policy changes | Monitor billing if repo becomes private |
| Independent device QA | Not executed in GitHub-hosted runners | Buyer device matrix required |

This list is intentionally incomplete relative to a full ISO risk register; it records product-known residuals for operators.
