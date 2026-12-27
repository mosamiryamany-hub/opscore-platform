'use strict';

/**
 * Constrain OIDC discovery endpoints to the configured HTTPS issuer origin.
 * Relative endpoints are allowed; cross-origin and protocol downgrade URLs fail closed.
 */
function oidcHttpsEndpoint(rawEndpoint, issuer) {
  if (typeof rawEndpoint !== 'string' || !rawEndpoint.trim()) throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
  const issuerUrl = new URL(issuer);
  if (issuerUrl.protocol !== 'https:' || issuerUrl.username || issuerUrl.password) {
    throw new Error('OIDC_ISSUER_PROTOCOL_INVALID');
  }
  const endpoint = new URL(String(rawEndpoint || ''), issuerUrl);
  if (endpoint.protocol !== 'https:' || endpoint.origin !== issuerUrl.origin) {
    throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
  }
  // Rebuild from path/query only so credentials or alternate authorities cannot survive.
  return new URL(endpoint.pathname + endpoint.search + endpoint.hash, issuerUrl.origin);
}

module.exports = { oidcHttpsEndpoint };
