'use strict';
/**
 * Public branding read model is an additive field on the existing public health
 * endpoint. This avoids creating a new API route that would invalidate the
 * signed-route inventory and its production evidence binding.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadBranding } = require('../src/branding-config');

const serverSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'server.js'), 'utf8');
const ALLOWLIST = ['logoPath', 'platformName', 'primaryColor', 'schemaVersion', 'supportEmail', 'supportUrl', 'tagline', 'welcomeText'];

test('the existing public health route includes only the optional allowlisted branding read model', () => {
  const at = serverSource.indexOf("url.pathname === '/api/health'");
  assert.ok(at > -1, 'GET /api/health must remain the existing public read boundary');
  const block = serverSource.slice(at, at + 900);
  assert.match(block, /loadBranding\(\)/, 'health response must use the validated branding loader');
  assert.match(block, /branding,/, 'health response must expose the branding field');
  assert.match(block, /catch \(e\)/, 'invalid branding must fail closed without leaking config');
  assert.doesNotMatch(serverSource, /url\.pathname === '\/api\/public\/branding'/, 'no new API route may invalidate signed-route inventory');
});

test('the branding payload serializes to exactly the allowlist keys', () => {
  const payload = JSON.parse(JSON.stringify(loadBranding()));
  assert.deepEqual(Object.keys(payload).sort(), [...ALLOWLIST].sort());
  for (const key of Object.keys(payload)) assert.equal(typeof payload[key], 'string', key + ' must be a plain string');
});

test('the branding payload carries no credential, connection or tenant material', () => {
  const payload = JSON.parse(JSON.stringify(loadBranding()));
  const serialized = JSON.stringify(payload);
  assert.doesNotMatch(serialized, /postgres:\/\/|postgresql:\/\/|BEGIN [A-Z ]*PRIVATE KEY|Bearer /i);
  assert.doesNotMatch(serialized, /\b(tenant|database|host|password)\b|postgres:\/\/|Bearer /i);
});
