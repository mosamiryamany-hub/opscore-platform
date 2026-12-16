import { api, apiBase } from './api';
import * as Crypto from 'expo-crypto';
import { loadAuth } from './auth';
import {
  evidencePending,
  evidenceSetStatus,
  getLocalScope,
  getSyncScopeState,
  markSyncAuthRequired,
  markSyncForbidden,
  markError,
  markFailed,
  pending,
  pendingCount,
  remove
} from './db';
import { createServerScopedSyncScope } from './sync-scope';
import { clientEventId } from './id';
import { describeEvidenceBase64, splitEvidenceBase64 } from './evidence-chunks.mjs';
import { canReplaySyncScope, syncAccessErrorCode, syncAccessStateForHttpStatus } from './sync-access-policy.mjs';

let flushInFlight = null;

function authScope(auth) {
  return createServerScopedSyncScope(apiBase(), auth?.userId, auth?.organizationId);
}

function retryableUploadError(error) {
  const status = Number(error?.status || 0);
  // Authentication and authorization failures are scope gates, never backoff retries.
  return !status || status === 408 || status === 425 || status === 429 || status >= 500;
}

function makeScopeGateError(state) {
  const descriptor = syncAccessErrorCode(state);
  const error = new Error(descriptor.message);
  error.status = descriptor.status;
  error.code = descriptor.code;
  return error;
}

async function recordAccessGate(error, scope) {
  const state = syncAccessStateForHttpStatus(error?.status);
  if (state === 'auth_required') {
    await markSyncAuthRequired('SESSION_EXPIRED', scope);
    return true;
  }
  if (state === 'forbidden') {
    await markSyncForbidden('ACCESS_FORBIDDEN', scope);
    return true;
  }
  return false;
}

async function uploadEvidenceResumably(row, scope, auth) {
  if (getLocalScope() !== scope) throw new Error('MOBILE_SYNC_SCOPE_CHANGED');
  const descriptor = await describeEvidenceBase64(row.content_base64, async bytes => new Uint8Array(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, bytes)));
  if (!descriptor.totalBytes || descriptor.totalBytes > 5 * 1024 * 1024) {
    throw new Error('ATTACHMENT_SIZE_INVALID');
  }

  // The stable local evidence ID is the idempotency key for upload initiation.
  // A lost response therefore resolves to the same server-side upload ID.
  const initiated = await api.initiateEvidenceUpload(row.work_order_id, {
    fileName: row.file_name,
    mediaType: row.media_type,
    totalBytes: descriptor.totalBytes,
    sha256: descriptor.sha256
  }, row.id, auth);

  const uploadId = String(initiated?.uploadId || '');
  const chunkSize = Number(initiated?.chunkSize);
  const totalChunks = Number(initiated?.totalChunks);
  if (!uploadId || !Number.isSafeInteger(chunkSize) || chunkSize <= 0
      || !Number.isSafeInteger(totalChunks) || totalChunks <= 0) {
    throw new Error('EVIDENCE_UPLOAD_INIT_RESPONSE_INVALID');
  }

  const chunks = splitEvidenceBase64(row.content_base64, chunkSize);
  if (chunks.length !== totalChunks) throw new Error('EVIDENCE_UPLOAD_CHUNK_COUNT_MISMATCH');

  for (let index = 0; index < chunks.length; index += 1) {
    if (getLocalScope() !== scope) throw new Error('MOBILE_SYNC_SCOPE_CHANGED');
    try {
      // The server stores a digest per upload/index and returns duplicate for an
      // identical retry. Replaying all indexes safely resumes after a process loss.
      await api.putEvidenceUploadChunk(uploadId, index, chunks[index], auth);
    } catch (error) {
      if (error?.message !== 'EVIDENCE_UPLOAD_CLOSED') throw error;
      // The previous attempt may have completed successfully but lost its HTTP
      // response. The server's committed-completion endpoint is idempotent.
      const recovered = await api.completeEvidenceUpload(uploadId, auth);
      if (recovered?.sha256 === descriptor.sha256 && recovered?.id) return recovered;
      throw error;
    }
  }

  if (getLocalScope() !== scope) throw new Error('MOBILE_SYNC_SCOPE_CHANGED');
  const committed = await api.completeEvidenceUpload(uploadId, auth);
  if (!committed?.id || committed?.sha256 !== descriptor.sha256) {
    throw new Error('EVIDENCE_COMMIT_VERIFICATION_FAILED');
  }
  return committed;
}

