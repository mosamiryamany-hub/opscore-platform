<!-- measured=2026-12-14 base_main=a12941a2b7d069f9de8f760b95451c0c6367e801 branches=251 -->
# Harvested Feature Certification Matrix

| Feature | Source branch | Source SHA | Absorbing PR | Merge SHA | Unit | API | E2E | RLS | Security | Verdict |
|---|---|---|---|---|---|---|---|---|---|---|
| Owner-approval OIDC gate | `feat/enterprise-997-owner-approval-login` | `6ad91557a796` | #999 | `92c1a5a045cc` | 16/16 | n/a (module) | n/a | n/a | audit+replay+mismatch | **CERTIFIED (module scope)** |

## Scope warning

The gate is certified **as a tested module**. It is not wired into `server.js` (`/api/v1/auth/oidc/callback`, `/exchange`), so it is **not** certified as an active login path. Live email delivery via Resend returned HTTP 403 / code 1010 and is therefore **not** certified.
