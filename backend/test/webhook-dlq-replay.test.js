'use strict';
const test = require('node:test');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { replayDeadLetter, assertAdmin } = require('../src/webhook-dlq-replay');

const ORG = 'org_alpha';
const ID = 'whd_ci_worker_dlq';
const dead = { id: ID, organization_id: ORG, status: 'dead_letter', attempts: 6, max_attempts: 6, dead_lettered_at: '2026-11-28T10:00:00Z' };

function fakeClient(behaviour = {}) {
  const calls = [];
  return {
    calls,
    async query(sql, params) {
      calls.push({ sql, params });
      if (/FROM public\.webhook_deliveries/.test(sql)) return { rows: behaviour.selectRows || [], rowCount: (behaviour.selectRows || []).length };
      if (/UPDATE public\.webhook_deliveries/.test(sql)) return { rows: behaviour.updateApplied === false ? [] : [{ id: ID }], rowCount: behaviour.updateApplied === false ? 0 : 1 };
      if (/pg_advisory_xact_lock/.test(sql)) return { rows: [], rowCount: 1 };
      if (/FROM public\.audit_log/.test(sql)) return { rows: behaviour.auditRows || [], rowCount: (behaviour.auditRows || []).length };
      if (/INSERT INTO public\.audit_log/.test(sql)) {
        if (behaviour.auditFails) throw new Error('AUDIT_INSERT_FAILED');
        return { rows: [], rowCount: 1 };
      }
      throw new Error('UNEXPECTED_SQL:' + sql.slice(0, 60));
    }
  };
}

const admin = { id: 'user_1', role: 'admin' };

test('non-admin roles cannot replay dead letters', () => {
  for (const role of ['member', 'viewer', 'technician', '']) {
    assert.throws(() => assertAdmin({ id: 'u', role }), /WEBHOOK_DLQ_REPLAY_FORBIDDEN/);
  }
  assert.throws(() => assertAdmin({ id: 'u', role: 'admin', disabled: true }), /WEBHOOK_DLQ_REPLAY_FORBIDDEN/);
});

test('owner replay re-queues one row and writes canonical audit_log fields on the same client', async () => {
  const client = fakeClient({ selectRows: [dead] });
  const result = await replayDeadLetter({ client, actor: { id: 'user_9', role: 'owner' }, organizationId: ORG, deliveryId: ID, reason: 'vendor fixed endpoint' });
  assert.equal(result.status, 'REQUEUED');
  assert.equal(result.actorId, 'user_9');
  const audit = client.calls.find(c => /INSERT INTO public\.audit_log/.test(c.sql));
  assert.ok(audit);
  assert.match(audit.sql, /actor_user_id.*resource_type.*metadata_json.*previous_hash.*event_hash/);
  assert.equal(audit.params[2], 'user_9');
  assert.equal(audit.params[3], 'webhook_delivery.replayed');
  assert.match(String(audit.params[6]), /vendor fixed endpoint/);
  assert.match(audit.params[9], /^[0-9a-f]{64}$/);
  const canonical = JSON.stringify({
    organization_id: ORG,
    actor_user_id: 'user_9',
    action: 'webhook_delivery.replayed',
    resource_type: 'webhook_delivery',
    resource_id: ID,
    metadata: JSON.parse(audit.params[6]),
    created_at: audit.params[7]
  });
  const expectedAuditDigest = crypto.createHash('sha256')
    .update(String(audit.params[8] || '') + canonical)
    .digest('hex');
  assert.equal(audit.params[9], expectedAuditDigest, 'stored digest must bind the previous hash and canonical audit event');
  assert.ok(client.calls.findIndex(c => /UPDATE public\.webhook_deliveries/.test(c.sql)) < client.calls.findIndex(c => /INSERT INTO public\.audit_log/.test(c.sql)));
  assert.match(client.calls.find(c => /FROM public\.webhook_deliveries/.test(c.sql)).sql, /FOR UPDATE/);
});

test('audit insertion failure propagates so the signed transaction wrapper can roll back', async () => {
  const client = fakeClient({ selectRows: [dead], auditFails: true });
  await assert.rejects(() => replayDeadLetter({ client, actor: admin, organizationId: ORG, deliveryId: ID }), /AUDIT_INSERT_FAILED/);
});

