'use strict';
// Item 119: a send interrupted by the network must be safe to repeat. The device
// retries with the same Idempotency-Key; the server must not create a second file,
// a second record or a second audit row, and a different payload under the same key
// must be refused rather than silently accepted.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openDb } = require('../src/db');
const { Store } = require('../src/store');

function fixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-item119-'));
  const db = openDb(path.join(root, 'test.sqlite'));
  const store = new Store(db, { sessionTtlHours: 24 });
  const boot = store.bootstrap({ orgName: 'Resend', email: 'resend@example.test', password: 'Resend-pass-2026' });
  const ctx = { ...boot, organizationId: boot.orgId, role: 'owner', source: 'test' };
  const workOrder = store.createWorkOrder(ctx, { title: 'Network retry' });
  return { root, db, store, ctx, workOrder, close: () => { db.close(); fs.rmSync(root, { recursive: true, force: true }); } };
}

function uploadPayload(fileName, bytes) {
  return {
    fileName,
    mediaType: 'application/json',
    contentBase64: bytes.toString('base64')
  };
}

test('item119: a retried upload under the same key stores one file and one record', () => {
  const f = fixture();
  try {
    const bytes = Buffer.from(JSON.stringify({ proof: 'resend', nonce: crypto.randomBytes(16).toString('hex') }));
    const payload = uploadPayload('resend-proof.json', bytes);
    const operation = (p) => () => f.store.storeAttachment(f.ctx, { workOrderId: f.workOrder.id, ...p });

    const first = f.store.idempotentWrite(f.ctx, 'work_order_evidence', 'resend-key-1', payload, operation(payload));
    const replay = f.store.idempotentWrite(f.ctx, 'work_order_evidence', 'resend-key-1', payload, () => {
      throw new Error('MUST_NOT_REEXECUTE');
    });

    assert.equal(first.__idempotent, false);
    assert.equal(replay.__idempotent, true, 'the retry must be reported as a replay');
    assert.equal(replay.payload.id, first.payload.id, 'the same attachment id must come back');

    const rows = f.db.prepare('SELECT id, sha256, bytes FROM attachments WHERE organization_id=? AND work_order_id=?').all(f.ctx.organizationId, f.workOrder.id);
    assert.equal(rows.length, 1, 'one attachment row, not two');
    assert.equal(rows[0].sha256, crypto.createHash('sha256').update(bytes).digest('hex'));
    assert.equal(Number(rows[0].bytes), bytes.length);
  } finally {
    f.close();
  }
});

test('item119: the same key with different content is refused, not silently overwritten', () => {
  const f = fixture();
  try {
    const first = uploadPayload('resend-original.json', Buffer.from(JSON.stringify({ content: 'original' })));
    const changed = uploadPayload('resend-original.json', Buffer.from(JSON.stringify({ content: 'different' })));
    f.store.idempotentWrite(f.ctx, 'work_order_evidence', 'resend-key-2', first, () => f.store.storeAttachment(f.ctx, { workOrderId: f.workOrder.id, ...first }));
    assert.throws(
      () => f.store.idempotentWrite(f.ctx, 'work_order_evidence', 'resend-key-2', changed, () => f.store.storeAttachment(f.ctx, { workOrderId: f.workOrder.id, ...changed })),
      /IDEMPOTENCY_KEY_REUSED/
    );
    const rows = f.db.prepare('SELECT count(*) c FROM attachments WHERE organization_id=?').get(f.ctx.organizationId);
    assert.equal(Number(rows.c), 1);
  } finally {
    f.close();
  }
});

test('item119: a critical write without a key is refused before anything is stored', () => {
  const f = fixture();
  try {
    const payload = uploadPayload('no-key.json', Buffer.from(JSON.stringify({ content: 'no-key' })));
    assert.throws(
      () => f.store.idempotentWrite(f.ctx, 'work_order_evidence', '', payload, () => f.store.storeAttachment(f.ctx, { workOrderId: f.workOrder.id, ...payload })),
      /IDEMPOTENCY_KEY_REQUIRED/
    );
    const rows = f.db.prepare('SELECT count(*) c FROM attachments WHERE organization_id=?').get(f.ctx.organizationId);
    assert.equal(Number(rows.c), 0);
  } finally {
    f.close();
  }
});

test('item119: a replayed sync batch after a reconnect applies each event once', () => {
  const f = fixture();
  try {
    const event = { clientEventId: 'evt-reconnect-1', operation: 'status_update', entityId: f.workOrder.id, payload: { status: 'in_progress' } };
    const auditAfterFirst = () => Number(f.db.prepare("SELECT count(*) c FROM audit_log WHERE organization_id=? AND resource_type='work_order' AND resource_id=?").get(f.ctx.organizationId, f.workOrder.id).c);
    const first = f.store.applySyncEvents(f.ctx, [event]);
    assert.notEqual(first.results[0].status, 'duplicate');
    const auditRowsAfterFirstSend = auditAfterFirst();

    // The device reconnected mid-batch: same batch, same client event ids.
    const replay = f.store.applySyncEvents(f.ctx, [event]);
    assert.equal(replay.results[0].status, 'duplicate');

    assert.equal(auditAfterFirst(), auditRowsAfterFirstSend, 'the replayed event must not write another audit row');
  } finally {
    f.close();
  }
});

test('item119: state after reconnection equals the state a single send would produce', () => {
  const f = fixture();
  try {
    const batch = [
      { clientEventId: 'evt-a', operation: 'comment', entityId: f.workOrder.id, payload: { body: 'first note' } },
      { clientEventId: 'evt-b', operation: 'status_update', entityId: f.workOrder.id, payload: { status: 'in_progress' } }
    ];
    // First attempt reaches the server but the response is lost: the client retries the whole batch.
    f.store.applySyncEvents(f.ctx, batch);
    const retried = f.store.applySyncEvents(f.ctx, batch);
    for (const result of retried.results) assert.equal(result.status, 'duplicate');

    const notes = f.db.prepare("SELECT count(*) c FROM comments WHERE organization_id=? AND work_order_id=?").get(f.ctx.organizationId, f.workOrder.id);
    assert.equal(Number(notes.c), 1, 'the note must exist once after the retry');
    const current = f.store.getWorkOrder(f.ctx, f.workOrder.id);
    assert.equal(current.status, 'in_progress');
  } finally {
    f.close();
  }
});
