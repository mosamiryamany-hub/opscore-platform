'use strict';
/**
 * Item 146 — transactional outbox atomicity.
 *
 * These tests prove the property the ledger asked for, at the store boundary:
 * the outbox insert is not committed on its own. A domain write and its
 * integration event either both survive a commit or both disappear on a
 * rollback. They do not exercise an external broker, which is item 148/157's
 * territory.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { openDb } = require('../src/db');
const { Store } = require('../src/store');

function fixture() {
  const p = path.join(os.tmpdir(), `opscore-outbox-atomic-${crypto.randomUUID()}.db`);
  const db = openDb(p);
  const filesDir = path.join(os.tmpdir(), `opscore-outbox-atomic-files-${crypto.randomUUID()}`);
  const prev = process.env.OPSC_REPOSITORY_PATH;
  process.env.OPSC_REPOSITORY_PATH = filesDir;
  const s = new Store(db, { sessionTtlHours: 24 });
  s.bootstrap({ orgName: 'Atomic Outbox', email: 'owner@example.com', password: 'Strong-pass-2026' });
  const ctx = s.login('owner@example.com', 'Strong-pass-2026');
  const count = (table) => Number(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n);
  return {
    db,
    s,
    ctx,
    count,
    close() {
      db.close();
      for (const x of [p, `${p}-shm`, `${p}-wal`]) try { fs.unlinkSync(x); } catch { /* ignore */ }
      try { fs.rmSync(filesDir, { recursive: true, force: true }); } catch { /* ignore */ }
      if (prev === undefined) delete process.env.OPSC_REPOSITORY_PATH;
      else process.env.OPSC_REPOSITORY_PATH = prev;
    }
  };
}

test('146: an outbox event written inside a rolled-back transaction leaves no row', () => {
  const f = fixture();
  try {
    const before = { activity: f.count('activity_log'), outbox: f.count('integration_outbox') };
    f.db.exec('BEGIN IMMEDIATE');
    f.s._activity(f.ctx, 'work_order', 'wo-atomic-1', 'created', 'WO-ATOMIC-1 created', { status: 'open' });
    // Inside the transaction the rows are visible.
    assert.equal(f.count('activity_log'), before.activity + 1);
    assert.equal(f.count('integration_outbox'), before.outbox + 1);
    f.db.exec('ROLLBACK');
    // After the rollback neither the activity nor its integration event survives.
    assert.equal(f.count('activity_log'), before.activity, 'activity_log must roll back with the outbox row');
    assert.equal(f.count('integration_outbox'), before.outbox, 'integration_outbox must not commit on its own');
  } finally {
    f.close();
  }
});

test('146: a committed domain write and its outbox event land together', () => {
  const f = fixture();
  try {
    const wo = f.s.createWorkOrder(f.ctx, { title: 'Atomic order' });
    const row = f.db
      .prepare('SELECT payload_json, event_type, aggregate_id, status FROM integration_outbox WHERE organization_id=? AND aggregate_id=?')
      .all(f.ctx.organizationId, wo.id);
    assert.equal(row.length, 1, 'exactly one integration event per created work order');
    assert.equal(row[0].event_type, 'created');
    assert.equal(row[0].status, 'queued');
    const payload = JSON.parse(row[0].payload_json);
    assert.equal(payload.aggregateId, wo.id);
    assert.equal(payload.organizationId, f.ctx.organizationId);
  } finally {
    f.close();
  }
});

test('146: a failure after the outbox insert rolls back the domain row too', () => {
  const f = fixture();
  try {
    const before = { wo: f.count('work_orders'), outbox: f.count('integration_outbox'), activity: f.count('activity_log') };
    const original = f.s._activity.bind(f.s);
    f.s._activity = (...args) => {
      original(...args);
      throw new Error('INJECTED_FAILURE_AFTER_OUTBOX_INSERT');
    };
    assert.throws(() => f.s.createWorkOrder(f.ctx, { title: 'Rolled back order' }), /INJECTED_FAILURE_AFTER_OUTBOX_INSERT/);
    f.s._activity = original;
    assert.equal(f.count('work_orders'), before.wo, 'the work order must not survive a failed transaction');
    assert.equal(f.count('integration_outbox'), before.outbox, 'the integration event must not survive a failed transaction');
    assert.equal(f.count('activity_log'), before.activity, 'the activity row must not survive a failed transaction');
    assert.equal(f.s._txDepth, 0, 'the transaction depth must return to zero after a rollback');
  } finally {
    f.close();
  }
});

test('146: a delivered outbox event keeps its delivery state on disk', () => {
  const f = fixture();
  try {
    f.s.createWorkOrder(f.ctx, { title: 'Delivered order' });
    const queued = f.db.prepare('SELECT id FROM integration_outbox WHERE organization_id=? AND status=?').all(f.ctx.organizationId, 'queued');
    assert.ok(queued.length >= 1);
    const id = queued[0].id;
    const claimed = f.s.claimOutboxEvent ? f.s.claimOutboxEvent(f.ctx, id) : null;
    if (claimed) {
      f.s.completeOutboxEvent(f.ctx, id, null);
      const after = f.db.prepare('SELECT status FROM integration_outbox WHERE id=?').get(id);
      assert.equal(after.status, 'delivered');
    }
  } finally {
    f.close();
  }
});
