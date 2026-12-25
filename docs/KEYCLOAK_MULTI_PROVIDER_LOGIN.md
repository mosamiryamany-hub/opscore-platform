> **Current OpsCore policy (2026-12-25):** interactive sign-in is email + password only. OTP login and all external identity-provider sign-in (Google, Apple, Microsoft, GitHub, Facebook, OAuth/OIDC/SSO) are disabled by the active authentication gate. This document is retained as historical/deferred implementation reference, not an instruction to enable those methods. Resend remains available as an independent email-notification adapter and is not used for login codes.

> **Do not apply any configuration, environment, provider, redirect, callback, or login setup instructions below.** The remaining content is historical reference only and is not supported by the current build.

# Keycloak multi-provider sign-in — deployment contract

## Required Vercel environment configuration

Set the following variables in the intended Vercel environment (Preview first; Production only after full verification):

- `AUTH_MODE=oidc`
- `OIDC_ISSUER=https://KEYCLOAK_HOST/realms/REALM_NAME`
- `OIDC_AUDIENCE=opscore-web` (the Keycloak client ID)
- `OIDC_CLIENT_SECRET` (confidential-client secret; server-side only)
- `OIDC_STATE_SECRET` (independent random secret of at least 32 characters)
- `OIDC_REDIRECT_URI=https://opscore-platform.vercel.app/api/v1/auth/oidc/callback`
- `OIDC_AUTO_LINK_EMAIL=false` unless a separately reviewed account-linking policy approves verified-email linking.
- `OPSC_IDENTITY_OWNER_EMAIL` (the owner's approval mailbox; set only in the deployment environment).
- `OPSC_NOTIFY_EMAIL_PROVIDER=resend|sendgrid|mailgun`, plus `OPSC_NOTIFY_EMAIL_API_KEY` and `OPSC_NOTIFY_EMAIL_FROM` (and `OPSC_NOTIFY_EMAIL_MAILGUN_DOMAIN` for Mailgun). The sender must be verified by the selected provider.

The OIDC configuration endpoint advertises sign-in as disabled until the owner mailbox, email provider, API key and sender are present; this is a configuration preflight, not proof of provider connectivity or sender verification. The sender must be verified with the provider, and live delivery must be accepted in Preview before enabling sign-in.

The browser never receives the Keycloak client secret or ID/access tokens. The application uses a same-origin start/callback flow, Authorization Code + PKCE (S256), an HttpOnly/Secure/SameSite=Lax short-lived signed state cookie, and server-side code exchange. The server validates ID-token signature, issuer, audience, expiry and nonce, then requires the owner-mediated approval and a second authentication before issuing the existing OpsCore HttpOnly/Secure/SameSite=Strict session cookie. The Keycloak token and discovery endpoints must use the same HTTPS origin as the configured issuer.

## Keycloak client

Create an OpenID Connect client with:

- Client authentication: **On** (confidential client).
- Standard flow: **On**; implicit and direct-access grants: **Off**.
- PKCE method: **S256 required**.
- Valid redirect URI: the exact value of `OIDC_REDIRECT_URI`.
- Client ID: the exact value configured as `OIDC_AUDIENCE`.
- Include verified `email` and `email_verified` claims in the ID token.
- Keep the client secret only in Keycloak and the Vercel server-side environment variable.

## Identity-provider brokers

Configure Keycloak Identity Providers with these exact aliases because the application sends them as `kc_idp_hint`:

| Provider | Required IdP alias |
|---|---|
| Google | `google` |
| GitHub | `github` |
| Microsoft | `microsoft` |
| Apple | `apple` |

For every upstream provider, register Keycloak's broker callback URI (normally `https://KEYCLOAK_HOST/realms/REALM_NAME/broker/ALIAS/endpoint`) with that provider. Store upstream provider client IDs and secrets in Keycloak, not in Vercel or this repository. The browser does not call Keycloak token/discovery endpoints directly; no cross-origin browser CORS allowance is required.

## Owner-mediated sign-in approval

Every supported Google, GitHub, Microsoft and Apple OIDC callback/exchange is gated by the same owner-approval state machine. The first verified sign-in creates a pending request and sends an approval link to `OPSC_IDENTITY_OWNER_EMAIL`. The emailed bearer is owner-only; a separate random continuation bearer is returned only to the requesting browser/native app and is stored server-side as a SHA-256 hash. The owner link's GET is read-only; only its explicit POST approve/reject action changes state.

After approval, the requester must authenticate again with the same provider and the same verified OIDC identity. The server atomically consumes the continuation before invoking the existing provisioned-user session issuer. Pending, rejected, expired, mismatched and replayed requests never issue a session. Email delivery failure is fail-closed. Web continuation uses an HttpOnly, Secure, SameSite=Strict host cookie; native continuation is stored in device-only SecureStore and bound to provider and expiry.

Do not enable OIDC until the owner mailbox and email provider are configured and each provider has passed an end-to-end Preview test. Never put owner tokens or provider credentials in source control.

## Account and tenant safety

This flow does not auto-create OpsCore users, organizations, memberships or roles. The existing store accepts only active, provisioned users and existing OIDC identity links; email-based linking remains disabled unless `OIDC_AUTO_LINK_EMAIL=true` is deliberately configured. Unknown or unlinked identities must be provisioned/linked through the existing controlled onboarding process. No provider login grants an organization role.

## Verification required before enabling

1. Confirm Keycloak discovery issuer exactly matches `OIDC_ISSUER` and discovery/token endpoints share the issuer's HTTPS origin.
2. Confirm the confidential client, exact callback URI, S256 PKCE and verified email claims.
3. Confirm all upstream broker aliases and provider callbacks, with live credentials stored only in Keycloak.
4. Set the six required environment values in Vercel Preview; never paste secrets into GitHub.
5. Run backend OIDC verifier and Keycloak contract tests.
6. Test each configured provider end-to-end against a pre-provisioned active user; verify unknown/unlinked identities are rejected and no organization membership is created.
7. Keep `AUTH_MODE=local` until all checks pass. Do not enable OIDC in Production merely because the buttons render.

The Keycloak service/realm and upstream provider credentials/callback registrations are external prerequisites; they are not provisioned by this repository change.


## Native mobile sign-in (Android and iOS)

For native Google, Apple, Microsoft and GitHub sign-in, configure this additional server-side value in the same environment as the OIDC settings:

- `OIDC_MOBILE_REDIRECT_URI=opscore://auth/callback`

Register that exact custom-scheme callback URI on the same confidential Keycloak client alongside the web callback. The mobile application already declares the `opscore` scheme. The native flow uses the system browser, Authorization Code + PKCE (S256), cryptographically random state and nonce, and the exact redirect URI above. The app persists only the short-lived PKCE transaction in OS secure storage, verifies returned state, and sends the authorization code, verifier, nonce, selected provider and server-signed state to the OpsCore server. The signed state binds provider, nonce, PKCE challenge and expiry so a client cannot relabel a Google sign-in as GitHub (or vice versa). The server—not the app—exchanges the code using the confidential client secret and verifies the ID token signature/issuer/audience/expiry/nonce. The owner must approve the first request, then the user reauthenticates with the same provider before the server issues an OpsCore session. Keycloak ID/access tokens and the client secret are never returned to the mobile app; only the OpsCore session bearer credential is returned and saved through the existing biometric-protected SecureStore flow.

The native start endpoint is enabled only when `OIDC_MOBILE_REDIRECT_URI` is exactly `opscore://auth/callback`. Keep `AUTH_MODE=local` until the Preview environment has the mobile redirect configured, the Keycloak redirect is registered, and each provider is tested end-to-end against a pre-provisioned and linked account. Multiple organization memberships require an explicit organization selection; no role or membership is created by provider sign-in.
