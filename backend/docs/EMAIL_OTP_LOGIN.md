> **Current OpsCore policy (2026-12-25):** interactive sign-in is email + password only. OTP login and all external identity-provider sign-in (Google, Apple, Microsoft, GitHub, Facebook, OAuth/OIDC/SSO) are disabled by the active authentication gate. This document is retained as historical/deferred implementation reference, not an instruction to enable those methods. Resend remains available as an independent email-notification adapter and is not used for login codes.

# Legacy email OTP sign-in reference — disabled

> Do not apply the configuration or route instructions below. They describe a retired login method and are retained only for historical migration context.

## Mode

- **Current supported mode:** local email + password only.
- OTP request/verify routes return `410 OTP_LOGIN_DISABLED`; the OTP config reports disabled.
- Historical `email_otp`, `oidc`, and `hybrid` modes are ignored by the active authentication gate and must not be re-enabled.

## Vercel environment

| Variable | Purpose |
|----------|---------|
| `AUTH_MODE` | Historical variable; the active gate forces local email + password |
| `OPSC_EMAIL_OTP_SECRET` | Not used for login; do not configure for OTP authentication |
| `OPSC_NOTIFY_EMAIL_PROVIDER` | `resend` (or supported provider) |
| `OPSC_NOTIFY_EMAIL_API_KEY` | provider API key |
| `OPSC_NOTIFY_EMAIL_FROM` | verified sender |

The historical OTP secret fallback below is not active and must not be configured for login. Notification credentials are separate from authentication.

## Routes

- `POST /api/v1/auth/otp/request` → HTTP 410 `OTP_LOGIN_DISABLED`.
- `POST /api/v1/auth/otp/verify` → HTTP 410 `OTP_LOGIN_DISABLED`.
- `GET /api/v1/auth/otp/config` → `enabled: false`.

## Security properties

- Raw OTP never stored (HMAC-SHA256 with server secret).
- 10 minute TTL, single use, max 5 attempts, resend cooldown 60s.
- Per-email and per-IP rate windows.
- Uniform responses (no account enumeration).
- Session issued only via existing membership/session tables; no auto-provisioning.
