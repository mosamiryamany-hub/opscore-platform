'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { URL } = require('node:url');

const {
  CONSENT_TEXT, consentTextSha256, CONSENT_TEXT_VERSION,
  buildConsentRecord, signConfirmToken, verifyConfirmToken,
  markConfirmed, markWithdrawn, normalizeEmail, isValidEmail, codedError
} = require('../lib/consent');
const { buildUnsubscribeUrl, verifyUnsubscribeToken } = require('../lib/unsubscribe');
const { appendEvent, loadConsents } = require('../lib/store');
const { SuppressionList } = require('../lib/suppression');
const { verifyWebhook, applyWebhookEvent } = require('../lib/webhook');
const { sendSingle } = require('../lib/resend');

const MAX_BODY_BYTES = 64 * 1024;

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) { reject(codedError('BODY_TOO_LARGE')); req.destroy(); return; }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function json(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), 'Cache-Control': 'no-store' });
  res.end(body);
}

function html(res, status, text) {
  res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(text);
}

function confirmEmail(record, confirmUrl) {
  const subject = 'Confirm your OpsCore Enterprise email updates';
  const text = `Confirm your subscription: ${confirmUrl}\n\nThis link expires in 72 hours. If you did not request this, ignore this email — nothing else happens and no record is activated.\n\n— Yaman Mohamed, Cairo, Egypt`;
  const body = `<p>Confirm your subscription:</p><p><a href="${confirmUrl}">${confirmUrl}</a></p><p>This link expires in 72 hours. If you did not request this, ignore this email — nothing else happens and no record is activated.</p><p>— Yaman Mohamed, Cairo, Egypt</p>`;
  return { from: record.from || 'Yaman Mohamed', to: [record.email], subject, text, html: body };
}

