'use strict';
// P0 Inbox consumer for commerce.order.submitted.v1.
// Reads the transactional outbox written by EnterpriseSupplyChain.createOrder,
// writes an idempotent inbox record keyed by (organization_id, consumer, dedupe_key),
// acknowledges the submitted order exactly once, and drives retry / DLQ / replay.
const crypto = require('node:crypto');
const { requireRole } = require('./rbac');

const INBOX_CONSUMER = 'commerce-order-submitted-v1.inbox';
const EVENT_TYPE = 'commerce.order.submitted.v1';
const MAX_ATTEMPTS = 5;
const PERMANENT_CODES = new Set([
  'EVENT_PAYLOAD_INVALID',
  'EVENT_TYPE_UNSUPPORTED',
  'EVENT_TENANT_MISMATCH',
  'EVENT_AGGREGATE_MISMATCH',
  'EVENT_ORDER_MISMATCH',
  'ORDER_NOT_FOUND',
  'ORDER_CANCELLED'
]);

function makeId(prefix) { return prefix + '_' + crypto.randomBytes(12).toString('hex'); }
function stamp() { return new Date().toISOString(); }
function sha256(value) { return crypto.createHash('sha256').update(String(value)).digest('hex'); }
function errorCode(error) {
  // Driver errors carry a generic code (ERR_SQLITE_ERROR / 23505) while the
  // meaningful failure reason is in the message (e.g. RAISE(ABORT,'ACK_FAIL')).
  const message = error && error.message ? String(error.message) : '';
  const raw = message || (error && error.code) || error;
  return raw.slice(0, 200);
}

class CommerceOrderInboxConsumer {
  constructor(store) {
    if (!store || !store.db) throw new Error('DATABASE_REQUIRED');
    this.store = store;
    this.db = store.db;
  }

