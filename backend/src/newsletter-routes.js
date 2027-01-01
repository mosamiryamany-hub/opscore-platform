'use strict';
/**
 * HTTP surface for the newsletter consent plane.
 *
 * Routes (all public, all rate-limit shaped, none trust the caller's identity):
 *   POST /api/v1/newsletter/subscribe        -> 202 {status}
 *   GET  /api/v1/newsletter/confirm?token=   -> inert confirmation form (no mutation)
 *   POST /api/v1/newsletter/confirm?token=  -> 200 {status}
 *   GET  /api/v1/newsletter/unsubscribe?token= -> inert opt-out form (no mutation)
 *   POST /api/v1/newsletter/unsubscribe?token= -> 200 {status}  (RFC 8058 one-click)
 *
 * Fail-closed: no database handle -> 503 NEWSLETTER_DB_UNAVAILABLE, never a silent 200.
 */

const nl = require('./newsletter');
const { sendEmail } = require('./adapters/notifications');

const SIGNUP_PAGE = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>\u0627\u0634\u062a\u0631\u0643 \u0641\u064a \u0627\u0644\u0646\u0634\u0631\u0629</title>
<style>body{font-family:"Noto Sans Arabic",system-ui,sans-serif;background:#0f172a;color:#e2e8f0;display:grid;place-items:center;min-height:100vh;margin:0}
form{background:#1e293b;padding:2rem;border-radius:16px;width:min(420px,92vw)}h1{font-size:1.35rem;margin:0 0 .5rem}
p{color:#94a3b8;font-size:.9rem;line-height:1.7}input{width:100%;padding:.85rem;border-radius:10px;border:1px solid #334155;background:#0f172a;color:#e2e8f0;font-family:inherit}
button{margin-top:1rem;width:100%;padding:.85rem;border:0;border-radius:10px;background:#2563eb;color:#fff;font-family:inherit;font-size:1rem;cursor:pointer}</style>
</head><body><form method="post" action="/api/v1/newsletter/subscribe" id="f">
<h1>\u0627\u0644\u0646\u0634\u0631\u0629 \u0627\u0644\u0628\u0631\u064a\u062f\u064a\u0629</h1>
<p>\u0627\u0643\u062a\u0628 \u0628\u0631\u064a\u062f\u0643 \u0644\u064a\u0635\u0644\u0643 \u0631\u0627\u0628\u0637 \u062a\u0623\u0643\u064a\u062f. \u0644\u0646 \u0646\u0631\u0633\u0644 \u0634\u064a\u0626\u064b\u0627 \u0642\u0628\u0644 \u0623\u0646 \u062a\u064f\u0624\u0643\u0651\u062f \u0628\u0646\u0641\u0633\u0643\u060c \u0648\u064a\u0645\u0643\u0646\u0643 \u0625\u0644\u063a\u0627\u0621 \u0627\u0644\u0627\u0634\u062a\u0631\u0627\u0643 \u0628\u0646\u0642\u0631\u0629 \u0648\u0627\u062d\u062f\u0629 \u0641\u064a \u0643\u0644 \u0631\u0633\u0627\u0644\u0629.</p>
<input name="email" type="email" required placeholder="you@example.com"><button type="submit">\u0623\u0631\u0633\u0644 \u0631\u0627\u0628\u0637 \u0627\u0644\u062a\u0623\u0643\u064a\u062f</button></form>
<script>document.getElementById('f').addEventListener('submit',async e=>{e.preventDefault();const email=e.target.email.value;const r=await fetch('/api/v1/newsletter/subscribe',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email})});e.target.innerHTML='<p>'+(r.status===202?'\u062a\u0645. \u0631\u0627\u062c\u0639 \u0628\u0631\u064a\u062f\u0643 \u0644\u062a\u0623\u0643\u064a\u062f \u0627\u0644\u0627\u0634\u062a\u0631\u0627\u0643.':'\u062d\u062f\u062b \u062e\u0637\u0623.')+'</p>';});</script></body></html>`;


const PUBLIC_PATHS = new Set([
  '/api/v1/newsletter/subscribe',
  '/api/v1/newsletter/confirm',
  '/api/v1/newsletter/unsubscribe',
  '/api/v1/newsletter/webhooks/resend'
]);

function resolveSql(store) {
  const db = store && store.db;
  if (db && typeof db.query === 'function') return db.query.bind(db);
  if (db && db.pool && typeof db.pool.query === 'function') return db.pool.query.bind(db.pool);
  if (store && typeof store.pgQuery === 'function') return store.pgQuery.bind(store);
  return null;
}

async function readRawBody(req, limit = 64 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) {
      const err = new Error('NEWSLETTER_BODY_TOO_LARGE');
      err.code = 'NEWSLETTER_BODY_TOO_LARGE';
      throw err;
    }
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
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

  if (req.method === 'GET' && url.pathname === '/api/v1/newsletter/subscribe') {
    const { html } = io;
    return html(res, 200, SIGNUP_PAGE);
  }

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
        const headers = nl.listUnsubscribeHeaders({ unsubscribeUrl, postUrl: unsubscribeUrl });
        try {
          await sendEmail({
            to: email,
            subject: 'Confirm your OpsCore newsletter subscription',
            text: [
              'Please confirm your subscription to the OpsCore newsletter.',
              '',
              confirmUrl,
              '',
              'If you did not request this subscription, you can ignore this message.',
              'Unsubscribe: ' + unsubscribeUrl
            ].join('\\n'),
            headers
          });
        } catch (deliveryError) {
          // Signup rotated the stored token before sending; a retry creates a fresh
          // token and attempts delivery again. Never report pending confirmation as
          // successful when no provider accepted the confirmation message.
          return json(res, 503, { error: { code: 'NEWSLETTER_CONFIRMATION_DELIVERY_FAILED' } }, { 'cache-control': 'no-store' });
        }
      }
      // Never reveal whether the address already existed.
      return json(res, 202, { status: 'pending_confirmation' }, { 'cache-control': 'no-store' });
    } catch (e) {
      return json(res, 503, { error: { code: 'NEWSLETTER_SIGNUP_FAILED' } }, { 'cache-control': 'no-store' });
    }
  }

  if (req.method === 'GET' && url.pathname === '/api/v1/newsletter/confirm') {
    const token = url.searchParams.get('token') || '';
    const action = `/api/v1/newsletter/confirm?token=${encodeURIComponent(token)}`;
    return io.html(res, 200, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Confirm subscription</title><body><main><h1>Confirm your subscription</h1><p>Press the button to confirm this email address.</p><form method="post" action="${action}"><button type="submit">Confirm subscription</button></form></main></body></html>`, { 'cache-control': 'no-store' });
  }

  if (req.method === 'POST' && url.pathname === '/api/v1/newsletter/confirm') {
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

  if (req.method === 'GET' && url.pathname === '/api/v1/newsletter/unsubscribe') {
    const token = url.searchParams.get('token') || '';
    const action = `/api/v1/newsletter/unsubscribe?token=${encodeURIComponent(token)}`;
    return io.html(res, 200, `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Unsubscribe</title><body><main><h1>Unsubscribe from OpsCore updates</h1><p>Press the button to confirm you want to stop receiving these messages.</p><form method="post" action="${action}"><button type="submit">Unsubscribe</button></form></main></body></html>`, { 'cache-control': 'no-store' });
  }

  if (req.method === 'POST' && url.pathname === '/api/v1/newsletter/unsubscribe') {
    const token = url.searchParams.get('token') || '';
    const sql = resolveSql(store);
    if (!sql) {
      return json(res, 503, { error: { code: 'NEWSLETTER_DB_UNAVAILABLE' } }, { 'cache-control': 'no-store' });
    }
    const secret = (process.env.OPSC_NEWSLETTER_SIGNING_SECRET || '').trim();
    if (secret && token.includes('.')) {
      const verdict = nl.verifySignedUnsubscribe(token, secret);
      if (!verdict.ok) {
        return json(res, 422, { status: 'token_not_found' }, { 'cache-control': 'no-store' });
      }
      try {
        const out = await sql('SELECT public.opscore_newsletter_unsubscribe_email($1) AS status', [verdict.email]);
        const status = out && out.rows && out.rows[0] && out.rows[0].status;
        return json(res, status === 'unsubscribed' ? 200 : 422, { status: status || 'token_not_found' }, { 'cache-control': 'no-store' });
      } catch (e) {
        return json(res, 422, { status: 'token_invalid' }, { 'cache-control': 'no-store' });
      }
    }
    try {
      const out = await sql('SELECT public.opscore_newsletter_unsubscribe($1) AS status', [nl.tokenHash(token)]);
      const status = out && out.rows && out.rows[0] && out.rows[0].status;
      return json(res, status === 'unsubscribed' ? 200 : 422, { status: status || 'token_not_found' }, { 'cache-control': 'no-store' });
    } catch (e) {
      return json(res, 422, { status: 'token_invalid' }, { 'cache-control': 'no-store' });
    }
  }

  if (req.method === 'POST' && url.pathname === '/api/v1/newsletter/webhooks/resend') {
    let raw;
    try { raw = await readRawBody(req); }
    catch (e) { return json(res, 413, { error: { code: e.code || 'NEWSLETTER_BODY_INVALID' } }, { 'cache-control': 'no-store' }); }
    const secret = (process.env.OPSC_NOTIFY_RESEND_WEBHOOK_SECRET || '').trim();
    const verified = nl.verifyResendWebhook(raw, req.headers || {}, secret);
    if (!verified.ok) return json(res, 401, { error: { code: verified.code } }, { 'cache-control': 'no-store' });
    let event;
    try { event = JSON.parse(raw.toString('utf8')); }
    catch { return json(res, 400, { error: { code: 'NEWSLETTER_WEBHOOK_JSON_INVALID' } }, { 'cache-control': 'no-store' }); }
    const reasonByType = { 'email.bounced': 'bounced', 'email.complained': 'complained' };
    const reason = reasonByType[String(event && event.type || '')];
    if (!reason) return json(res, 202, { status: 'ignored_event' }, { 'cache-control': 'no-store' });
    const recipients = Array.isArray(event.data && event.data.to) ? event.data.to : [event.data && (event.data.to || event.data.email)];
    const emails = [...new Set(recipients.filter(Boolean).map(value => {
      try { return nl.normalizeEmail(value); } catch { return ''; }
    }).filter(Boolean))];
    if (!emails.length || emails.length > 100) {
      return json(res, 422, { error: { code: 'NEWSLETTER_WEBHOOK_RECIPIENTS_INVALID' } }, { 'cache-control': 'no-store' });
    }
    const sql = resolveSql(store);
    if (!sql) return json(res, 503, { error: { code: 'NEWSLETTER_DB_UNAVAILABLE' } }, { 'cache-control': 'no-store' });
    try {
      const statuses = [];
      for (const email of emails) {
        const out = await sql(
          'SELECT public.opscore_newsletter_process_provider_event($1,$2,$3,$4) AS status',
          ['resend', verified.id, reason, email]
        );
        statuses.push(out && out.rows && out.rows[0] && out.rows[0].status || 'unknown');
      }
      return json(res, 200, { status: statuses.every(x => x === 'duplicate') ? 'duplicate' : 'processed' }, { 'cache-control': 'no-store' });
    } catch (e) {
      return json(res, 503, { error: { code: 'NEWSLETTER_WEBHOOK_PROCESSING_FAILED' } }, { 'cache-control': 'no-store' });
    }
  }

  return false;
}

module.exports = { handle, isPublicNewsletterPath, PUBLIC_PATHS, resolveSql };
