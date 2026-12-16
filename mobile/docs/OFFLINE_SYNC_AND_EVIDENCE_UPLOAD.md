# Native Mobile Offline Sync and Evidence Upload Contract

**Status:** Source/CI contract. Physical-device acceptance is still required.

## Identity and queue ownership

- Every local queue/evidence row is scoped to the normalized `userId:organizationId`.
- Generic sync payloads, mission cache and evidence bytes are encrypted locally; the native SQLite database requires SQLCipher and a device-only SecureStore key. Each evidence envelope authenticates an expected AAD derived from the active server/user scope, work-order ID and evidence ID; a metadata-only rebind is rejected before replay. Encryption, secure random values and SHA-256 use Expo Crypto's native Android/iOS implementations. The current `aes-256-gcm:v1` record format and existing SecureStore raw-key value are preserved when switching the cryptographic implementation, so already-encrypted queue/evidence rows remain readable.
- A queue created by one identity is never replayed with another identity. A scope change stops new network operations from starting for the previous scope.
- Offline actions use stable client event identifiers and server idempotency.

## Authentication and authorization failures

- HTTP 401 persists the current scope as `auth_required`, stops replay, notifies the application, and requires a new sign-in.
- The app clears `auth_required` only after the authenticated `/api/v1/me` response proves both the same user ID and organization ID as the locally saved identity.
- HTTP 403 persists `forbidden` without discarding queued events or captured evidence. The UI remains signed in and exposes Sync Center; replay resumes only after permissions are restored and the operator explicitly retries.
- Transport errors (timeouts, connection loss, 408/425/429 and 5xx) retain the queue with scheduled retry/backoff. They are not conflated with 401/403.
- The sync gate is persisted in the encrypted/SQLCipher-protected local database and survives app restarts.

## Evidence upload and restart recovery

1. Each locally captured evidence record has a stable local evidence ID that is also the server upload-initiation idempotency key.
2. The mobile client computes file byte length and SHA-256 over decoded file bytes, not over the Base64 text. Android/iOS use Expo Crypto's native digest API for this hash; the WebCrypto fallback is retained for pure-module test environments.
3. The client calls `POST /api/v1/work-orders/:id/evidence-uploads` with file name, media type, total byte length and expected SHA-256.
4. The server returns `uploadId`, `chunkSize` and `totalChunks`; the client follows the server-provided chunk size.
5. Each chunk uses its deterministic upload ID and chunk index. The server stores per-chunk SHA-256 and accepts an identical repeated chunk as `duplicate`; different bytes for an already-used index fail with a conflict.
6. The client calls `POST /api/v1/evidence-uploads/:uploadId/complete`. The server validates chunk order, total bytes, per-chunk hashes, whole-file SHA-256 and content type before committing the attachment.
7. Local evidence is marked `committed` only after the server returns a committed attachment whose SHA-256 matches the expected whole-file digest.

If network or process failure occurs during upload, the encrypted evidence stays queued. The next retry repeats the same initiation idempotency key and chunk indexes; already received identical chunks are acknowledged as duplicates. If the previous completion committed but its response was lost, the idempotent completion endpoint returns the committed attachment after the client encounters the closed upload state. The local queue is then marked committed only after digest verification.

## Explicit limits

- The server caps an attachment at 5 MiB and currently returns 512 KiB chunks. The client follows the server-provided chunk size, while validation caps a received chunk at 1 MiB.
- The mobile app keeps the complete encrypted evidence item locally until commit, so a process restart can replay chunks. This is resumable by stable upload identity and chunk acknowledgements; it is not a byte-offset streaming file picker.
- Browser PWA offline behavior is a separate public read-only shell and does not queue authenticated browser writes or attachments.
- CI/source tests do not substitute for physical-device proof of process termination/restart, network handoff, credential expiry, same-identity reauthentication, cross-organization isolation, or camera/gallery uploads.

## Conflict review

The native Sync Center lists open server conflicts using only the conflict ID, operation, entity ID, client event ID and error code; it does not render the original stored mutation payload. The operator may explicitly acknowledge a conflict or request a server retry where the backend allows it. Server idempotency conflicts are never retryable. This UI does not perform a local-vs-server data merge; conflicts requiring a merge remain blocked for governed server-side/manual reconciliation.

## Required device acceptance

1. Begin a multi-chunk upload, interrupt the network after at least one accepted chunk, restart the app, and verify repeated chunks are acknowledged without duplication.
2. Allow the upload completion request to commit on the server while the response is dropped; retry and verify the committed attachment is recovered by matching SHA-256.
3. Expire the access token mid-upload; verify 401 moves the scope to `auth_required`, preserves the encrypted queue, and prevents replay until the same user and organization are reverified.
4. Use a valid session lacking the required permission; verify 403 leaves the user signed in, sets `forbidden`, preserves evidence, and waits for explicit retry after permission restoration.
5. Switch user or organization while queued; verify no prior-scope action is issued using the new identity.


The Sync Center's **Test device encryption** action runs an in-memory AES-256-GCM encrypt/decrypt round-trip with the existing device key and checks the standard SHA-256 `abc` digest. It writes no test payload or queue item. A passing result validates the native cryptography primitives on that installed device; it does not replace end-to-end upload, restart/recovery, or physical-device workflow acceptance.
