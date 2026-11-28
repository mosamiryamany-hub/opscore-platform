'use strict';
/**
 * Idempotent delivery against a LOCAL mock receiver only. No network egress:
 * the server binds to 127.0.0.1 on an ephemeral port, so this proves dedupe
 * behaviour without touching the public internet or a real tenant endpoint.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');

function idempotencyKey(organizationId, deliveryId) {
  return crypto.createHash('sha256').update(organizationId + ':' + deliveryId).digest('hex');
}

async function withReceiver(handler, fn) {
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    return await fn('http://127.0.0.1:' + port + '/hook');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test('the same delivery replayed twice produces one receiver-side effect', async () => {
  const seen = new Map();
  let posts = 0;
  await withReceiver((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      posts += 1;
      const key = req.headers['idempotency-key'];
      if (!key) { res.writeHead(400).end(); return; }
      if (seen.has(key)) { res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ duplicate: true })); return; }
      seen.set(key, body);
      res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ duplicate: false }));
    });
  }, async (url) => {
    const key = idempotencyKey('org_alpha', '4f3d2c1b-0000-4000-8000-1234567890ab');
    const send = () => fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': key }, body: JSON.stringify({ event: 'work_order.updated', id: 7 }) });
    const first = await (await send()).json();
    const second = await (await send()).json();
    assert.equal(first.duplicate, false);
    assert.equal(second.duplicate, true);
    assert.equal(posts, 2, 'both attempts reach the receiver');
    assert.equal(seen.size, 1, 'exactly one unique effect was applied');
  });
});

test('idempotency keys are stable per delivery and distinct across tenants', () => {
  const a = idempotencyKey('org_alpha', 'id-1');
  const b = idempotencyKey('org_alpha', 'id-1');
  const c = idempotencyKey('org_beta', 'id-1');
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.match(a, /^[0-9a-f]{64}$/);
});