function createApp(config) {
  const dataDir = config.dataDir;
  const eventsFile = path.join(dataDir, 'consent-events.jsonl');
  const suppressionFile = path.join(dataDir, 'suppression.json');
  const confirmLogFile = path.join(dataDir, 'confirm-emails.jsonl');
  const pageTemplate = fs.readFileSync(path.join(__dirname, '..', 'public', 'opt-in.html'), 'utf8');

  function suppression() { return SuppressionList.load(suppressionFile); }
  function saveSuppression(list) { list.save(suppressionFile); }

  const handler = async (req, res) => {
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return json(res, 400, { error: 'BAD_URL' }); }
    const route = `${req.method} ${url.pathname}`;

    try {
      if (route === 'GET /') {
        return html(res, 200, pageTemplate.replace('{{CONSENT_TEXT}}', CONSENT_TEXT.replace(/</g, '&lt;')));
      }

      if (route === 'GET /api/health') {
        return json(res, 200, { ok: true, service: 'opscore-consent-outreach', consentTextVersion: CONSENT_TEXT_VERSION });
      }

      if (route === 'GET /api/consent-text') {
        return json(res, 200, { text: CONSENT_TEXT, version: CONSENT_TEXT_VERSION, sha256: consentTextSha256() });
      }

      if (route === 'POST /api/subscribe') {
        let payload;
        try { payload = JSON.parse(await readBody(req)); } catch { return json(res, 400, { error: 'BAD_JSON' }); }
        const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').toString().split(',')[0].trim();
        let record;
        try {
          record = buildConsentRecord({
            email: payload.email, company: payload.company, name: payload.name, consent: payload.consent,
            sourceUrl: payload.sourceUrl, locale: payload.locale, ip, userAgent: req.headers['user-agent'] || ''
          }, { ipSalt: config.ipSalt });
        } catch (error) {
          return json(res, 400, { error: error.code || 'CONSENT_REJECTED' });
        }
        const existing = loadConsents(eventsFile).find((r) => r.email === record.email);
        if (existing && existing.status === 'confirmed') {
          return json(res, 200, { status: 'already_confirmed', message: 'You are already subscribed. Unsubscribe link is in every email.' });
        }
        appendEvent(eventsFile, { type: 'consent', at: record.createdAt, record });
        const confirmUrl = `${config.baseUrl.replace(/\/+$/, '')}/api/confirm?t=${encodeURIComponent(signConfirmToken(record, config.signingSecret))}`;

        if (!config.apiKey) {
          if (config.dev) return json(res, 202, { status: 'confirmation_required', confirmUrl });
          return json(res, 503, { error: 'EMAIL_NOT_CONFIGURED' });
        }
        try {
          await sendSingle({ apiKey: config.apiKey, message: confirmEmail({ ...record, from: config.from }, confirmUrl), idempotencyKey: `confirm:${record.id}` });
        } catch (error) {
          return json(res, 502, { error: 'CONFIRMATION_EMAIL_FAILED', detail: String(error.message).slice(0, 120) });
        }
        appendEvent(confirmLogFile, { at: new Date().toISOString(), email: record.email, consentId: record.id });
        return json(res, 202, { status: 'confirmation_sent' });
      }

      if (route === 'GET /api/confirm') {
        const verdict = verifyConfirmToken(url.searchParams.get('t'), config.signingSecret);
        if (!verdict.ok) return html(res, 400, `<h1>Link not valid</h1><p>${verdict.code}. Request a new one from the form.</p>`);
        const record = loadConsents(eventsFile).find((r) => r.email === verdict.email && (!verdict.consentId || r.id === verdict.consentId));
        if (!record) return html(res, 404, '<h1>No request found</h1>');
        if (record.status === 'confirmed') return html(res, 200, '<h1>Already confirmed</h1><p>You are on the list. Every email has a one-click unsubscribe.</p>');
        const confirmed = markConfirmed(record);
        appendEvent(eventsFile, { type: 'confirmed', at: confirmed.confirmedAt, email: record.email, consentId: record.id });
        return html(res, 200, '<h1>Confirmed</h1><p>You are on the list. Every email carries a one-click unsubscribe.</p>');
      }

      if (route === 'GET /api/unsubscribe' || route === 'POST /api/unsubscribe') {
        const verdict = verifyUnsubscribeToken(url.searchParams.get('t'), config.signingSecret);
        if (verdict.ok) {
          const list = suppression();
          list.add(verdict.email, 'unsubscribe', { source: 'link' });
          saveSuppression(list);
          const record = loadConsents(eventsFile).find((r) => r.email === verdict.email);
          if (record && record.status !== 'withdrawn') appendEvent(eventsFile, { type: 'unsubscribe', at: new Date().toISOString(), email: verdict.email, consentId: record.id });
          return req.method === 'POST' ? json(res, 200, { unsubscribed: true }) : html(res, 200, '<h1>Unsubscribed</h1><p>Done — we will not email you again.</p>');
        }
        if (req.method === 'POST' && String(await readBody(req)).includes('List-Unsubscribe=One-Click') && !url.searchParams.get('t')) {
          return json(res, 200, { note: 'One-click body received without token; no address supplied.' });
        }
        return json(res, 400, { error: verdict.code });
      }

      if (route === 'POST /api/webhooks/resend') {
        if (!config.webhookSecret) return json(res, 503, { error: 'WEBHOOK_SECRET_NOT_CONFIGURED' });
        const raw = await readBody(req);
        const verdict = verifyWebhook({ headers: req.headers, rawBody: raw, signingSecret: config.webhookSecret });
        if (!verdict.ok) return json(res, 400, { error: verdict.code });
        if (!verdict.payload) return json(res, 400, { error: 'WEBHOOK_BODY_NOT_JSON' });
        appendEvent(path.join(dataDir, 'webhook-events.jsonl'), { at: new Date().toISOString(), id: verdict.eventId, type: verdict.payload.type, data: verdict.payload.data || null });
        const list = suppression();
        const outcome = applyWebhookEvent(verdict.payload, list);
        saveSuppression(list);
        return json(res, 200, { received: true, applied: outcome.applied, reason: outcome.reason || null });
      }

      return json(res, 404, { error: 'NOT_FOUND' });
    } catch (error) {
      return json(res, 500, { error: 'INTERNAL', detail: String(error && error.message).slice(0, 160) });
    }
  };

  return { handler, paths: { eventsFile, suppressionFile } };
}

function configFromEnv(env = process.env) {
  return {
    dataDir: env.OPSC_OUTREACH_DATA_DIR || path.join(__dirname, '..', 'data'),
    baseUrl: env.OPSC_OUTREACH_BASE_URL || 'http://localhost:8090',
    signingSecret: env.OPSC_OUTREACH_SIGNING_SECRET || '',
    webhookSecret: env.OPSC_OUTREACH_WEBHOOK_SECRET || '',
    apiKey: env.RESEND_API_KEY || '',
    from: env.OPSC_OUTREACH_FROM || 'Yaman Mohamed <updates@updates.example>',
    ipSalt: env.OPSC_OUTREACH_IP_SALT || 'change-me',
    dev: env.OPSC_OUTREACH_DEV === '1',
    port: Number(env.PORT || 8090)
  };
}

if (require.main === module) {
  const config = configFromEnv();
  if (!config.signingSecret) { console.error('OPSC_OUTREACH_SIGNING_SECRET is required'); process.exit(2); }
  fs.mkdirSync(config.dataDir, { recursive: true });
  const app = createApp(config);
  http.createServer(app.handler).listen(config.port, () => {
    console.log(`consent-outreach listening on ${config.port} (data: ${config.dataDir})`);
  });
}

module.exports = { createApp, configFromEnv, confirmEmail };
