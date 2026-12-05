# Buyer acceptance checklist (items 232–234, 240)

Bind every row to **one** commit SHA and, when applicable, one CI run URL.

| Step | Pass criteria | Evidence |
|------|---------------|----------|
| Clean install | Health gate green on empty host | install log + `/api/health` |
| Upgrade | Prior data retained | before/after row counts |
| Restore | DB + attachments match backup manifest | restore log + hashes |
| Tenant isolation | Org B cannot read Org A attachment | API 404/403 transcript |
| Core flows | Create WO, upload evidence, list map viewport | scripted session notes |
| Hosted (if purchased) | Domain serves declared commit | `/api/verify/release` JSON |

Hardware sizing (item 235) and formal SLA (item 238) are buyer-environment measurements unless a commercial SLA is signed separately — default product posture: **no SLA claimed in-repo**.
