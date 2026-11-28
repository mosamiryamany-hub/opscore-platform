'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { replayDeadLetter, assertAdmin } = require('../src/webhook-dlq-replay');

const ORG = 'org_alpha';
const ID = '4f3d2c1b-0000-4000-8000-1234567890ab';

function fakePool(behaviour) {
  const calls = [];
  return {
    calls,
    async query(sql, params) {
      calls.push({ sql, params });
      if (/FROM public\.webhook_deliveries/.test(sql)) return { rows: behaviour.selectRows || [], rowCount: (behaviour.selectRows || []).length };
      if (/UPDATE public\.webhook_deliveries/.test(sql)) return { rows: [{ id: ID, organization_id: ORG, status: 'queued' }], rowCount: behaviour.updateApplied === false ? 0 : 1 };
      if (/INSERT INTO opscore_security\.audit_log/.test(sql)) return { rows: [], rowCount: 1 };
      throw new Error('UNEXPECTED_SQL:' + sql.slice(0, 40));
    }
  };
}

const admin = { id: 'user_1', roles: ['admin'] };

test('non-admin roles cannot replay dead letters', () => {
  for (const roles of [['member'], ['viewer'], ['technician'], []]) {
    assert.throws(() => assertAdmin({ id: 'u', roles }), /WEBHOOK_DLQ_REPLAY_FORBIDDEN/);
  }
  assert.throws(() => assertAdmin({ id: 'u', roles: ['admin'], disabled: true }), /WEBHOOK_DLQ_REPLAY_FORBIDDEN/);
});

test('owner replay re-queues one row and writes an audit entry', async () => {
  const pool = fakePool({ selectRows: [{ id: ID, organization_id: ORG, status: 'dead_letter', attempts: 6, max_attempts: 6, dead_lettered_at: '2026-11-28T10:00:00Z' }] });
  const result = await replayDeadLetter({ pool, actor: { id: 'user_9', roles: ['owner'] }, organizationId: ORG, deliveryId: ID, reason: 'vendor fixed endpoint' });
  assert.equal(result.status, 'REQUEUED');
  assert.equal(result.actorId, 'user_9');
  const audit = pool.calls.filter((c) => /audit_log/.test(c.sql));
  assert.equal(audit.length, 1, 'exactly one audit row per replay');
  assert.equal(audit[0].params[2], 'owner');
  assert.match(String(audit[0].params[4]), /vendor fixed endpoint/);
  const update = pool.calls.find((c) => /UPDATE public\.webhook_deliveries/.test(c.sql));
  assert.match(update.sql, /dead_lettered_at IS NOT NULL/);
  assert.deepEqual(update.params.slice(0, 2), [ID, ORG]);
});

test('unknown or foreign-tenant deliveries are refused before any write', async () => {
  const empty = fakePool({ selectRows: [] });
  await assert.rejects(() => replayDeadLetter({ pool: empty, actor: admin, organizationId: ORG, deliveryId: ID }), /WEBHOOK_DLQ_DELIVERY_NOT_FOUND/);
  assert.equal(empty.calls.filter((c) => /UPDATE|INSERT/.test(c.sql)).length, 0);

  const foreign = fakePool({ selectRows: [{ id: ID, organization_id: 'org_other', status: 'dead_letter', dead_lettered_at: '2026-11-28T10:00:00Z' }] });
  await assert.rejects(() => replayDeadLetter({ pool: foreign, actor: admin, organizationId: ORG, deliveryId: ID }), /WEBHOOK_DLQ_TENANT_MISMATCH/);
  assert.equal(foreign.calls.filter((c) => /UPDATE|INSERT/.test(c.sql)).length, 0);
});

test('live deliveries are not replayable', async () => {
  const pool = fakePool({ selectRows: [{ id: ID, organization_id: ORG, status: 'processing', dead_lettered_at: null }] });
  await assert.rejects(() => replayDeadLetter({ pool, actor: admin, organizationId: ORG, deliveryId: ID }), /WEBHOOK_DLQ_DELIVERY_NOT_DEAD_LETTERED/);
});

test('a lost update surfaces instead of a silent success', async () => {
  const pool = fakePool({ selectRows: [{ id: ID, organization_id: ORG, status: 'dead_letter', dead_lettered_at: '2026-11-28T10:00:00Z' }], updateApplied: false });
  await assert.rejects(() => replayDeadLetter({ pool, actor: admin, organizationId: ORG, deliveryId: ID }), /WEBHOOK_DLQ_REPLAY_NOT_APPLIED/);
});

test('malformed identifiers are rejected', async () => {
  const pool = fakePool({ selectRows: [] });
  await assert.rejects(() => replayDeadLetter({ pool, actor: admin, organizationId: 'bad\norg', deliveryId: ID }), /WEBHOOK_DLQ_ORGANIZATION_INVALID/);
  await assert.rejects(() => replayDeadLetter({ pool, actor: admin, organizationId: ORG, deliveryId: 'not-a-uuid' }), /WEBHOOK_DLQ_DELIVERY_ID_INVALID/);
});
