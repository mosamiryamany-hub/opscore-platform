'use strict';

/**
 * Build an OIDC discovery endpoint URL strictly from the configured issuer host.
 * Discovery values may only supply a path (and optional query); host/protocol always
 * come from the local issuer configuration so taint cannot reach fetch/redirect sinks.
 */
function oidcHttpsEndpoint(rawEndpoint, issuer) {
  if (typeof rawEndpoint !== 'string' || !rawEndpoint.trim()) {
    throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
  }
  const issuerUrl = new URL(issuer);
  if (issuerUrl.protocol !== 'https:' || issuerUrl.username || issuerUrl.password) {
    throw new Error('OIDC_ISSUER_PROTOCOL_INVALID');
  }
  // Parse against issuer only to extract path/query; reject cross-origin absolute URLs.
  let parsed;
  try {
    parsed = new URL(String(rawEndpoint).trim(), issuerUrl);
  } catch {
    throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== issuerUrl.hostname) {
    throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
  }
  // Allow only a safe path charset; drop userinfo and alternate authority entirely.
  const path = parsed.pathname || '/';
  if (!/^\/[A-Za-z0-9._~/-]*$/.test(path)) {
    throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
  }
  const query = parsed.search && /^\?[A-Za-z0-9._~=&%+-]*$/.test(parsed.search) ? parsed.search : '';
  // Construct from issuer host characters only — no tainted authority object is returned.
  const href = 'https://' + issuerUrl.host + path + query;
  return new URL(href);
}

module.exports = { oidcHttpsEndpoint };
