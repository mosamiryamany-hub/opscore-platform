'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { osrmRequestHeaders } = require('../src/2026-intelligence');

test('OSRM auth is omitted only when both credentials are absent', () => {
  assert.deepEqual(osrmRequestHeaders({}), { accept: 'application/json' });
});

test('OSRM auth uses Basic authentication for owner-hosted routing', () => {
  const headers = osrmRequestHeaders({ OSRM_AUTH_USER: 'route-user', OSRM_AUTH_PASSWORD: 'secret-value' });
  assert.equal(headers.authorization, 'Basic ' + Buffer.from('route-user:secret-value').toString('base64'));
  assert.equal(headers.accept, 'application/json');
});

test('OSRM auth rejects partial and header-injection credentials', () => {
  assert.throws(() => osrmRequestHeaders({ OSRM_AUTH_USER: 'route-user' }), { message: 'OSRM_AUTH_CONFIG_INCOMPLETE' });
  assert.throws(() => osrmRequestHeaders({ OSRM_AUTH_PASSWORD: 'secret-value' }), { message: 'OSRM_AUTH_CONFIG_INCOMPLETE' });
  assert.throws(() => osrmRequestHeaders({ OSRM_AUTH_USER: 'bad:user', OSRM_AUTH_PASSWORD: 'secret' }), { message: 'OSRM_AUTH_CONFIG_INVALID' });
  assert.throws(() => osrmRequestHeaders({ OSRM_AUTH_USER: 'route-user', OSRM_AUTH_PASSWORD: 'bad\nvalue' }), { message: 'OSRM_AUTH_CONFIG_INVALID' });
});
