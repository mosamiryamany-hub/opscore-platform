'use strict';
/**
 * Delivery lifecycle for contact-center channel adapters.
 * Tracks queued → sent → delivered|failed with retry policy and tenant audit.
 */
const crypto = require('node:crypto');

const TERMINAL = new Set(['delivered', 'failed', 'cancelled']);

function createDelivery(store, ctx, input = {}) {
  if (!ctx || !ctx.organizationId) throw new Error('AUTHENTICATED_TENANT_REQUIRED');
  const channel = String(input.channel || '').toLowerCase();
  if (!['whatsapp', 'email', 'sip', 'telegram'].includes(channel)) {
    throw Object.assign(new Error('CHANNEL_UNSUPPORTED'), { code: 'CHANNEL_UNSUPPORTED' });
  }
  const id = 'dlv_' + crypto.randomBytes(8).toString('hex');
  const rec = {
    id,
    organizationId: ctx.organizationId,
    channel,
    conversationId: String(input.conversationId || '').slice(0, 128) || null,
    ticketId: String(input.ticketId || '').slice(0, 128) || null,
    status: 'queued',
    attempts: 0,
    maxAttempts: Math.min(Math.max(Number(input.maxAttempts) || 3, 1), 8),
    lastError: null,
    providerMessageId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };
  store.__deliveries = store.__deliveries || new Map();
  store.__deliveries.set(`${ctx.organizationId}:${id}`, rec);
  return { ...rec };
}

function markSent(store, ctx, deliveryId, providerMessageId) {
  const rec = mustGet(store, ctx, deliveryId);
  if (TERMINAL.has(rec.status)) throw Object.assign(new Error('DELIVERY_TERMINAL'), { code: 'DELIVERY_TERMINAL' });
  rec.status = 'sent';
  rec.attempts += 1;
  rec.providerMessageId = String(providerMessageId || '').slice(0, 200) || rec.providerMessageId;
  rec.updatedAt = new Date().toISOString();
  return { ...rec };
}

function markDelivered(store, ctx, deliveryId) {
  const rec = mustGet(store, ctx, deliveryId);
  rec.status = 'delivered';
  rec.updatedAt = new Date().toISOString();
  return { ...rec };
}

function markFailed(store, ctx, deliveryId, error) {
  const rec = mustGet(store, ctx, deliveryId);
  rec.attempts += 1;
  rec.lastError = String(error || 'unknown').slice(0, 200);
  if (rec.attempts >= rec.maxAttempts) rec.status = 'failed';
  else rec.status = 'queued';
  rec.updatedAt = new Date().toISOString();
  return { ...rec, retryable: rec.status === 'queued' };
}

function mustGet(store, ctx, deliveryId) {
  if (!ctx || !ctx.organizationId) throw new Error('AUTHENTICATED_TENANT_REQUIRED');
  const rec = (store.__deliveries || new Map()).get(`${ctx.organizationId}:${deliveryId}`);
  if (!rec) throw Object.assign(new Error('DELIVERY_NOT_FOUND'), { code: 'DELIVERY_NOT_FOUND' });
  return rec;
}

function tenantIsolationCheck(store, tenantA, tenantB, deliveryId) {
  const a = (store.__deliveries || new Map()).get(`${tenantA}:${deliveryId}`);
  const b = (store.__deliveries || new Map()).get(`${tenantB}:${deliveryId}`);
  return { visibleToA: Boolean(a), visibleToB: Boolean(b) };
}

module.exports = { createDelivery, markSent, markDelivered, markFailed, tenantIsolationCheck };
