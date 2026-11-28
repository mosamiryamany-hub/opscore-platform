'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { replayDeadLetter, assertAdmin } = require('../src/webhook-dlq-replay');

const ORG = 'org_alpha';
const ID = '4f3d2c1b-0000-4000-8000-1234567890ab';

function fakePool(behaviour = {}) {
  const calls = [];
  const client = {
    async query(sql, params) {
      calls.push({ sql, params });
      if (sql === 'BEGIN' || sql === 'COMMIT' || sql === 'ROLLBACK') return { rows: [], rowCount: null };
      if (/FROM public\.webhook_deliveries/.test(sql)) return { rows: behaviour.selectRows || [], rowCount: (behaviour.selectRows || []).length };
      if (/UPDATE public\.webhook_deliveries/.test(sql)) {
        if (behaviour.updateApplied === false) return { rows: [], rowCount: 0 };
        return { rows: [{ id: ID }], rowCount: 1 };
      }
      if (/FROM public\.audit_log/.test(sql)) return { rows: behaviour.auditRows || [], rowCount: (behaviour.auditRows || []).length };
      if (/INSERT INTO public\.audit_log/.test(sql)) {
        if (behaviour.auditFails) throw new Error('AUDIT_INSERT_FAILED');
        return { rows: [], rowCount: 1 };
      }
      throw new Error('UNEXPECTED_SQL:' + sql.slice(0, 60));
    },
    release() { calls.push({ sql: 'RELEASE' }); }
  };
  return { calls, async connect() { return client; } };
}

const admin = { id: 'user_1', role: 'admin' };
const dead = { id: ID, organization_id: ORG, status: 'dead_letter', attempts: 6, max_attempts: 6, dead_lettered_at: '2026-11-28T10:00:00Z' };

test('non-admin roles cannot replay dead letters', () => {
  for (const role of ['member', 'viewer', 'technician', '']) {
    assert.throws(() => assertAdmin({ id: 'u', role }), /WEBHOOK_DLQ_REPLAY_FORBIDDEN/);
  }
  assert.throws(() => assertAdmin({ id: 'u', role: 'admin', disabled: true }), /WEBHOOK_DLQ_REPLAY_FORBIDDEN/);
});

test('owner replay re-queues one row and writes the canonical audit_log schema in one transaction', async () => {
  const pool = fakePool({ selectRows: [dead] });
  const result = await replayDeadLetter({ pool, actor: { id: 'user_9', role: 'owner' }, organizationId: ORG, deliveryId: ID, reason: 'vendor fixed endpoint' });
  assert.equal(result.status, 'REQUEUED');
  assert.equal(result.actorId, 'user_9');
  const sql = pool.calls.map(c => c.sql);
  assert.deepEqual(sql.filter(x => ['BEGIN','COMMIT','ROLLBACK'].includes(x)), ['BEGIN','COMMIT']);
  const audit = pool.calls.find(c => /INSERT INTO public\.audit_log/.test(c.sql));
  assert.ok(audit);
  assert.match(audit.sql, /actor_user_id.*resource_type.*metadata_json.*previous_hash.*event_hash/);
  assert.equal(audit.params[2], 'user_9');
  assert.equal(audit.params[3], 'webhook_delivery.replayed');
  assert.match(String(audit.params[6]), /vendor fixed endpoint/);
  assert.match(audit.params[9], /^[0-9a-f]{64}$/);
  assert.ok(sql.indexOf('UPDATE public.webhook_deliveries') < sql.indexOf('INSERT INTO public.audit_log'));
});

test('audit insertion failure rolls the delivery update back', async () => {
  const pool = fakePool({ selectRows: [dead], auditFails: true });
  await assert.rejects(() => replayDeadLetter({ pool, actor: admin, organizationId: ORG, deliveryId: ID }), /AUDIT_INSERT_FAILED/);
  assert.ok(pool.calls.some(c => c.sql === 'ROLLBACK'));
  assert.ok(!pool.calls.some(c => c.sql === 'COMMIT'));
});

test('unknown delivery is refused without writes and transaction is rolled back', async () => {
  const pool = fakePool({ selectRows: [] });
  await assert.rejects(() => replayDeadLetter({ pool, actor: admin, organizationId: ORG, deliveryId: ID }), /WEBHOOK_DLQ_DELIVERY_NOT_FOUND/);
  assert.ok(pool.calls.some(c => c.sql === 'ROLLBACK'));
  assert.equal(pool.calls.filter(c => /UPDATE|INSERT/.test(c.sql)).length, 0);
});

test('live deliveries are not replayable', async () => {
  const pool = fakePool({ selectRows: [{ ...dead, status: 'processing', dead_lettered_at: null }] });
  await assert.rejects(() => replayDeadLetter({ pool, actor: admin, organizationId: ORG, deliveryId: ID }), /WEBHOOK_DLQ_DELIVERY_NOT_DEAD_LETTERED/);
  assert.ok(pool.calls.some(c => c.sql === 'ROLLBACK'));
});

test('a lost update surfaces instead of a silent success', async () => {
  const pool = fakePool({ selectRows: [dead], updateApplied: false });
  await assert.rejects(() => replayDeadLetter({ pool, actor: admin, organizationId: ORG, deliveryId: ID }), /WEBHOOK_DLQ_REPLAY_NOT_APPLIED/);
  assert.ok(pool.calls.some(c => c.sql === 'ROLLBACK'));
});

test('malformed identifiers are rejected before acquiring a connection', async () => {
  let acquired = false;
  const pool = { async connect() { acquired = true; throw new Error('unexpected'); } };
  await assert.rejects(() => replayDeadLetter({ pool, actor: admin, organizationId: 'bad\norg', deliveryId: ID }), /WEBHOOK_DLQ_ORGANIZATION_INVALID/);
  await assert.rejects(() => replayDeadLetter({ pool, actor: admin, organizationId: ORG, deliveryId: 'not-a-uuid' }), /WEBHOOK_DLQ_DELIVERY_ID_INVALID/);
  assert.equal(acquired, false);
});
