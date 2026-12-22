# Email OTP sign-in (web)

## Mode

- `AUTH_MODE=local` — password login remains available; OTP is offered when configured.
- `AUTH_MODE=email_otp` — password login is rejected; OTP is the only web path.
- `AUTH_MODE=oidc` — OTP and local password are disabled (OIDC only).

## Vercel environment

| Variable | Purpose |
|----------|---------|
| `AUTH_MODE` | `local` or `email_otp` |
| `OPSC_EMAIL_OTP_SECRET` | ≥32 bytes; HMAC key for OTP digests (do not reuse client secrets) |
| `OPSC_NOTIFY_EMAIL_PROVIDER` | `resend` (or supported provider) |
| `OPSC_NOTIFY_EMAIL_API_KEY` | provider API key |
| `OPSC_NOTIFY_EMAIL_FROM` | verified sender |

Fallback: if `OPSC_EMAIL_OTP_SECRET` is unset, `OIDC_STATE_SECRET` (≥32) may be used.

## Routes

- `POST /api/v1/auth/otp/request` `{ email }` → `{ accepted: true }`
- `POST /api/v1/auth/otp/verify` `{ email, code, organizationId? }` → session cookie
- `GET /api/v1/auth/otp/config` → `{ enabled, expiresInSeconds, ... }`

## Security properties

- Raw OTP never stored (HMAC-SHA256 with server secret).
- 10 minute TTL, single use, max 5 attempts, resend cooldown 60s.
- Per-email and per-IP rate windows.
- Uniform responses (no account enumeration).
- Session issued only via existing membership/session tables; no auto-provisioning.
