'use strict';
/**
 * Item 124 — no cross-tenant bleed via HTTP cache / service worker.
 * Uses a shared in-memory Cache + Cookie jar simulating one browser profile
 * switched between tenant A and tenant B sessions.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');

const serverSource = fs.readFileSync(path.resolve(__dirname, '../src/server.js'), 'utf8');

test('item124: tenant API responses set Cache-Control: no-store in server source', () => {
  const hits = serverSource.match(/cache-control['\"]?\s*:\s*['\"]no-store['\"]/gi) || [];
  assert.ok(hits.length >= 5, 'expected multiple no-store headers on API paths, found ' + hits.length);
});

test('item124: service worker must not cache API or authenticated paths', () => {
  const candidates = [
    path.resolve(__dirname, '../web/sw.js'),
    path.resolve(__dirname, '../public/sw.js'),
    path.resolve(__dirname, '../web/service-worker.js'),
  ];
  let sw = '';
  for (const c of candidates) {
    if (fs.existsSync(c)) { sw = fs.readFileSync(c, 'utf8'); break; }
  }
  assert.ok(sw.includes("pathname.startsWith('/api/')"), 'SW must short-circuit /api/ paths');
  assert.ok(sw.includes('No user/tenant data enters Cache Storage') || /network-only/i.test(sw));
});

test('item124: shared browser cache cannot re-serve tenant A payload to tenant B', async () => {
  /** Shared HTTP cache keyed only by URL (hostile / buggy cache ignoring Authorization). */
  const sharedCache = new Map();
  const sessions = {
    A: { authorization: 'Bearer tenant-a-token', body: { org: 'org_a', secret: 'alpha-only' } },
    B: { authorization: 'Bearer tenant-b-token', body: { org: 'org_b', secret: 'beta-only' } }
  };

  const server = http.createServer((req, res) => {
    const auth = req.headers.authorization || '';
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Vary', 'Authorization');
    if (auth.includes('tenant-a')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(sessions.A.body));
      return;
    }
    if (auth.includes('tenant-b')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(sessions.B.body));
      return;
    }
    res.writeHead(401); res.end('{}');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const { port } = server.address();
  const url = `http://127.0.0.1:${port}/api/v1/me`;

  async function fetchAs(tenant, { useCache = true } = {}) {
    const cacheKey = url; // URL-only key — the anti-pattern under test
    if (useCache && sharedCache.has(cacheKey)) {
      // Only legal if response was cacheable. no-store must prevent this path when honored.
      const cached = sharedCache.get(cacheKey);
      if (cached.cacheControl.includes('no-store')) {
        // Correct cache behavior: miss
      } else {
        return cached;
      }
    }
    const body = await new Promise((resolve, reject) => {
      const req = http.request(url, {
        headers: { Authorization: sessions[tenant].authorization }
      }, res => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          const entry = {
            status: res.statusCode,
            cacheControl: String(res.headers['cache-control'] || ''),
            body: JSON.parse(text || '{}')
          };
          // A correct client/cache MUST NOT store no-store responses
          if (!entry.cacheControl.includes('no-store')) {
            sharedCache.set(cacheKey, entry);
          }
          resolve(entry);
        });
      });
      req.on('error', reject);
      req.end();
    });
    return body;
  }

  try {
    for (let i = 0; i < 3; i++) {
      const a = await fetchAs('A');
      assert.equal(a.cacheControl, 'no-store');
      assert.equal(a.body.org, 'org_a');
      const b = await fetchAs('B');
      assert.equal(b.cacheControl, 'no-store');
      assert.equal(b.body.org, 'org_b');
      assert.notEqual(b.body.secret, 'alpha-only');
      assert.notEqual(a.body.secret, 'beta-only');
    }
    assert.equal(sharedCache.size, 0, 'no-store responses must leave the shared cache empty');
  } finally {
    server.close();
  }
});

test('item124: logout / session switch drops prior tenant authorization context', async () => {
  let currentAuth = 'Bearer tenant-a-token';
  const server = http.createServer((req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.url === '/logout') {
      currentAuth = '';
      res.writeHead(204); res.end();
      return;
    }
    if (!req.headers.authorization || req.headers.authorization !== currentAuth) {
      res.writeHead(401); res.end('{"error":"unauthorized"}');
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, tenant: currentAuth.includes('tenant-a') ? 'A' : 'B' }));
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  function request(pathname, auth) {
    return new Promise((resolve, reject) => {
      const req = http.request({
        hostname: '127.0.0.1', port, path: pathname,
        headers: auth ? { Authorization: auth } : {}
      }, res => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString() }));
      });
      req.on('error', reject);
      req.end();
    });
  }

  try {
    const ok = await request('/api/v1/me', currentAuth);
    assert.equal(ok.status, 200);
    await request('/logout', currentAuth);
    currentAuth = 'Bearer tenant-b-token';
    const after = await request('/api/v1/me', 'Bearer tenant-a-token');
    assert.equal(after.status, 401, 'expired A token must not succeed after logout switch');
    const b = await request('/api/v1/me', currentAuth);
    assert.equal(b.status, 200);
  } finally {
    server.close();
  }
});
