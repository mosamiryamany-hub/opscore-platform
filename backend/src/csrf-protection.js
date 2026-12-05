'use strict';

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const BROWSER_SESSION_COOKIES = ['__Host-opscore_session', '__opscore_portal'];

function csrfCookieOriginDenial(req, publicOrigin) {
  const method = String(req && req.method || '').trim().toUpperCase();
  if (!UNSAFE_METHODS.has(method)) return null;
  const headers = req && req.headers || {};
  const cookieHeader = String(headers.cookie || '');
  const hasBrowserSession = BROWSER_SESSION_COOKIES.some(name =>
    new RegExp('(?:^|;\\s*)' + name.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\$&') + '=').test(cookieHeader)
  );
  if (!hasBrowserSession) return null;

  let expectedOrigin;
  try {
    const configured = new URL(String(publicOrigin || '').trim());
    if (!['http:', 'https:'].includes(configured.protocol) || configured.username || configured.password) {
      return 'CSRF_ORIGIN_CONFIGURATION_INVALID';
    }
    expectedOrigin = configured.origin;
  } catch {
    return 'CSRF_ORIGIN_CONFIGURATION_INVALID';
  }

  const origin = String(headers.origin || '').trim();
  let parsedOrigin;
  try { parsedOrigin = new URL(origin); }
  catch { return 'CSRF_ORIGIN_REQUIRED'; }
  if (!['http:', 'https:'].includes(parsedOrigin.protocol) || parsedOrigin.origin !== origin
      || origin !== expectedOrigin) {
    return 'CSRF_ORIGIN_REJECTED';
  }

  const fetchSite = String(headers['sec-fetch-site'] || '').trim().toLowerCase();
  if (fetchSite && fetchSite !== 'same-origin') return 'CSRF_FETCH_METADATA_REJECTED';
  return null;
}

module.exports = { csrfCookieOriginDenial };
