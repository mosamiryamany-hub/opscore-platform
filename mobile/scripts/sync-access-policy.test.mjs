import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canClearSyncScopeState,
  canReplaySyncScope,
  syncAccessErrorCode,
  syncAccessStateForHttpStatus
} from '../src/sync-access-policy.mjs';

test('HTTP 401 requires reauthentication and never becomes a retryable transport error', () => {
  assert.equal(syncAccessStateForHttpStatus(401), 'auth_required');
  assert.deepEqual(syncAccessErrorCode('auth_required'), {
    status: 401,
    code: 'AUTH_REQUIRED',
    message: 'MOBILE_SYNC_AUTH_REQUIRED'
  });
});

test('HTTP 403 is an authorization block, not a sign-out condition', () => {
  assert.equal(syncAccessStateForHttpStatus(403), 'forbidden');
  assert.deepEqual(syncAccessErrorCode('forbidden'), {
    status: 403,
    code: 'ACCESS_FORBIDDEN',
    message: 'MOBILE_SYNC_FORBIDDEN'
  });
});

test('network/server retry statuses do not incorrectly set auth gates', () => {
  for (const status of [0, 408, 425, 429, 500, 502, 503, 504]) {
    assert.equal(syncAccessStateForHttpStatus(status), null, String(status));
  }
});

test('replay is blocked for both persisted access states and enabled only when ready', () => {
  assert.equal(canReplaySyncScope('ready'), true);
  assert.equal(canReplaySyncScope('auth_required'), false);
  assert.equal(canReplaySyncScope('forbidden'), false);
  assert.equal(canReplaySyncScope(null), true);
});

test('auth gate requires verified same identity, forbidden gate requires explicit retry', () => {
  assert.equal(canClearSyncScopeState('auth_required', 'same_identity_verified'), true);
  assert.equal(canClearSyncScopeState('auth_required', 'explicit_permission_retry'), false);
  assert.equal(canClearSyncScopeState('forbidden', 'same_identity_verified'), false);
  assert.equal(canClearSyncScopeState('forbidden', 'explicit_permission_retry'), true);
  assert.equal(canClearSyncScopeState('ready', null), true);
});
