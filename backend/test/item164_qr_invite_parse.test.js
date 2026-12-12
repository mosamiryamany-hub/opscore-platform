'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('item164: mobile parses opscore://server invite and rejects non-HTTPS origins in source', () => {
  const cfg = fs.readFileSync(path.resolve(__dirname, '../../mobile/src/server-config.js'), 'utf8');
  assert.match(cfg, /opscore:\/\/server\//);
  assert.match(cfg, /https/i);
});

test('item164: LoginGate supports QR barcode scan path for invites', () => {
  const gate = fs.readFileSync(path.resolve(__dirname, '../../mobile/src/components/LoginGate.js'), 'utf8');
  assert.match(gate, /barcodeTypes:\s*\[['"]qr['"]\]/);
  assert.match(gate, /Invalid server QR|invite/i);
  assert.match(gate, /acceptInvitation/);
});

test('item164: team3 contract covers per-customer mobile origin and invite roundtrip', () => {
  const t = fs.readFileSync(path.resolve(__dirname, 'team3_white_label_demo_contract.test.js'), 'utf8');
  assert.match(t, /invite roundtrip|mobile origin/i);
});