  _tx(fn) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const value = fn();
      this.db.exec('COMMIT');
      return value;
    } catch (error) {
      try { this.db.exec('ROLLBACK'); } catch { /* rollback failure surfaces as the original error */ }
      throw error;
    }
  }

  _inbox(ctx, dedupeKey) {
    return this.db.prepare('SELECT * FROM integration_inbox WHERE organization_id=? AND consumer=? AND dedupe_key=?')
      .get(ctx.organizationId, INBOX_CONSUMER, dedupeKey) || null;
  }

  listInbox(ctx, options = {}) {
    requireRole(ctx.role, 'read');
    const limit = Math.max(1, Math.min(Number(options.limit) || 100, 500));
    if (options.status) {
      return this.db.prepare('SELECT * FROM integration_inbox WHERE organization_id=? AND status=? ORDER BY last_attempt_at DESC, id LIMIT ?')
        .all(ctx.organizationId, String(options.status), limit);
    }
    return this.db.prepare('SELECT * FROM integration_inbox WHERE organization_id=? ORDER BY last_attempt_at DESC, id LIMIT ?')
      .all(ctx.organizationId, limit);
  }

  deadLetters(ctx) {
    requireRole(ctx.role, 'read');
    return this.db.prepare("SELECT id,event_id,event_type,aggregate_type,aggregate_id,dedupe_key,attempts,last_error,replay_count,first_received_at,last_attempt_at FROM integration_inbox WHERE organization_id=? AND status='dead_letter' ORDER BY last_attempt_at, id")
      .all(ctx.organizationId);
  }

  // Re-arms a dead-lettered inbox record: the inbox row returns to 'failed' with a
  // fresh attempt budget and its outbox row goes back to 'queued' for redelivery.
  replayDeadLetter(ctx, inboxId) {
    requireRole(ctx.role, 'admin');
    return this._tx(() => {
      const row = this.db.prepare('SELECT * FROM integration_inbox WHERE id=? AND organization_id=?').get(String(inboxId || ''), ctx.organizationId);
      if (!row) throw new Error('INBOX_NOT_FOUND');
      if (row.status !== 'dead_letter') throw new Error('INBOX_NOT_DEAD_LETTERED');
      const t = stamp();
      this.db.prepare("UPDATE integration_inbox SET status='failed', attempts=0, last_error=NULL, replay_count=replay_count+1, last_attempt_at=? WHERE id=? AND organization_id=? AND status='dead_letter'")
        .run(t, row.id, ctx.organizationId);
      this.db.prepare("UPDATE integration_outbox SET status='queued', last_error=NULL, updated_at=? WHERE organization_id=? AND event_key=? AND event_type=? AND status IN ('failed','processing','queued')")
        .run(t, ctx.organizationId, row.dedupe_key, row.event_type);
      return this.db.prepare('SELECT * FROM integration_inbox WHERE id=? AND organization_id=?').get(row.id, ctx.organizationId);
    });
  }

  consumeBatch(ctx, options = {}) {
    requireRole(ctx.role, 'write');
    const limit = Math.max(1, Math.min(Number(options.limit) || 25, 200));
    const staleBefore = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const rows = this.db.prepare("SELECT id FROM integration_outbox WHERE organization_id=? AND event_type=? AND (status IN ('queued','failed') OR (status='processing' AND updated_at<?)) ORDER BY created_at, id LIMIT ?")
      .all(ctx.organizationId, EVENT_TYPE, staleBefore, limit);
    const outcomes = [];
    for (const row of rows) outcomes.push(this.consumeOne(ctx, row.id));
    return outcomes;
  }

  consumeOne(ctx, outboxId) {
    requireRole(ctx.role, 'write');
    return this._tx(() => {
      const row = this.db.prepare('SELECT * FROM integration_outbox WHERE id=? AND organization_id=?').get(String(outboxId || ''), ctx.organizationId);
      if (!row) throw new Error('OUTBOX_NOT_FOUND');
      if (row.event_type !== EVENT_TYPE) return { outboxId: row.id, outcome: 'ignored', reason: 'EVENT_TYPE_NOT_SUBSCRIBED' };
      if (row.status === 'delivered') return { outboxId: row.id, outcome: 'already_delivered' };
      const claim = this.db.prepare("UPDATE integration_outbox SET status='processing', attempts=attempts+1, updated_at=? WHERE id=? AND organization_id=? AND (status IN ('queued','failed') OR (status='processing' AND updated_at<?))")
        .run(stamp(), row.id, ctx.organizationId, new Date(Date.now() - 5 * 60 * 1000).toISOString());
      if (claim.changes !== 1) return { outboxId: row.id, outcome: 'not_claimable' };
      const t = stamp();
      const dedupeKey = String(row.event_key);
      const existing = this._inbox(ctx, dedupeKey);
      if (existing && existing.status === 'processed') {
        this.db.prepare("UPDATE integration_outbox SET status='delivered', delivered_at=?, updated_at=?, last_error=NULL WHERE id=? AND organization_id=?")
          .run(t, t, row.id, ctx.organizationId);
        return { outboxId: row.id, outcome: 'duplicate_suppressed', inboxId: existing.id, orderId: existing.aggregate_id };
      }
      this.db.exec('SAVEPOINT inbox_apply');
      try {
        const envelope = this._validateEnvelope(row, ctx);
        const orderId = envelope.aggregateId;
        const order = this.db.prepare('SELECT * FROM sc_customer_orders WHERE id=? AND organization_id=?').get(orderId, ctx.organizationId);
        if (!order) throw new Error('ORDER_NOT_FOUND');
        if (order.status === 'cancelled') throw new Error('ORDER_CANCELLED');
        let acknowledged = false;
        if (order.status === 'submitted') {
          const moved = this.db.prepare("UPDATE sc_customer_orders SET status='accepted', updated_at=? WHERE id=? AND organization_id=? AND status='submitted'")
            .run(t, orderId, ctx.organizationId);
          if (moved.changes === 1) {
            acknowledged = true;
            this.db.prepare('INSERT INTO sc_customer_order_events (id,organization_id,order_id,event_type,from_status,to_status,actor_type,actor_user_id,note,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
              .run(makeId('ordevt'), ctx.organizationId, orderId, 'order_acknowledged', 'submitted', 'accepted', 'system', null,
                'commerce.order.submitted.v1 acknowledged by inbox consumer',
                JSON.stringify({ consumer: INBOX_CONSUMER, inboxEventId: envelope.eventId, outboxId: row.id }), t);
          }
        }
        const payloadSha = sha256(row.payload_json);
        if (existing) {
          this.db.prepare("UPDATE integration_inbox SET status='processed', attempts=attempts+1, last_error=NULL, processed_at=?, last_attempt_at=?, payload_sha256=? WHERE id=? AND organization_id=?")
            .run(t, t, payloadSha, existing.id, ctx.organizationId);
        } else {
          this.db.prepare('INSERT INTO integration_inbox (id,organization_id,consumer,event_id,event_type,aggregate_type,aggregate_id,dedupe_key,payload_sha256,payload_json,status,attempts,last_error,replay_count,first_received_at,last_attempt_at,processed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
            .run(makeId('inb'), ctx.organizationId, INBOX_CONSUMER, envelope.eventId, EVENT_TYPE, row.aggregate_type, orderId, dedupeKey,
              payloadSha, row.payload_json, 'processed', 1, null, 0, t, t, t);
        }
        this.db.prepare("UPDATE integration_outbox SET status='delivered', delivered_at=?, updated_at=?, last_error=NULL WHERE id=? AND organization_id=?")
          .run(t, t, row.id, ctx.organizationId);
        this.db.exec('RELEASE SAVEPOINT inbox_apply');
        const inboxId = existing ? existing.id : null;
        return { outboxId: row.id, inboxId, outcome: 'processed', orderId, acknowledged, orderStatus: 'accepted' };
      } catch (error) {
        // Undo any partial business change (for example an accepted order whose
        // timeline event could not be written) before recording the failure.
        try { this.db.exec('ROLLBACK TO SAVEPOINT inbox_apply'); this.db.exec('RELEASE SAVEPOINT inbox_apply'); } catch { /* savepoint already cleared */ }
        const code = errorCode(error);
        const previousAttempts = existing ? Number(existing.attempts || 0) : 0;
        const attempts = previousAttempts + 1; // replay resets the counter to 0, so the first post-replay attempt is 1
        const dead = PERMANENT_CODES.has(code) || attempts >= MAX_ATTEMPTS;
        const status = dead ? 'dead_letter' : 'failed';
        if (existing) {
          this.db.prepare('UPDATE integration_inbox SET status=?, attempts=?, last_error=?, last_attempt_at=? WHERE id=? AND organization_id=?')
            .run(status, attempts, code, t, existing.id, ctx.organizationId);
        } else {
          this.db.prepare('INSERT INTO integration_inbox (id,organization_id,consumer,event_id,event_type,aggregate_type,aggregate_id,dedupe_key,payload_sha256,payload_json,status,attempts,last_error,replay_count,first_received_at,last_attempt_at,processed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
            .run(makeId('inb'), ctx.organizationId, INBOX_CONSUMER, String(row.event_key), EVENT_TYPE, row.aggregate_type, row.aggregate_id, dedupeKey,
              sha256(row.payload_json), row.payload_json, status, attempts, code, 0, t, t, null);
        }
        this.db.prepare("UPDATE integration_outbox SET status=?, last_error=?, updated_at=? WHERE id=? AND organization_id=?")
          .run(dead ? 'failed' : 'failed', code, t, row.id, ctx.organizationId);
        const after = this._inbox(ctx, dedupeKey);
        return { outboxId: row.id, inboxId: after ? after.id : null, outcome: dead ? 'dead_letter' : 'retry_scheduled', error: code, attempts };
      }
    });
  }

  consumeShippingBatch(ctx, options = {}) {
    requireRole(ctx.role, 'write');
    const limit = Math.max(1, Math.min(Number(options.limit) || 25, 200));
    const staleBefore = new Date(Date.now() - 5 * 60 * 1000).toISOString();
    const rows = this.db.prepare("SELECT o.id FROM integration_outbox o WHERE o.organization_id=? AND o.event_type='commerce.order.shipped.v1' AND (o.status IN ('queued','failed') OR (o.status='processing' AND o.updated_at<?)) AND NOT EXISTS (SELECT 1 FROM integration_inbox i WHERE i.organization_id=o.organization_id AND i.consumer='commerce-order-shipped-v1.portal' AND i.dedupe_key=o.event_key AND i.status='dead_letter') ORDER BY o.created_at,o.id LIMIT ?")
      .all(ctx.organizationId, staleBefore, limit);
    return rows.map(row => this.consumeShippingOne(ctx, row.id));
  }

  consumeShippingOne(ctx, outboxId) {
    requireRole(ctx.role, 'write');
    return this._tx(() => {
      const row = this.db.prepare('SELECT * FROM integration_outbox WHERE id=? AND organization_id=?').get(String(outboxId || ''), ctx.organizationId);
      if (!row) throw new Error('OUTBOX_NOT_FOUND');
      if (row.event_type !== 'commerce.order.shipped.v1') return { outboxId: row.id, outcome: 'ignored', reason: 'EVENT_TYPE_NOT_SUBSCRIBED' };
      if (row.status === 'delivered') return { outboxId: row.id, outcome: 'already_delivered' };
      const consumer = 'commerce-order-shipped-v1.portal';
      const dedupeKey = String(row.event_key);
      const priorInbox = this.db.prepare('SELECT id,status,aggregate_id FROM integration_inbox WHERE organization_id=? AND consumer=? AND dedupe_key=?')
        .get(ctx.organizationId, consumer, dedupeKey);
      if (priorInbox && priorInbox.status === 'dead_letter') return { outboxId: row.id, inboxId: priorInbox.id, outcome: 'dead_letter', orderId: priorInbox.aggregate_id };
      const staleBefore = new Date(Date.now() - 5 * 60 * 1000).toISOString();
      const claimed = this.db.prepare("UPDATE integration_outbox SET status='processing', attempts=attempts+1, updated_at=? WHERE id=? AND organization_id=? AND (status IN ('queued','failed') OR (status='processing' AND updated_at<?))")
        .run(stamp(), row.id, ctx.organizationId, staleBefore);
      if (claimed.changes !== 1) return { outboxId: row.id, outcome: 'not_claimable' };
      const t = stamp();
      let inbox = this.db.prepare('SELECT * FROM integration_inbox WHERE organization_id=? AND consumer=? AND dedupe_key=?')
        .get(ctx.organizationId, consumer, dedupeKey) || null;
      if (inbox && inbox.status === 'processed') {
        this.db.prepare("UPDATE integration_outbox SET status='delivered', delivered_at=?, updated_at=?, last_error=NULL WHERE id=? AND organization_id=?")
          .run(t, t, row.id, ctx.organizationId);
        return { outboxId: row.id, outcome: 'duplicate_suppressed', inboxId: inbox.id, orderId: inbox.aggregate_id };
      }
      this.db.exec('SAVEPOINT shipped_notification_apply');
      try {
        let envelope;
        try { envelope = JSON.parse(row.payload_json); } catch { throw new Error('EVENT_PAYLOAD_INVALID'); }
        if (!envelope || envelope.eventType !== row.event_type || envelope.eventType !== 'commerce.order.shipped.v1') throw new Error('EVENT_TYPE_UNSUPPORTED');
        if (String(envelope.organizationId || '') !== String(ctx.organizationId) || String(row.organization_id) !== String(ctx.organizationId)) throw new Error('EVENT_TENANT_MISMATCH');
        if (!envelope.orderId || String(envelope.orderId) !== String(row.aggregate_id)) throw new Error('EVENT_AGGREGATE_MISMATCH');
        const order = this.db.prepare('SELECT id,customer_id,status FROM sc_customer_orders WHERE id=? AND organization_id=?')
          .get(String(envelope.orderId), ctx.organizationId);
        if (!order || String(order.customer_id) !== String(envelope.customerId || '')) throw new Error('EVENT_CUSTOMER_MISMATCH');
        if (!['shipped','delivered'].includes(String(order.status))) throw new Error('ORDER_NOT_SHIPPED');
        const shipment = this.db.prepare('SELECT carrier,tracking_number,tracking_url,shipment_status FROM sc_shipments WHERE order_id=? AND organization_id=?')
          .get(order.id, ctx.organizationId);
        if (!shipment) throw new Error('SHIPMENT_NOT_FOUND');
        const notificationId = makeId('cpn');
        const tracking = shipment.tracking_number ? ' Tracking: ' + shipment.tracking_number + '.' : '';
        const body = 'Your order has shipped with ' + shipment.carrier + '.' + tracking;
        this.db.prepare('INSERT INTO sc_customer_portal_notifications (id,organization_id,customer_id,order_id,event_id,event_type,title,body,correlation_id,created_at,read_at) VALUES (?,?,?,?,?,?,?,?,?,?,NULL)')
          .run(notificationId, ctx.organizationId, order.customer_id, order.id, dedupeKey, row.event_type, 'Your order has shipped', body, String(envelope.correlationId || order.id), t);
        const payloadSha = sha256(row.payload_json);
        if (inbox) {
          this.db.prepare("UPDATE integration_inbox SET status='processed', attempts=attempts+1, last_error=NULL, processed_at=?, last_attempt_at=?, payload_sha256=? WHERE id=? AND organization_id=?")
            .run(t, t, payloadSha, inbox.id, ctx.organizationId);
        } else {
          const inboxId = makeId('inb');
          this.db.prepare('INSERT INTO integration_inbox (id,organization_id,consumer,event_id,event_type,aggregate_type,aggregate_id,dedupe_key,payload_sha256,payload_json,status,attempts,last_error,replay_count,first_received_at,last_attempt_at,processed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
            .run(inboxId, ctx.organizationId, consumer, dedupeKey, row.event_type, row.aggregate_type, order.id, dedupeKey, payloadSha, row.payload_json, 'processed', 1, null, 0, t, t, t);
          // Do not publish the new inbox identity to the outer retry handler until
          // the SAVEPOINT commits: a later timeline failure rolls this insert back.
          inbox = { id: inboxId, _pendingSavepointInsert: true };
        }
        this.db.prepare("UPDATE integration_outbox SET status='delivered', delivered_at=?, updated_at=?, last_error=NULL WHERE id=? AND organization_id=?")
          .run(t, t, row.id, ctx.organizationId);
        this.db.prepare('INSERT INTO sc_customer_order_events (id,organization_id,order_id,event_type,from_status,to_status,actor_type,actor_user_id,note,metadata_json,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
          .run(makeId('ordevt'), ctx.organizationId, order.id, 'shipment_notification_created', null, null, 'system', null,
            'customer_portal_notification_created', JSON.stringify({ notificationId, eventId: dedupeKey, correlationId: String(envelope.correlationId || order.id) }), t);
        this.db.exec('RELEASE SAVEPOINT shipped_notification_apply');
        return { outboxId: row.id, inboxId: inbox.id, notificationId, outcome: 'processed', orderId: order.id };
      } catch (error) {
        try { this.db.exec('ROLLBACK TO SAVEPOINT shipped_notification_apply'); this.db.exec('RELEASE SAVEPOINT shipped_notification_apply'); } catch { /* preserve the original delivery error */ }
        const code = errorCode(error);
        // The SAVEPOINT rollback may have removed an inbox row inserted by this
        // attempt. Re-read durable state instead of trusting an in-memory ID.
        inbox = this.db.prepare('SELECT * FROM integration_inbox WHERE organization_id=? AND consumer=? AND dedupe_key=?')
          .get(ctx.organizationId, consumer, dedupeKey) || null;
        const attempts = Number(inbox?.attempts || 0) + 1;
        const permanent = new Set(['EVENT_PAYLOAD_INVALID','EVENT_TYPE_UNSUPPORTED','EVENT_TENANT_MISMATCH','EVENT_AGGREGATE_MISMATCH','EVENT_CUSTOMER_MISMATCH','SHIPMENT_NOT_FOUND']);
        const dead = permanent.has(code) || attempts >= MAX_ATTEMPTS;
        if (inbox) {
          this.db.prepare('UPDATE integration_inbox SET status=?, attempts=?, last_error=?, last_attempt_at=? WHERE id=? AND organization_id=?')
            .run(dead ? 'dead_letter' : 'failed', attempts, code, t, inbox.id, ctx.organizationId);
        } else {
          const inboxId = makeId('inb');
          this.db.prepare('INSERT INTO integration_inbox (id,organization_id,consumer,event_id,event_type,aggregate_type,aggregate_id,dedupe_key,payload_sha256,payload_json,status,attempts,last_error,replay_count,first_received_at,last_attempt_at,processed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
            .run(inboxId, ctx.organizationId, consumer, dedupeKey, row.event_type, row.aggregate_type, row.aggregate_id, dedupeKey, sha256(row.payload_json), row.payload_json, dead ? 'dead_letter' : 'failed', attempts, code, 0, t, t, null);
        }
        this.db.prepare("UPDATE integration_outbox SET status='failed', last_error=?, updated_at=? WHERE id=? AND organization_id=?")
          .run(code, t, row.id, ctx.organizationId);
        const after = this.db.prepare('SELECT id FROM integration_inbox WHERE organization_id=? AND consumer=? AND dedupe_key=?')
          .get(ctx.organizationId, consumer, dedupeKey);
        return { outboxId: row.id, inboxId: after?.id || null, outcome: dead ? 'dead_letter' : 'retry_scheduled', error: code, attempts };
      }
    });
  }

  _validateEnvelope(row, ctx) {
    let envelope;
    try { envelope = JSON.parse(row.payload_json); } catch { throw new Error('EVENT_PAYLOAD_INVALID'); }
    if (!envelope || typeof envelope !== 'object' || Array.isArray(envelope)) throw new Error('EVENT_PAYLOAD_INVALID');
    if (envelope.eventType !== EVENT_TYPE || row.event_type !== EVENT_TYPE) throw new Error('EVENT_TYPE_UNSUPPORTED');
    if (envelope.tenantId !== ctx.organizationId || row.organization_id !== ctx.organizationId) throw new Error('EVENT_TENANT_MISMATCH');
    if (!envelope.eventId || String(envelope.eventId) !== String(row.event_key)) throw new Error('EVENT_PAYLOAD_INVALID');
    if (!envelope.aggregateId || String(envelope.aggregateId) !== String(row.aggregate_id)) throw new Error('EVENT_AGGREGATE_MISMATCH');
    if (!envelope.data || String(envelope.data.orderId) !== String(envelope.aggregateId)) throw new Error('EVENT_ORDER_MISMATCH');
    return envelope;
  }
}

module.exports = { CommerceOrderInboxConsumer, INBOX_CONSUMER, EVENT_TYPE, MAX_ATTEMPTS, PERMANENT_CODES };
