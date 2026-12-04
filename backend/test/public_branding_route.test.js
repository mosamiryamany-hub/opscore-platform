'use strict';
/**
 * Contract for GET /api/public/branding.
 *
 * The route must stay public (no bearer token, no API key, no tenant context)
 * and must return only the explicit allowlist from branding.config.json.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadBranding } = require('../src/branding-config');

const serverSource = fs.readFileSync(path.join(__dirname, '..', 'src', 'server.js'), 'utf8');
const ALLOWLIST = ['logoPath', 'platformName', 'primaryColor', 'schemaVersion', 'supportEmail', 'supportUrl', 'tagline', 'welcomeText'];

test('the public branding route is wired and serves the allowlisted read model', () => {
  const at = serverSource.indexOf("url.pathname === '/api/public/branding'");
  assert.ok(at > -1, 'GET /api/public/branding must be wired in server.js');
  const block = serverSource.slice(at, at + 700);
  assert.match(block, /req\.method === 'GET'/, 'branding read model is GET-only');
  assert.match(block, /loadBranding\(\)/, 'the route must serve loadBranding() output');
  assert.match(block, /json\(res, 200/, 'the route must answer 200');
  assert.doesNotMatch(block, /req\.headers\.authorization/i, 'the public route must not read a bearer token');
});

test('the branding payload serializes to exactly the allowlist keys', () => {
  const payload = JSON.parse(JSON.stringify(loadBranding()));
  assert.deepEqual(Object.keys(payload).sort(), [...ALLOWLIST].sort());
  for (const key of Object.keys(payload)) {
    assert.equal(typeof payload[key], 'string', key + ' must be a plain string');
  }
});

test('the branding payload carries no credential, connection or tenant material', () => {
  const payload = JSON.parse(JSON.stringify(loadBranding()));
  const serialized = JSON.stringify(payload);
  assert.doesNotMatch(serialized, /postgres:\/\/|postgresql:\/\/|BEGIN [A-Z ]*PRIVATE KEY|Bearer /i);
  assert.doesNotMatch(serialized, /\b(tenant|database|host|password)\b|postgres:\/\/|Bearer /i);
});
