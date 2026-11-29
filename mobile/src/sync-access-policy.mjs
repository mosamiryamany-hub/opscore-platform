const SYNC_ACCESS_STATES = new Set(['ready', 'auth_required', 'forbidden']);

export function syncAccessStateForHttpStatus(status) {
  const code = Number(status || 0);
  if (code === 401) return 'auth_required';
  if (code === 403) return 'forbidden';
  return null;
}

export function canReplaySyncScope(state) {
  return !SYNC_ACCESS_STATES.has(state) || state === 'ready';
}

export function canClearSyncScopeState(state, proof) {
  if (!SYNC_ACCESS_STATES.has(state) || state === 'ready') return true;
  if (state === 'auth_required') return proof === 'same_identity_verified';
  if (state === 'forbidden') return proof === 'explicit_permission_retry';
  return false;
}

export function syncAccessErrorCode(state) {
  if (state === 'auth_required') return { status: 401, code: 'AUTH_REQUIRED', message: 'MOBILE_SYNC_AUTH_REQUIRED' };
  if (state === 'forbidden') return { status: 403, code: 'ACCESS_FORBIDDEN', message: 'MOBILE_SYNC_FORBIDDEN' };
  throw new Error('SYNC_ACCESS_STATE_INVALID');
}
