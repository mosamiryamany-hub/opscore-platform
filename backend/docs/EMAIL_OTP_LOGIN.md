> **Current OpsCore policy (2026-12-25):** interactive sign-in is email + password only. OTP login and all external identity-provider sign-in (Google, Apple, Microsoft, GitHub, Facebook, OAuth/OIDC/SSO) are disabled by the active authentication gate. This document is retained as historical/deferred implementation reference, not an instruction to enable those methods. Resend remains available as an independent email-notification adapter and is not used for login codes.

# Email OTP sign-in (web)

## Mode

- `AUTH_MODE=local` — password login remains available; OTP is offered when configured.
- `AUTH_MODE=email_otp` — password login is rejected; OTP is the only web path.
- `AUTH_MODE=oidc` — OIDC only; web OTP and local password login are disabled.
- `AUTH_MODE=hybrid` — OIDC and email OTP are both available on the web; web password login stays disabled. The native mobile password endpoint keeps its existing behavior, and native mobile OIDC endpoints remain `oidc`-only.

## Vercel environment

| Variable | Purpose |
|----------|---------|
| `AUTH_MODE` | `local`, `email_otp`, `oidc`, or `hybrid` |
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
