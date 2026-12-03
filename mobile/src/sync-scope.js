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
  return user + ':' + organization;
}

module.exports = { createServerScopedSyncScope, createLegacySyncScope };
