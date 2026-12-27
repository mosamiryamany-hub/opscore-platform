'use strict';

const https = require('node:https');

/**
 * Validate and rebuild an OIDC path so only an allowlisted character set survives.
 * Returns a path string that is safe to pass to https.request under a fixed host.
 */
function sanitizeOidcRequestPath(pathname, search) {
  const rawPath = String(pathname || '/');
  let path = '';
  for (let i = 0; i < rawPath.length; i += 1) {
    const code = rawPath.charCodeAt(i);
    const ok =
      (code >= 48 && code <= 57) || // 0-9
      (code >= 65 && code <= 90) || // A-Z
      (code >= 97 && code <= 122) || // a-z
      code === 47 || // /
      code === 45 || // -
      code === 46 || // .
      code === 95 || // _
      code === 126; // ~
    if (ok) path += rawPath[i];
  }
  if (!path.startsWith('/') || path.includes('//') || path.includes('..')) {
    throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
  }
  let query = '';
  const rawSearch = String(search || '');
  if (rawSearch.startsWith('?')) {
    for (let i = 1; i < rawSearch.length; i += 1) {
      const code = rawSearch.charCodeAt(i);
      const ok =
        (code >= 48 && code <= 57) ||
        (code >= 65 && code <= 90) ||
        (code >= 97 && code <= 122) ||
        code === 45 || code === 46 || code === 95 || code === 126 ||
        code === 61 || code === 38 || code === 37 || code === 43;
      if (ok) query += rawSearch[i];
    }
    if (query) query = '?' + query;
  }
  return path + query;
}

/**
 * Build an OIDC discovery endpoint URL strictly from the configured issuer host.
 */
function oidcHttpsEndpoint(rawEndpoint, issuer) {
  if (typeof rawEndpoint !== 'string' || !rawEndpoint.trim()) {
    throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
  }
  const issuerUrl = new URL(issuer);
  if (issuerUrl.protocol !== 'https:' || issuerUrl.username || issuerUrl.password) {
    throw new Error('OIDC_ISSUER_PROTOCOL_INVALID');
  }
  let parsed;
  try {
    parsed = new URL(String(rawEndpoint).trim(), issuerUrl);
  } catch {
    throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
  }
  if (parsed.protocol !== 'https:' || parsed.hostname !== issuerUrl.hostname) {
    throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
  }
  const safePath = sanitizeOidcRequestPath(parsed.pathname, parsed.search);
  const href = 'https://' + issuerUrl.host + safePath;
  return new URL(href);
}

/**
 * POST form body to an issuer-constrained OIDC endpoint.
 * Hostname always comes from issuer config; path is character-allowlisted only.
 */
function postOidcForm(issuer, rawEndpoint, bodyParams, { timeoutMs = 8000 } = {}) {
  const issuerUrl = new URL(issuer);
  if (issuerUrl.protocol !== 'https:' || issuerUrl.username || issuerUrl.password) {
    throw new Error('OIDC_ISSUER_PROTOCOL_INVALID');
  }
  // Validate endpoint against issuer first (cross-origin rejected here).
  const validated = oidcHttpsEndpoint(rawEndpoint, issuer);
  const requestPath = sanitizeOidcRequestPath(validated.pathname, validated.search);
  const body = new URLSearchParams(bodyParams).toString();
  // hostname is taken only from the locally configured issuer URL.
  const hostname = String(issuerUrl.hostname);
  const port = Number(issuerUrl.port) || 443;
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        protocol: 'https:',
        hostname,
        port,
        path: requestPath,
        method: 'POST',
        headers: {
          'content-type': 'application/x-www-form-urlencoded',
          accept: 'application/json',
          'content-length': Buffer.byteLength(body)
        },
        timeout: timeoutMs,
        servername: hostname
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = {};
          try { json = JSON.parse(text); } catch { /* non-JSON */ }
          resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, json });
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('OIDC_TOKEN_TIMEOUT'));
    });
    req.write(body);
    req.end();
  });
}

module.exports = { oidcHttpsEndpoint, postOidcForm, sanitizeOidcRequestPath };