test('missing or foreign-tenant delivery is refused before writes', async () => {
  const missing = fakeClient({ selectRows: [] });
  await assert.rejects(() => replayDeadLetter({ client: missing, actor: admin, organizationId: ORG, deliveryId: ID }), /WEBHOOK_DLQ_DELIVERY_NOT_FOUND/);
  assert.equal(missing.calls.filter(c => /^\s*(?:UPDATE|INSERT)\b/i.test(c.sql)).length, 0);
  const foreign = fakeClient({ selectRows: [{ ...dead, organization_id: 'org_other' }] });
  await assert.rejects(() => replayDeadLetter({ client: foreign, actor: admin, organizationId: ORG, deliveryId: ID }), /WEBHOOK_DLQ_TENANT_MISMATCH/);
  assert.equal(foreign.calls.filter(c => /^\s*(?:UPDATE|INSERT)\b/i.test(c.sql)).length, 0);
});

test('live deliveries are not replayable', async () => {
  const client = fakeClient({ selectRows: [{ ...dead, status: 'processing', dead_lettered_at: null }] });
  await assert.rejects(() => replayDeadLetter({ client, actor: admin, organizationId: ORG, deliveryId: ID }), /WEBHOOK_DLQ_DELIVERY_NOT_DEAD_LETTERED/);
});

test('lost update is not reported as success', async () => {
  const client = fakeClient({ selectRows: [dead], updateApplied: false });
  await assert.rejects(() => replayDeadLetter({ client, actor: admin, organizationId: ORG, deliveryId: ID }), /WEBHOOK_DLQ_REPLAY_NOT_APPLIED/);
});

test('malformed identifiers and unscoped pools fail closed', async () => {
  const client = fakeClient();
  await assert.rejects(() => replayDeadLetter({ client, actor: admin, organizationId: 'bad\norg', deliveryId: ID }), /WEBHOOK_DLQ_ORGANIZATION_INVALID/);
  await assert.rejects(() => replayDeadLetter({ client, actor: admin, organizationId: ORG, deliveryId: 'bad/id' }), /WEBHOOK_DLQ_DELIVERY_ID_INVALID/);
  await assert.rejects(() => replayDeadLetter({ pool: { connect() {} }, actor: admin, organizationId: ORG, deliveryId: ID }), /WEBHOOK_DLQ_SIGNED_CLIENT_REQUIRED/);
});

test('DLQ route resolves a session without invoking the generic API-key authenticator', () => {
  const serverSource = fs.readFileSync(path.join(__dirname, '../src/server.js'), 'utf8');
  const helperStart = serverSource.indexOf('function signedSessionCtx(req) {');
  const helperEnd = serverSource.indexOf('function requireScope(c, scope) {', helperStart);
  assert.ok(helperStart >= 0 && helperEnd > helperStart);
  const helper = serverSource.slice(helperStart, helperEnd);
  assert.match(helper, /const session = store\.session\(raw\)/);
  assert.doesNotMatch(helper, /authenticateApiKey/);
  assert.match(helper, /session\.sessionId/);
});

test('HTTP DLQ replay is session-only and rejects API-key principals before opening the signed transaction', () => {
  const serverSource = fs.readFileSync(path.join(__dirname, '../src/server.js'), 'utf8');
  const routeStart = serverSource.indexOf("const webhookReplay = url.pathname.match");
  assert.notEqual(routeStart, -1, 'DLQ replay route must remain registered');
  const routeEnd = serverSource.indexOf(
    "if (req.method === 'POST' && url.pathname === '/api/v1/webhook-deliveries/deliver')",
    routeStart
  );
  assert.ok(routeEnd > routeStart, 'DLQ replay route must have a bounded source section');
  const route = serverSource.slice(routeStart, routeEnd);
  assert.match(route, /const dlqSession = signedSessionCtx\(req\)/);
  assert.match(route, /!dlqSession \|\| store\.db\?\.engine !== 'postgres'/);
  assert.match(route, /withSignedTenantClient\(/);
  assert.match(route, /client => replayDeadLetter\(/);
  assert.doesNotMatch(route, /requireScope\(c,\s*['"]admin['"]\)/);
});