async function flushEvidenceQueue(scope, auth) {
  const rows = await evidencePending(scope);
  let sent = 0;
  let failed = 0;
  let remaining = 0;

  for (const row of rows) {
    // A scope switch prevents any additional request from being started for the previous identity.
    if (getLocalScope() !== scope) break;
    try {
      await uploadEvidenceResumably(row, scope, auth);
      await evidenceSetStatus(row.id, 'committed', null, scope);
      sent += 1;
    } catch (error) {
      // A scope switch is not an upload failure. Leave the old identity's row
      // untouched so it can resume only after that same identity signs in again.
      if (error?.message === 'MOBILE_SYNC_SCOPE_CHANGED') {
        remaining += rows.length - sent - failed - remaining;
        break;
      }
      // Stop at the first authorization boundary. Keep every unsent attachment
      // encrypted and queued; do not retry the same expired/forbidden credential.
      if (await recordAccessGate(error, scope)) throw error;
      const canRetry = retryableUploadError(error);
      const status = canRetry ? 'queued' : 'failed';
      await evidenceSetStatus(row.id, status, error?.message || 'EVIDENCE_UPLOAD_FAILED', scope);
      if (canRetry) remaining += 1;
      else failed += 1;
    }
  }
  remaining = Math.max(0, rows.length - sent - failed);
  return { sent, failed, remaining };
}

async function flushQueueOnce() {
  const scope = getLocalScope();
  const auth = await loadAuth();
  if (!auth?.token || authScope(auth) !== scope) {
    throw new Error('MOBILE_SYNC_AUTH_SCOPE_MISMATCH');
  }

  // A persisted access gate survives app restarts and network reconnection.
  // The auth_required gate is cleared only after App.js verifies /me against
  // the exact saved user + organization; forbidden requires an explicit retry.
  const scopeState = await getSyncScopeState(scope);
  if (!canReplaySyncScope(scopeState.state)) {
    throw makeScopeGateError(scopeState.state);
  }

  let failed = 0;
  let regularRemaining = 0;
  let regularSent = 0;
  let regularError = null;
  const rows = await pending(scope);
  const events = [];

  for (const row of rows) {
    try {
      events.push({
        clientEventId: row.client_event_id,
        operation: row.operation,
        entityId: row.entity_id,
        payload: JSON.parse(row.payload_json),
        createdAt: row.created_at
      });
    } catch {
      await markFailed(row, 'INVALID_LOCAL_PAYLOAD');
      failed += 1;
    }
  }

  if (events.length && getLocalScope() === scope) {
    const block = { blockId: clientEventId(), blockVersion: 1, events };
    try {
      const output = await api.sync(block, auth);
      const results = output.results || output.applied || [];
      for (const result of results) {
        const row = rows.find(item => item.client_event_id === result.clientEventId);
        if (!row) continue;
        if (result.status === 'applied' || result.status === 'duplicate') {
          await remove(result.clientEventId, scope);
          regularSent += 1;
        } else if (result.status === 'failed' && result.retryable === false) {
          await markFailed(row, result.errorCode || 'SYNC_EVENT_FAILED');
          failed += 1;
        } else if (result.status === 'failed') {
          await markError(result.clientEventId, result.errorCode || 'SYNC_EVENT_FAILED', scope);
        }
      }
    } catch (error) {
      regularError = error;
      // A 401/403 pauses the entire scope without incrementing retry counters or
      // dead-lettering events. They remain intact until the same identity is verified.
      if (!(await recordAccessGate(error, scope))) {
        for (const row of rows) {
          if (events.some(event => event.clientEventId === row.client_event_id)) {
            await markError(row.client_event_id, error?.message || 'SYNC_REQUEST_FAILED', scope);
          }
        }
      }
    }
  }

  regularRemaining = await pendingCount(scope);

  // Evidence is retried from its encrypted local store, never by copying base64 bytes into sync_queue.
  let evidence = { sent: 0, failed: 0, remaining: 0 };
  let evidenceError = null;
  if (getLocalScope() === scope && !regularError) {
    try {
      evidence = await flushEvidenceQueue(scope, auth);
    } catch (error) {
      evidenceError = error;
    }
  }

  const result = {
    sent: regularSent + evidence.sent,
    failed: failed + evidence.failed,
    remaining: regularRemaining + evidence.remaining,
    evidence
  };
  if (regularError) {
    regularError.syncResult = result;
    throw regularError;
  }
  if (evidenceError) throw evidenceError;
  return result;
}

export function flushQueue() {
  if (flushInFlight) return flushInFlight;
  flushInFlight = flushQueueOnce().finally(() => {
    flushInFlight = null;
  });
  return flushInFlight;
}
