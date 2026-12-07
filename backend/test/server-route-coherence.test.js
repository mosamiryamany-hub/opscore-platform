'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const serverPath = path.resolve(__dirname, '../src/server.js');
const storePath = path.resolve(__dirname, '../src/store.js');
const server = fs.readFileSync(serverPath, 'utf8');
const store = fs.readFileSync(storePath, 'utf8');

function exactRouteRegistrations(source) {
  const pattern = /req\\.method\\s*===\\s*['"]([A-Z]+)['"]\\s*&&\\s*url\\.pathname\\s*===\\s*['"]([^'"]+)['"]/g;
  const routes = [];
  let match;
  while ((match = pattern.exec(source)) !== null) {
    routes.push({ key: match[1] + ' ' + match[2], offset: match.index });
  }
  return routes;
}

test('server has no duplicate exact method/path route registrations', () => {
  const grouped = new Map();
  for (const route of exactRouteRegistrations(server)) {
    if (!grouped.has(route.key)) grouped.set(route.key, []);
    grouped.get(route.key).push(route.offset);
  }
  const duplicates = [...grouped.entries()].filter(([, offsets]) => offsets.length > 1);
  assert.deepEqual(duplicates, [], 'duplicate route handlers shadow later handlers');
});

test('audit verification route calls the implemented Store method exactly once', () => {
  assert.equal((server.match(/url\\.pathname === '\/api\/v1\/audit\/verify'/g) || []).length, 1);
  assert.match(server, /url\\.pathname === '\/api\/v1\/audit\/verify'[\\s\\S]{0,100}store\\.verifyAuditChain\\(c\\)/);
  assert.doesNotMatch(server, /store\\.auditChainVerification\\s*\\(/);
  assert.match(store, /verifyAuditChain\\(ctx\\)\\s*\\{/);
});

test('search route calls the implemented unified search method exactly once', () => {
  assert.equal((server.match(/url\\.pathname === '\/api\/v1\/search'/g) || []).length, 1);
  assert.match(server, /url\\.pathname === '\/api\/v1\/search'[\\s\\S]{0,220}store\\.unifiedSearch\\(c/);
  assert.doesNotMatch(server, /store\\.universalSearch\\s*\\(/);
  assert.match(store, /unifiedSearch\\(ctx, q\\)\\s*\\{/);
});
