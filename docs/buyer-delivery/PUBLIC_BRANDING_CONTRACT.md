# Public buyer branding contract

Status: implemented on branch `fix/s10-buyer-branding-current-main-20261204`.

## Why

PR #497 (`feat/turnkey-buyer-delivery-20261127`) was closed without merging. Its buyer-branding
requirement never reached `main`: at `f924218` there is no branding configuration, no
`branding-config` module, and no public branding read model. A buyer deploying OpsCore could not
present their own product name, mark, colour or support channel.

## Source of truth

`backend/branding.config.json` — a repository file, reviewed like code, never a database row and
never an environment variable.

## Read model

`GET /api/health (field `branding`)` — unauthenticated existing health endpoint; default `no-store` cache policy remains in force.

Returns exactly these keys and nothing else:

| key | rule |
| --- | --- |
| `schemaVersion` | fixed `opscore.branding.v1` |
| `platformName` | required, 1-64 chars |
| `tagline` | optional, max 120 chars |
| `logoPath` | must be a same-origin absolute path; `//` and `..` rejected |
| `primaryColor` | `#RRGGBB` only; arbitrary CSS rejected |
| `supportEmail` | optional, RFC-shaped, max 254 chars |
| `supportUrl` | optional, `https:` only, no credentials, no fragment |
| `welcomeText` | optional, max 240 chars |

## Fail-closed behaviour

- Unreadable or invalid configuration returns `503 BRANDING_UNAVAILABLE`; the route never falls
  back to a partially trusted payload.
- The response is a frozen object built by an allowlist, so an added config field cannot leak
  until it is added to `normalizeBranding`.
- No environment, tenant, database or secret material is ever reachable from this route.

## Tests

- `backend/test/branding_config.test.js` — normalization, rejection cases, shipped config.
- `backend/test/public_branding_route.test.js` — existing health response wiring, allowlist serialization, no
  credential material.

## Deliberately not carried over from PR #497

PR #497 also touched mobile origin enrollment, encrypted backup CLI, self-hosted migration
targeting, PWA/service-worker and contact-centre work. Every one of those files already exists on
`main` at `f924218` and is out of scope here; only the branding requirement was missing.


## Route-inventory compatibility

Branding is an additive field on the existing public `/api/health` response, not a new `/api/*` route. This preserves the signed tenant-route inventory identity and avoids silently invalidating the production route-coverage evidence.
