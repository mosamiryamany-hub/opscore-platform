'use strict';

const crypto = require('node:crypto');

const SEND_ENDPOINT = 'https://api.resend.com/emails';
const BATCH_ENDPOINT = 'https://api.resend.com/emails/batch';
const MAX_BATCH_SIZE = 100;

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function renderTemplate(template, vars) {
  return String(template == null ? '' : template).replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match);
}

function unsubscribeHeaders(url) {
  return { 'List-Unsubscribe': `<${url}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
}

function idempotencyKey(campaignId, email) {
  const digest = crypto.createHash('sha256').update(String(email).toLowerCase()).digest('hex').slice(0, 24);
  return `${campaignId}:${digest}`.slice(0, 256);
}

function buildMessage({ from, to, subject, html, text, unsubscribeUrl, headers = {}, replyTo, tags }) {
  if (!unsubscribeUrl) throw Object.assign(new Error('UNSUBSCRIBE_URL_REQUIRED'), { code: 'UNSUBSCRIBE_URL_REQUIRED' });
  const message = { from, to: [to], subject, html, text, headers: { ...unsubscribeHeaders(unsubscribeUrl), ...headers } };
  if (replyTo) message.reply_to = replyTo;
  if (tags) message.tags = tags;
  return message;
}

class RateThrottle {
  constructor(options = {}) {
    const rps = Number(options.requestsPerSecond) > 0 ? Number(options.requestsPerSecond) : 8;
    this.intervalMs = Math.ceil(1000 / rps);
    this.now = options.now || (() => Date.now());
    this.sleep = options.sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
    this.nextAllowedAt = 0;
  }

  async acquire() {
    const now = this.now();
    const wait = Math.max(0, this.nextAllowedAt - now);
    this.nextAllowedAt = Math.max(now, this.nextAllowedAt) + this.intervalMs;
    if (wait > 0) await this.sleep(wait);
  }
}

async function postJson(url, body, { apiKey, idempotencyKey: key, fetchImpl = globalThis.fetch, timeoutMs = 30000 } = {}) {
  if (typeof fetchImpl !== 'function') throw Object.assign(new Error('FETCH_UNAVAILABLE'), { code: 'FETCH_UNAVAILABLE' });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        ...(key ? { 'Idempotency-Key': key } : {})
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON error body */ }
    return { status: response.status, ok: response.ok, json, text, headers: response.headers };
  } finally {
    clearTimeout(timer);
  }
}

function retryDelayMs(result, attempt) {
  const header = result && result.headers && typeof result.headers.get === 'function' ? result.headers.get('retry-after') : null;
  const seconds = Number(header);
  if (Number.isFinite(seconds) && seconds > 0) return Math.min(60000, seconds * 1000);
  return Math.min(30000, 500 * 2 ** (attempt - 1));
}

function normalizeBatchResponse(json, messages) {
  const items = Array.isArray(json) ? json : (json && Array.isArray(json.data) ? json.data : []);
  const sent = [];
  const failed = [];
  messages.forEach((message, index) => {
    const item = items[index];
    const email = Array.isArray(message.to) ? message.to[0] : message.to;
    if (item && (item.id || item.message_id)) sent.push({ email, id: item.id || item.message_id });
    else failed.push({ email, error: (item && item.error && (item.error.message || item.error)) || (item && item.message) || 'PER_ITEM_FAILURE' });
  });
  return { sent, failed, raw: json };
}

async function sendBatch({ apiKey, messages, idempotencyKey: key, fetchImpl, throttle, sleep, attempts = 3, endpoint = BATCH_ENDPOINT }) {
  if (!apiKey) throw Object.assign(new Error('RESEND_API_KEY_MISSING'), { code: 'RESEND_API_KEY_MISSING' });
  if (!Array.isArray(messages) || messages.length === 0) return { sent: [], failed: [] };
  if (messages.length > MAX_BATCH_SIZE) throw Object.assign(new Error('BATCH_TOO_LARGE'), { code: 'BATCH_TOO_LARGE', limit: MAX_BATCH_SIZE });

  const sleeper = sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  let lastResult = null;
  let body = messages;

  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (throttle) await throttle.acquire();
    const result = await postJson(endpoint, body, { apiKey, idempotencyKey: key, fetchImpl });
    lastResult = result;
    if (result.ok) return normalizeBatchResponse(result.json, messages);
    if (result.status === 429 || result.status >= 500) { await sleeper(retryDelayMs(result, attempt)); continue; }
    if (result.status === 422 && Array.isArray(body)) { body = { data: messages }; continue; }
    break;
  }

  const detail = lastResult ? `${lastResult.status}:${String(lastResult.text || '').slice(0, 200)}` : 'NO_RESPONSE';
  throw Object.assign(new Error(`RESEND_BATCH_FAILED ${detail}`), { code: 'RESEND_BATCH_FAILED', status: lastResult && lastResult.status });
}

async function sendSingle({ apiKey, message, idempotencyKey: key, fetchImpl, throttle, sleep, attempts = 3 }) {
  if (!apiKey) throw Object.assign(new Error('RESEND_API_KEY_MISSING'), { code: 'RESEND_API_KEY_MISSING' });
  const sleeper = sleep || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (throttle) await throttle.acquire();
    const result = await postJson(SEND_ENDPOINT, message, { apiKey, idempotencyKey: key, fetchImpl });
    if (result.ok) return { id: result.json && result.json.id, status: result.status };
    if (result.status === 429 || result.status >= 500) { await sleeper(retryDelayMs(result, attempt)); continue; }
    throw Object.assign(new Error(`RESEND_SEND_FAILED ${result.status}`), { code: 'RESEND_SEND_FAILED', status: result.status, detail: String(result.text || '').slice(0, 300) });
  }
  throw Object.assign(new Error('RESEND_SEND_RETRIES_EXHAUSTED'), { code: 'RESEND_SEND_RETRIES_EXHAUSTED' });
}

module.exports = {
  SEND_ENDPOINT, BATCH_ENDPOINT, MAX_BATCH_SIZE,
  chunk, escapeHtml, renderTemplate, unsubscribeHeaders, idempotencyKey, buildMessage,
  RateThrottle, postJson, retryDelayMs, normalizeBatchResponse, sendBatch, sendSingle
};
