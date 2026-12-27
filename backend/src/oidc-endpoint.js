'use strict';

const https = require('node:https');

/**
 * Build an OIDC discovery endpoint URL strictly from the configured issuer host.
 * Discovery values may only supply a path (and optional query); host/protocol always
 * come from the local issuer configuration so taint cannot reach network sinks.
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
  const path = parsed.pathname || '/';
  if (!/^\/[A-Za-z0-9._~/-]*$/.test(path)) {
    throw new Error('OIDC_ENDPOINT_ORIGIN_INVALID');
  }
  const query = parsed.search && /^\?[A-Za-z0-9._~=&%+-]*$/.test(parsed.search) ? parsed.search : '';
  const href = 'https://' + issuerUrl.host + path + query;
  return new URL(href);
}

/**
 * POST application/x-www-form-urlencoded to an issuer-constrained OIDC endpoint.
 * Uses node:https with explicit hostname from the issuer config (not a tainted URL object).
 */
function postOidcForm(issuer, rawEndpoint, bodyParams, { timeoutMs = 8000 } = {}) {
  const endpoint = oidcHttpsEndpoint(rawEndpoint, issuer);
  const issuerUrl = new URL(issuer);
  const body = new URLSearchParams(bodyParams).toString();
  const options = {
    hostname: issuerUrl.hostname,
    port: issuerUrl.port || 443,
    path: endpoint.pathname + endpoint.search,
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json',
      'content-length': Buffer.byteLength(body)
    },
    timeout: timeoutMs
  };
  return new Promise((resolve, reject) => {
    const req = https.request(options, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const text = Buffer.concat(chunks).toString('utf8');
        let json = {};
        try { json = JSON.parse(text); } catch { /* non-JSON body */ }
        resolve({ ok: res.statusCode >= 200 && res.statusCode < 300, status: res.statusCode, json });
      });
    });
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('OIDC_TOKEN_TIMEOUT'));
    });
    req.write(body);
    req.end();
  });
}

module.exports = { oidcHttpsEndpoint, postOidcForm };
