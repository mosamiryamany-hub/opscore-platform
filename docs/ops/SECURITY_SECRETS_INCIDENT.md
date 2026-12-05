# Security secrets and incident response (item 237)

## Secrets handling
- Rotate GitHub Environment secrets after any suspected leakage.
- Never commit `.env.self-hosted`, key material, or Neon/Vercel tokens.
- Backup encryption keys: separate custody from archive storage (see key custody doc).

## Suspected compromise
1. Set `OPSC_PRODUCTION_HOLD=true` (or run ops hold workflow) to fail-close public traffic.
2. Revoke GitHub PATs, Vercel tokens, Neon keys; issue replacements in Environments only.
3. Invalidate sessions / tenant HMAC keys per signed-context rotation runbooks.
4. Preserve audit logs and attachment legal holds; do not wipe evidence volumes.
5. Restore from offline backup only after integrity verification (SHA-256 / GCM).

## Contact path
Define buyer on-call contacts outside this repository. OpsCore does not embed a third-party PagerDuty account.
