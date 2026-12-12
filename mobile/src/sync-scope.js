'use strict';

const { validateServerBaseUrl } = require('./server-config');

function createServerScopedSyncScope(serverOrigin, userId, organizationId) {
  const origin = validateServerBaseUrl(serverOrigin);
  const user = String(userId == null ? '' : userId).trim();
  const organization = String(organizationId == null ? '' : organizationId).trim();
  if (!user || !organization) throw new Error('MOBILE_SYNC_IDENTITY_REQUIRED');
  return JSON.stringify({
    schemaVersion: 'opscore.mobile-sync-scope.v2',
    serverOrigin: origin,
    userId: user,
    organizationId: organization
  });
}

function createLegacySyncScope(userId, organizationId) {
  const user = String(userId == null ? '' : userId).trim();
  const organization = String(organizationId == null ? '' : organizationId).trim();
  if (!user || !organization) throw new Error('MOBILE_SYNC_IDENTITY_REQUIRED');
  // Percent-encoding keeps the two components unambiguous. Concatenating with a
  // bare separator let ("a:b", "c") and ("a", "b:c") produce the same key, which
  // would have merged two different identities into one sync queue.
  return encodeURIComponent(user) + ':' + encodeURIComponent(organization);
}

// True only when a stored legacy scope was produced from exactly these two
// identities, so a queue written by another account can never be resumed.
function legacySyncScopeMatches(storedScope, userId, organizationId) {
  const stored = String(storedScope == null ? '' : storedScope);
  if (!stored) return false;
  try {
    return stored === createLegacySyncScope(userId, organizationId);
  } catch (_) {
    return false;
  }
}

module.exports = { createServerScopedSyncScope, createLegacySyncScope, legacySyncScopeMatches };
