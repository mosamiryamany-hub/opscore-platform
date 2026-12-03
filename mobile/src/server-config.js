'use strict';
// Pure URL validation for the mobile dynamic server Base URL.
// Mirrors the build-time contract in src/api.js: https origin only,
// no credentials, no path/query/hash — so any QR/link/manual entry
// cannot smuggle credentials or paths into the API base.
const ALLOWED_PROTOCOLS = ['https:'];

function validateServerBaseUrl(raw) {
  const value = String(raw == null ? '' : raw).trim();
  if (!value) throw new Error('SERVER_URL_REQUIRED');
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('SERVER_URL_INVALID'); }
  if (!ALLOWED_PROTOCOLS.includes(parsed.protocol)) throw new Error('SERVER_URL_MUST_USE_HTTPS');
  if (parsed.username || parsed.password) throw new Error('SERVER_URL_MUST_NOT_CONTAIN_CREDENTIALS');
  if (parsed.pathname !== '/' || parsed.search || parsed.hash) throw new Error('SERVER_URL_MUST_BE_ORIGIN_ONLY');
  return parsed.origin;
}

// Parse an invite deep link: opscore://server/<encoded origin>
// (native QR codes can encode this; the QR payload is a URL, not credentials)
function assertServerOriginChangeAllowed(currentOrigin, nextOrigin, hasAuthenticatedSession = false) {
  const next = validateServerBaseUrl(nextOrigin);
  if (!hasAuthenticatedSession) return next;
  let current = '';
  try {
    if (currentOrigin) current = validateServerBaseUrl(currentOrigin);
  } catch {
    current = '';
  }
  if (!current || current !== next) throw new Error('SERVER_CHANGE_REQUIRES_SIGN_OUT');
  return next;
}

function parseServerInviteLink(raw) {
  const value = String(raw == null ? '' : raw).trim();
  if (!value) throw new Error('SERVER_INVITE_REQUIRED');
  let parsed;
  try { parsed = new URL(value); } catch { throw new Error('SERVER_INVITE_INVALID'); }
  if (parsed.protocol !== 'opscore:') throw new Error('SERVER_INVITE_SCHEME_INVALID');
  const host = String(parsed.host || '').toLowerCase();
  if (host !== 'server') throw new Error('SERVER_INVITE_PATH_INVALID');
  // URL normalization: opscore://server/<rest> lands in pathname
  const payload = decodeURIComponent(String(parsed.pathname || '').replace(/^\//, '')).trim();
  return validateServerBaseUrl(payload);
}

function toServerInviteLink(origin) {
  return 'opscore://server/' + encodeURIComponent(validateServerBaseUrl(origin));
}

module.exports = { validateServerBaseUrl, assertServerOriginChangeAllowed, parseServerInviteLink, toServerInviteLink };
