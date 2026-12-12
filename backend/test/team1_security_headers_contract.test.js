'use strict';
// Regression guard for the transport/document header contract implemented for
// the team-1 security scope (HSTS on app responses, COEP/CORP on documents).
// It fails if a future edit drops the headers, so the DAST finding cannot silently
// return.
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const assert = require('node:assert/strict');

const repoRoot = path.resolve(__dirname, '../..');
const serverSource = fs.readFileSync(path.join(repoRoot, 'backend', 'src', 'server.js'), 'utf8');
const vercelConfig = JSON.parse(fs.readFileSync(path.join(repoRoot, 'vercel.json'), 'utf8'));

test('app-served documents send Cross-Origin-Embedder-Policy and Cross-Origin-Resource-Policy', () => {
  const start = serverSource.indexOf('function sendFile(');
  assert.ok(start > -1, 'sendFile must exist');
  const end = serverSource.indexOf('res.writeHead(200, headers)', start);
  assert.ok(end > start, 'sendFile must write the assembled headers');
  const block = serverSource.slice(start, end);
  assert.match(block, /headers\['cross-origin-embedder-policy'\]\s*=\s*'credentialless'/, 'COEP must stay on document responses');
  assert.match(block, /headers\['cross-origin-resource-policy'\]\s*=\s*'same-origin'/, 'CORP must stay same-origin');
  assert.ok(!/cross-origin-embedder-policy'\]\s*=\s*'unsafe-none'/.test(serverSource), 'COEP must not be disabled');
});

test('production app responses keep HSTS and never send it on non-TLS local runs', () => {
  assert.match(serverSource, /if \(config\.nodeEnv === 'production'\)\s*\n\s*headers\['strict-transport-security'\] = 'max-age=31536000; includeSubDomains'/);
  const rule = vercelConfig.headers.find((entry) => entry.source === '/(.*)');
  assert.ok(rule, 'global Vercel header rule must exist');
  const hsts = rule.headers.find((header) => header.key.toLowerCase() === 'strict-transport-security');
  assert.equal(hsts.value, 'max-age=63072000; includeSubDomains; preload');
});

test('the edge header set still enforces frame, sniffing and referrer protections', () => {
  const rule = vercelConfig.headers.find((entry) => entry.source === '/(.*)');
  const byKey = new Map(rule.headers.map((header) => [header.key.toLowerCase(), header.value]));
  assert.equal(byKey.get('x-frame-options'), 'DENY');
  assert.equal(byKey.get('x-content-type-options'), 'nosniff');
  assert.equal(byKey.get('referrer-policy'), 'no-referrer');
  assert.equal(byKey.get('cross-origin-resource-policy'), 'same-origin');
  assert.ok(byKey.get('content-security-policy').includes("object-src 'none'"));
});
