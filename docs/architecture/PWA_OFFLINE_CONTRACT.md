# OpsCore PWA Offline Contract

**Status:** Browser PWA is a public, read-only offline shell. It is not an offline operational client.

## Browser PWA

The root public Command Fabric page and its explicitly allowlisted static assets may be cached so the public landing shell can open after a network interruption.

The Service Worker must keep all of the following network-only:

- Every `/api/*` response, including authentication, tenant data, release proof, and operational endpoints.
- Authenticated control-plane and control-room documents.
- Map tiles, map feature responses, private attachments, and customer-specific content.
- Every non-allowlisted request.

The browser PWA does not queue, replay, or report successful private writes while offline. An unavailable API remains unavailable; no action may be shown as completed merely because the browser saved a local click. Browser attachment uploads remain online-only.

## Mobile field application

Offline field actions and captured evidence are provided by the separate native mobile application. Its queue is user/organization scoped, protected by SQLCipher and AES-GCM payload encryption, and replayed with stable event/idempotency identifiers. The native app must stop replay on HTTP 401/403; reauthentication must verify the same user and organization, while authorization denial requires an explicit retry after permissions are restored.

A successful browser PWA shell test is not evidence of native mobile offline acceptance. Native acceptance additionally requires physical-device verification for process termination/restart, network handoff, authentication expiry, attachment retries, and cross-organization isolation.

## Acceptance evidence

The browser acceptance job verifies:
1. The Service Worker is installed at the root scope.
2. The root public page and its allowlisted assets are cached.
3. The root page opens from Cache Storage after the browser is taken offline.
4. Private API requests still fail closed offline and are never inserted into Cache Storage.
5. The public offline fallback does not claim that private actions were queued or completed.

The mobile source/CI gates verify the local queue contract, but they do not replace device-level evidence.
