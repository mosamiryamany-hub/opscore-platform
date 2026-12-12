'use strict';
// Item 89: a degraded instance must not look healthy. Before this the health route
// answered 200 with status "degraded" when the database probe failed, so the
// container healthcheck, the reverse proxy and an uptime poll all saw a healthy
// service while the database was unreachable.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const backend = path.join(__dirname, '..');
const server = fs.readFileSync(path.join(backend, 'src', 'server.js'), 'utf8');

function healthBlock() {
  const start = server.indexOf("if (req.method === 'GET' && url.pathname === '/api/health')");
  const end = server.indexOf("if (req.method === 'GET' && url.pathname === '/metrics')", start);
  assert.ok(start >= 0 && end > start, 'the health route must exist');
  return server.slice(start, end);
}

test('item89: a failed database probe answers 503, not 200', () => {
  const block = healthBlock();
  const failure = block.slice(block.indexOf('database.health_probe_failed'));
  assert.match(failure, /return json\(res, 503, \{ \.\.\.payload, ok: false, status: 'degraded' \}\)/,
    'the degraded branch must respond 503 with ok:false');
  assert.doesNotMatch(failure, /json\(res, 200, \{ \.\.\.payload, ok: false/,
    'the degraded branch must not answer 200');
});

test('item89: a healthy database still answers 200 with status healthy', () => {
  const block = healthBlock();
  assert.match(block, /db\.ping\(\);\s*\n\s*return json\(res, 200, payload\);/);
  assert.match(block, /status: 'healthy'/);
});

test('item89: the container healthcheck keys off the HTTP status, so 503 marks it unhealthy', () => {
  const dockerfile = fs.readFileSync(path.join(backend, 'docker', 'Dockerfile'), 'utf8');
  const healthcheck = dockerfile.split('\n').find((line) => line.startsWith('HEALTHCHECK'));
  assert.ok(healthcheck, 'the app image must declare a healthcheck');
  assert.match(healthcheck, /statusCode===200\?0:1/, 'a non-200 health answer must fail the healthcheck');
});

test('item89: the readiness poll used by the isolation suite tolerates a slow database', () => {
  const matrix = fs.readFileSync(path.join(backend, 'test', 'tenant-isolation-matrix.test.js'), 'utf8');
  assert.match(matrix, /if \(resp\.ok\) return resolve\(\);/, 'readiness must keep polling while the answer is not ok');
  assert.match(matrix, /SERVER_READY_TIMEOUT/, 'readiness must time out rather than hang');
});
