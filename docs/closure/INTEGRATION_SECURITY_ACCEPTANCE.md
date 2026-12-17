# Integration & Security Acceptance

Status: **PARTIAL** — current engineering/CI evidence is not equivalent to production certification.

## Proven in current main evidence (main `86f5d9c6...`; application checks inherit the tested code base `0b6d5dd6...`)
- Main verify succeeded in the current measured main workflow.
- Isolated PostgreSQL 18 + PostGIS acceptance succeeded on the measured main head.
- Self-hosted Docker/compose acceptance succeeded in the measured main workflow.
- CodeQL and the closure security/observability gate completed successfully on the measured main head.
- The worker field-session/RLS change in #1118 is merged.
- Mobile source acceptance for permissions, accessibility and offline contracts has passed in the current candidate workflow.

## Still not proven
- Release proof is `UNVERIFIED` although `/api/health` is healthy.
- The source identity is unverified, and current-production evidence is bound to a different held probe deployment ID.
- Production session tenant boundary, signed tenant-route coverage (0/68), full HTTP business-flow acceptance and production isolation certification are not verified.
- Archive HMAC/Cosign attestation for a commercial production release is not verified.
- Neon Production migrations 088–098 are pending; disposable PostgreSQL acceptance does not certify Production schema state.
- GitHub App ↔ Vercel native repository linkage is absent in the current Vercel Git context.
- Buyer integrations (maps, telephony, native-language review) are not accepted.

Do not count skipped or in-progress checks as success. Do not promote ledger items based on source presence or CI alone.
