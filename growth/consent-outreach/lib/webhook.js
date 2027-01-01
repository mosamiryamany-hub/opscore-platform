'use strict';

const crypto = require('node:crypto');

const TOLERANCE_MS = 5 * 60 * 1000;

function parseSecret(signingSecret) {
  const raw = String(signingSecret || '');
  const body = raw.startsWith('whsec_') ? raw.slice(6) : raw;
  const key = Buffer.from(body, 'base64');
  if (key.length < 16) throw Object.assign(new Error('WEBHOOK_SECRET_INVALID'), { code: 'WEBHOOK_SECRET_INVALID' });
  return key;
}

function computeSignature(secretKey, svixId, svixTimestamp, body) {
  return crypto.createHmac('sha256', secretKey).update(`${svixId}.${svixTimestamp}.${body}`).digest('base64');
}

// Svix-style verification, implemented without a dependency:
// signed content = `${svix-id}.${svix-timestamp}.${rawBody}`, header entries are `v1,<base64>`.
function verifyWebhook({ headers, rawBody, signingSecret, now = Date.now(), toleranceMs = TOLERANCE_MS }) {
  const lookup = (name) => {
    for (const key of Object.keys(headers || {})) if (key.toLowerCase() === name) return headers[key];
    return undefined;
  };
  const id = lookup('svix-id');
  const ts = lookup('svix-timestamp');
  const sigHeader = lookup('svix-signature');
  if (!id || !ts || !sigHeader) return { ok: false, code: 'WEBHOOK_HEADERS_MISSING' };

  const tsMs = Number(ts) * 1000;
  if (!Number.isFinite(tsMs)) return { ok: false, code: 'WEBHOOK_TIMESTAMP_INVALID' };
  if (Math.abs(now - tsMs) > toleranceMs) return { ok: false, code: 'WEBHOOK_TIMESTAMP_STALE' };

  const expected = computeSignature(parseSecret(signingSecret), id, ts, rawBody);
  const candidates = String(sigHeader).split(' ').filter(Boolean).map((part) => {
    const comma = part.indexOf(',');
    return comma >= 0 ? part.slice(comma + 1) : part;
  });

  const a = Buffer.from(expected);
  for (const candidate of candidates) {
    const b = Buffer.from(candidate);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      let payload = null;
      try { payload = JSON.parse(rawBody); } catch { /* verified but non-JSON body */ }
      return { ok: true, code: 'WEBHOOK_VERIFIED', payload, eventId: id };
    }
  }
  return { ok: false, code: 'WEBHOOK_BAD_SIGNATURE' };
}

function classificationForEvent(eventType) {
  if (eventType === 'email.bounced') return 'bounce';
  if (eventType === 'email.failed') return 'bounce';
  if (eventType === 'email.complained') return 'complaint';
  return null;
}

function applyWebhookEvent(event, suppression) {
  const reason = classificationForEvent(event && event.type);
  if (!reason) return { applied: false, reason: 'IGNORED_EVENT' };
  const data = (event && event.data) || {};
  const recipients = Array.isArray(data.to) ? data.to : (data.to ? [data.to] : (data.email ? [data.email] : []));
  if (recipients.length === 0) return { applied: false, reason: 'NO_RECIPIENT' };
  for (const email of recipients) {
    suppression.add(email, reason, { source: `webhook:${event.type}`, detail: data.email_id || data.id || null });
  }
  return { applied: true, reason, recipients };
}

module.exports = { TOLERANCE_MS, parseSecret, computeSignature, verifyWebhook, classificationForEvent, applyWebhookEvent };
