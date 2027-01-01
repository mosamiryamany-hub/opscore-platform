'use strict';
/**
 * Item 157 — receiver-side verification of OpsCore webhook deliveries.
 *
 * The sender signs `canonical = timestamp + '.' + eventType + '.' + rawBody`
 * with HMAC-SHA-256 and sends:
 *   x-opscore-signature: sha256=<hex>
 *   x-opscore-timestamp: <epoch millis>
 *   x-opscore-event:     <event type>
 *   x-opscore-delivery:  <delivery id>
 *
 * This module is the counterpart a receiver runs before acting on a delivery:
 * it rejects a stale or future timestamp outside the tolerance window, a body
 * that does not match the signature, an unknown secret, and a delivery that has
 * already been accepted inside the replay window. It is transport-agnostic on
 * purpose so the HTTP receiver (Telegram and buyer integrations, item 159) can
 * call it with the raw bytes it read off the wire.
 */
const crypto = require('node:crypto');

const DEFAULT_TOLERANCE_SECONDS = 300;
const SIGNATURE_PREFIX = 'sha256=';

class WebhookVerificationError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = 'WebhookVerificationError';
    this.code = code;
  }
}

function headerValue(headers, name) {
  if (!headers) return '';
  const direct = headers[name] ?? headers[name.toLowerCase()] ?? headers[name.toUpperCase()];
  const raw = Array.isArray(direct) ? direct[0] : direct;
  return String(raw ?? '').trim();
}

function hmacHex(secret, canonical) {
  return crypto.createHmac('sha256', secret).update(canonical, 'utf8').digest('hex');
}

function safeEqual(a, b) {
  const left = Buffer.from(String(a), 'hex');
  const right = Buffer.from(String(b), 'hex');
  if (left.length === 0 || left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

/**
 * Small in-memory replay store. A receiver that runs more than one process
 * should pass a shared implementation with the same interface instead.
 */
function createMemoryReplayStore({ limit = 5000 } = {}) {
  const seen = new Map();
  return {
    has(key) {
      const expiry = seen.get(key);
      if (expiry === undefined) return false;
      if (expiry <= Date.now()) { seen.delete(key); return false; }
      return true;
    },
    add(key, expiresAt) {
      seen.set(key, expiresAt);
      while (seen.size > limit) {
        const oldest = seen.keys().next().value;
        seen.delete(oldest);
      }
    },
    clear() { seen.clear(); },
    get size() { return seen.size; }
  };
}

/**
 * @param {object} input
 * @param {object} input.headers request headers (case-insensitive lookup)
 * @param {string} input.rawBody the exact bytes received, before JSON parsing
 * @param {string|string[]} input.secrets accepted secret(s); pass the previous
 *        secret as well during a rotation overlap
 * @param {number} [input.toleranceSeconds]
 * @param {number} [input.nowMs]
 * @param {{has(string):boolean, add(string, number):void}} [input.replayStore]
 * @param {number} [input.evidenceRetentionSeconds] how long a delivery id is remembered
 */
function verifyWebhookDelivery(input) {
  const {
    headers,
    rawBody,
    secrets,
    toleranceSeconds = DEFAULT_TOLERANCE_SECONDS,
    nowMs = Date.now(),
    replayStore,
    evidenceRetentionSeconds = 24 * 60 * 60
  } = input || {};

  if (typeof rawBody !== 'string') throw new WebhookVerificationError('WEBHOOK_BODY_REQUIRED');
  const secretList = (Array.isArray(secrets) ? secrets : [secrets]).filter((s) => typeof s === 'string' && s.length > 0);
  if (secretList.length === 0) throw new WebhookVerificationError('WEBHOOK_SECRET_REQUIRED');

  const signature = headerValue(headers, 'x-opscore-signature');
  const timestamp = headerValue(headers, 'x-opscore-timestamp');
  const eventType = headerValue(headers, 'x-opscore-event');
  const deliveryId = headerValue(headers, 'x-opscore-delivery');
  if (!signature || !timestamp || !eventType || !deliveryId) {
    throw new WebhookVerificationError('WEBHOOK_HEADERS_MISSING');
  }
  if (!/^\d{10,16}$/.test(timestamp)) throw new WebhookVerificationError('WEBHOOK_TIMESTAMP_INVALID');
  if (!signature.startsWith(SIGNATURE_PREFIX)) throw new WebhookVerificationError('WEBHOOK_SIGNATURE_INVALID_FORMAT');

  const sentAt = Number(timestamp);
  const skewMs = Math.abs(nowMs - sentAt);
  if (skewMs > Number(toleranceSeconds) * 1000) {
    throw new WebhookVerificationError('WEBHOOK_TIMESTAMP_OUT_OF_TOLERANCE');
  }

  const canonical = timestamp + '.' + eventType + '.' + rawBody;
  const provided = signature.slice(SIGNATURE_PREFIX.length);
  const matches = secretList.some((secret) => safeEqual(provided, hmacHex(secret, canonical)));
  if (!matches) throw new WebhookVerificationError('WEBHOOK_SIGNATURE_MISMATCH');

  // A body that verifies but was already accepted inside the window is a replay.
  if (replayStore) {
    if (replayStore.has(deliveryId)) throw new WebhookVerificationError('WEBHOOK_REPLAY_DETECTED');
    replayStore.add(deliveryId, nowMs + Number(evidenceRetentionSeconds) * 1000);
  }

  return {
    ok: true,
    eventType,
    deliveryId,
    timestamp: sentAt,
    ageMs: nowMs - sentAt,
    signatureAlgorithm: 'HMAC-SHA-256'
  };
}

/**
 * Async variant of verifyWebhookDelivery for receivers that must share the
 * replay guard across processes (Item 3).
 *
 * Signature verification is identical and runs first, so a forged or tampered
 * delivery never consumes a replay key. The key is then claimed with an atomic
 * insert; only the caller whose insert created the row proceeds.
 *
 * @param {object} input same shape as verifyWebhookDelivery, plus
 * @param {{reserve(string, number): Promise<{firstDelivery: boolean}>}} input.replayStore
 *        a shared store, e.g. createDurableReplayStore() from webhook-replay-store.js
 * @param {number} [input.evidenceRetentionSeconds] how long the claim is kept
 */
async function verifyWebhookDeliveryAsync(input) {
  const { replayStore, evidenceRetentionSeconds, nowMs, ...rest } = input || {};
  if (!replayStore || typeof replayStore.reserve !== 'function') {
    throw new TypeError('WEBHOOK_ASYNC_REPLAY_STORE_REQUIRED');
  }

  const verified = verifyWebhookDelivery({ ...rest, nowMs, replayStore: null });

  const retention = Number(evidenceRetentionSeconds);
  const base = Number.isFinite(nowMs) ? nowMs : Date.now();
  const expiresAt = base + (Number.isFinite(retention) ? retention : DEFAULT_TOLERANCE_SECONDS * 0 + 86400) * 1000;

  const claim = await replayStore.reserve(verified.deliveryId, expiresAt);
  if (!claim || claim.firstDelivery !== true) {
    throw new WebhookVerificationError('WEBHOOK_REPLAY_DETECTED');
  }
  return verified;
}

module.exports = {
  verifyWebhookDelivery,
  verifyWebhookDeliveryAsync,
  createMemoryReplayStore,
  WebhookVerificationError,
  DEFAULT_TOLERANCE_SECONDS
};
