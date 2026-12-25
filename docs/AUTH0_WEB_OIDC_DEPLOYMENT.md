> **Current OpsCore policy (2026-12-25):** interactive sign-in is email + password only. OTP login and all external identity-provider sign-in (Google, Apple, Microsoft, GitHub, Facebook, OAuth/OIDC/SSO) are disabled by the active authentication gate. This document is retained as historical/deferred implementation reference, not an instruction to enable those methods. Resend remains available as an independent email-notification adapter and is not used for login codes.

> **Do not apply any configuration, environment, provider, redirect, callback, or login setup instructions below.** The remaining content is historical reference only and is not supported by the current build.

# Auth0 web OIDC deployment contract

This contract enables Auth0 for the **web** login flow while preserving the existing Keycloak adapter as the default. It does not change native mobile OIDC.

## Required Vercel Preview variables

Set these only in Preview first:

- `AUTH_MODE=hybrid` when Auth0 and Email OTP must both be available on the web; use `AUTH_MODE=oidc` only when OIDC must replace web OTP.
- `OIDC_PROVIDER_TYPE=auth0`
- `OIDC_ISSUER=https://dev-wbyvhzeh4ctbm4ho.us.auth0.com/`
- `OIDC_CLIENT_ID` = the Auth0 Regular Web Application client ID.
- `OIDC_CLIENT_SECRET` = the same application's secret (server-side only).
- `OIDC_AUDIENCE` = the actual OpsCore API audience configured in Auth0, not the client ID. The verifier checks the ID token audience against `OIDC_CLIENT_ID`.
- `OIDC_REDIRECT_URI=https://opscore-platform.vercel.app/api/v1/auth/oidc/callback`
- `OIDC_STATE_SECRET` = existing independently generated secret of at least 32 characters; do not reuse the client secret.
- `OIDC_PROVIDER_CONNECTIONS_JSON` = JSON object mapping the five social provider keys to the exact Auth0 connection names enabled for this application, for example `{"google":"google-oauth2","github":"github","microsoft":"YOUR_MICROSOFT_CONNECTION_NAME","apple":"YOUR_APPLE_CONNECTION_NAME"}`. Replace the two YOUR_* values with the actual names shown in Auth0; do not guess them.
- `OPSC_EMAIL_OTP_SECRET` = independently generated secret of at least 32 bytes for the web OTP digest.
- `OPSC_NOTIFY_EMAIL_PROVIDER`, `OPSC_NOTIFY_EMAIL_API_KEY`, and `OPSC_NOTIFY_EMAIL_FROM` = supported email provider, server-side API key, and verified sender for OTP and owner-approval delivery.
- Owner approval email and verified sender configuration required by the existing owner-approval gate.

## Auth0 application settings

Create/use a Regular Web Application. Enable Authorization Code flow, keep the client secret server-side, and set Token Endpoint Authentication Method to **Post** (the current server sends client credentials in the form body). Enable PKCE S256. Add the exact callback above to Allowed Callback URLs and `https://opscore-platform.vercel.app` to Allowed Web Origins and Allowed Logout URLs. Enable only the social connections actually configured and mapped in `OIDC_PROVIDER_CONNECTIONS_JSON`. For email/password account creation, enable the Auth0 database connection for this application; the UI uses Auth0 `screen_hint=signup` and the same callback/owner-approval gate.

## Safety and acceptance

The Auth0 adapter sends `connection=<configured connection name>`; it does not send Keycloak's `kc_idp_hint`. Missing or invalid mappings fail closed. The Keycloak adapter remains the default when `OIDC_PROVIDER_TYPE` is unset.

Keep `AUTH_MODE` unchanged in Production until Preview proves discovery, authorization redirect, code exchange, ID-token signature/issuer/client-ID audience/nonce/verified-email validation, owner email delivery and approval, and login for a pre-provisioned user. Unknown users must remain blocked; no auto-linking, user creation, role creation, or tenant membership creation is permitted.

`OIDC_AUDIENCE` remains the separately configured API audience; never set it equal to the Auth0 client ID merely to satisfy ID-token validation. The current verifier expects the ID token's `aud` to contain `OIDC_CLIENT_ID`.

Native mobile OIDC is deliberately unchanged and remains outside this web adapter's scope. In `hybrid` mode, the web OIDC routes and web Email OTP coexist; native mobile OIDC start/exchange remains `oidc`-only, and the existing native mobile password-login endpoint retains its current contract.


## Email account creation

The web sign-in screen offers **Create an account with email**. For Auth0, this sends the user to Universal Login with `screen_hint=signup` and does not collect passwords in OpsCore. The Auth0 database connection must be enabled for this application. The resulting verified identity still passes through OpsCore's existing explicit owner-approval gate; this does not auto-create tenant membership, roles, or organization access. Social signup is available through each enabled social connection, including Facebook.
