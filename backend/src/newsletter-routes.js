'use strict';
/**
 * HTTP surface for the newsletter consent plane.
 *
 * Routes (all public, all rate-limit shaped, none trust the caller's identity):
 *   POST /api/v1/newsletter/subscribe        -> 202 {status}
 *   GET  /api/v1/newsletter/confirm?token=   -> 200 {status}
 *   GET  /api/v1/newsletter/unsubscribe?token= -> 200 {status}
 *   POST /api/v1/newsletter/unsubscribe?token= -> 200 {status}  (RFC 8058 one-click)
 *
 * Fail-closed: no database handle -> 503 NEWSLETTER_DB_UNAVAILABLE, never a silent 200.
 */

const nl = require('./newsletter');

const PUBLIC_PATHS = new Set([
  '/api/v1/newsletter/subscribe',
  '/api/v1/newsletter/confirm',
  '/api/v1/newsletter/unsubscribe'
]);

function resolveSql(store) {
  const db = store && store.db;
  if (db && typeof db.query === 'function') return db.query.bind(db);
  if (db && db.pool && typeof db.pool.query === 'function') return db.pool.query.bind(db.pool);
  if (store && typeof store.pgQuery === 'function') return store.pgQuery.bind(store);
  return null;
}

async function readJsonBody(req, limit = 8 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      const err = new Error('NEWSLETTER_BODY_TOO_LARGE');
      err.code = 'NEWSLETTER_BODY_TOO_LARGE';
      throw err;
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    const err = new Error('NEWSLETTER_BODY_INVALID');
    err.code = 'NEWSLETTER_BODY_INVALID';
    throw err;
  }
}

function baseUrlOf(req) {
  const configured = (process.env.OPSC_NEWSLETTER_PUBLIC_ORIGIN || '').trim();
  if (configured) return configured;
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  if (!host) return '';
  return `${proto === 'http' ? 'http' : 'https'}://${host}`;
}

function isPublicNewsletterPath(pathname) {
  return PUBLIC_PATHS.has(pathname);
}

async function handle(req, res, url, store, io) {
  const { json, rateLimit } = io;

  if (req.method === 'POST' && url.pathname === '/api/v1/newsletter/subscribe') {
    let body;
    try {
      body = await readJsonBody(req);
    } catch (e) {
      return json(res, 400, { error: { code: e.code } }, { 'cache-control': 'no-store' });
    }
    let email;
    try {
      email = nl.normalizeEmail(body.email);
    } catch (e) {
      return json(res, 422, { error: { code: e.code, message: e.message } }, { 'cache-control': 'no-store' });
    }
    try {
      rateLimit(req, 'newsletter_subscribe');
    } catch (e) {
      return json(res, 429, { error: { code: 'NEWSLETTER_RATE_LIMITED' } }, { 'cache-control': 'no-store' });
    }
    const sql = resolveSql(store);
    if (!sql) {
      return json(res, 503, { error: { code: 'NEWSLETTER_DB_UNAVAILABLE' } }, { 'cache-control': 'no-store' });
    }
    const origin = baseUrlOf(req);
    if (!origin) {
      return json(res, 503, { error: { code: 'NEWSLETTER_BASE_URL_MISSING' } }, { 'cache-control': 'no-store' });
    }
    const confirmToken = nl.newToken();
    const unsubscribeToken = nl.newToken();
    const ipHash = nl.sha256Hex(`opscore.newsletter.ip:${req.socket && req.socket.remoteAddress || ''}`);
    try {
      const out = await sql(
        'SELECT public.opscore_newsletter_signup($1,$2,$3,$4,$5,$6) AS status',
        [
          email,
          nl.tokenHash(confirmToken),
          nl.confirmExpiresAt(),
          nl.tokenHash(unsubscribeToken),
          ipHash,
          String(body.source || 'web_form').slice(0, 64)
        ]
      );
      const status = out && out.rows && out.rows[0] && out.rows[0].status;
      if (status === 'pending') {
        const confirmUrl = nl.buildConfirmUrl(origin, confirmToken);
        const unsubscribeUrl = nl.buildUnsubscribeUrl(origin, unsubscribeToken);
        if (typeof store.sendNewsletterConfirmation === 'function') {
          await store.sendNewsletterConfirmation({ email, confirmUrl, unsubscribeUrl });
        }
      }
      // Never reveal whether the address already existed.
      return json(res, 202, { status: 'pending_confirmation' }, { 'cache-control': 'no-store' });
    } catch (e) {
      return json(res, 503, { error: { code: 'NEWSLETTER_SIGNUP_FAILED' } }, { 'cache-control': 'no-store' });
    }
  }

  if ((req.method === 'GET' || req.method === 'POST') && url.pathname === '/api/v1/newsletter/confirm') {
    const token = url.searchParams.get('token') || '';
    const sql = resolveSql(store);
    if (!sql) {
      return json(res, 503, { error: { code: 'NEWSLETTER_DB_UNAVAILABLE' } }, { 'cache-control': 'no-store' });
    }
    try {
      const out = await sql('SELECT public.opscore_newsletter_confirm($1) AS status', [nl.tokenHash(token)]);
      const status = out && out.rows && out.rows[0] && out.rows[0].status;
      const ok = status === 'confirmed' || status === 'already_confirmed';
      return json(res, ok ? 200 : 422, { status: status || 'token_not_found' }, { 'cache-control': 'no-store' });
    } catch (e) {
      return json(res, 422, { status: 'token_invalid' }, { 'cache-control': 'no-store' });
    }
  }

  if ((req.method === 'GET' || req.method === 'POST') && url.pathname === '/api/v1/newsletter/unsubscribe') {
    const token = url.searchParams.get('token') || '';
    const sql = resolveSql(store);
    if (!sql) {
      return json(res, 503, { error: { code: 'NEWSLETTER_DB_UNAVAILABLE' } }, { 'cache-control': 'no-store' });
    }
    try {
      const out = await sql('SELECT public.opscore_newsletter_unsubscribe($1) AS status', [nl.tokenHash(token)]);
      const status = out && out.rows && out.rows[0] && out.rows[0].status;
      return json(res, status === 'unsubscribed' ? 200 : 422, { status: status || 'token_not_found' }, { 'cache-control': 'no-store' });
    } catch (e) {
      return json(res, 422, { status: 'token_invalid' }, { 'cache-control': 'no-store' });
    }
  }

  return false;
}

module.exports = { handle, isPublicNewsletterPath, PUBLIC_PATHS, resolveSql };
