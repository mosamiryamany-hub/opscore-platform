'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const serverSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'server.js'), 'utf8');
const configSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'branding-config.js'), 'utf8');

test('public branding endpoint is GET-only and serves a fail-closed allowlisted config', () => {
  const at = serverSource.indexOf("url.pathname === '/api/public/branding'");
  assert.ok(at >= 0, 'GET /api/public/branding must be wired in server.js');
  const block = serverSource.slice(at, at + 1100);
  assert.match(block, /req\.method === 'GET'/);
  assert.match(block, /METHOD_NOT_ALLOWED/);
  assert.match(block, /loadBranding\(\)/);
  assert.match(block, /BRANDING_UNAVAILABLE/);
  assert.match(block, /cache-control.*public, max-age=60/);
  assert.match(configSource, /Object\.freeze\(/);
  assert.doesNotMatch(block, /req\.headers\.authorization/i);
});

test('server branding response does not expose tenant, database or secret context', () => {
  const at = serverSource.indexOf("url.pathname === '/api/public/branding'");
  const block = serverSource.slice(at, at + 1100);
  assert.doesNotMatch(block, /requireCtx|organizationId|databaseUrl|password|POSTGRES_/i);
});
