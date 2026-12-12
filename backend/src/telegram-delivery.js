'use strict';
/* Item 159 — Telegram delivery, receiver side only.
   The live round trip needs a bot token and a chat ID. Those are inputs, not code.
   What this module guarantees without them:
     - fail-closed when unconfigured: it reports NOT_CONFIGURED and never pretends to send
     - a bounded retry policy with jitter, so a 429 does not hammer the provider
     - a redaction rule that keeps the bot token out of every error string and log line
   It deliberately does NOT parse Telegram's Bot API response beyond `ok`/`error_code`,
   because a richer parser would be unverified guesswork. */
const TOKEN_RE = /bot\d{6,}:[A-Za-z0-9_-]{30,}|[0-9]{6,}:[A-Za-z0-9_-]{30,}/g;

function redact(text) {
  return String(text == null ? '' : text).replace(TOKEN_RE, 'bot<redacted>');
}

function requireConfig(env = process.env) {
  const token = String(env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = String(env.TELEGRAM_CHAT_ID || '').trim();
  const missing = [];
  if (!token) missing.push('TELEGRAM_BOT_TOKEN');
  if (!chatId) missing.push('TELEGRAM_CHAT_ID');
  return missing.length ? { ok: false, code: 'TELEGRAM_NOT_CONFIGURED', missing } : { ok: true, token, chatId };
}

function backoffMs(attempt, opts = {}) {
  const base = Number(opts.baseMs || 500);
  const cap = Number(opts.capMs || 30000);
  const jitter = opts.jitter === undefined ? 0.2 : Number(opts.jitter);
  const raw = Math.min(cap, base * 2 ** Math.max(0, attempt - 1));
  const delta = raw * jitter * (Math.random() * 2 - 1);
  return Math.max(0, Math.round(raw + delta));
}

async function send(message, deps = {}) {
  const cfg = requireConfig(deps.env);
  if (!cfg.ok) return { sent: false, ...cfg };
  const fetchImpl = deps.fetch || globalThis.fetch;
  if (typeof fetchImpl !== 'function') return { sent: false, code: 'TELEGRAM_FETCH_UNAVAILABLE' };
  const url = `https://api.telegram.org/bot${cfg.token}/sendMessage`;
  const maxAttempts = Number(deps.maxAttempts || 3);
  let lastError = null;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const res = await fetchImpl(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ chat_id: cfg.chatId, text: String(message).slice(0, 4096), disable_web_page_preview: true }),
      });
      const body = await res.json().catch(() => ({}));
      if (res.ok && body.ok) return { sent: true, attempts: attempt, messageId: body.result && body.result.message_id };
      lastError = { status: res.status, errorCode: body.error_code || null };
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt === maxAttempts) {
        return { sent: false, code: 'TELEGRAM_SEND_REJECTED', attempts: attempt, detail: redact(JSON.stringify(lastError)) };
      }
      await new Promise((r) => setTimeout(r, backoffMs(attempt, deps)));
    } catch (e) {
      lastError = { message: redact(e && e.message) };
      if (attempt === maxAttempts) return { sent: false, code: 'TELEGRAM_TRANSPORT_ERROR', attempts: attempt, detail: lastError.message };
      await new Promise((r) => setTimeout(r, backoffMs(attempt, deps)));
    }
  }
  return { sent: false, code: 'TELEGRAM_EXHAUSTED', detail: redact(JSON.stringify(lastError)) };
}

module.exports = { send, requireConfig, backoffMs, redact, TOKEN_RE };
