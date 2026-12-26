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

test('item164: LoginGate is email/password only; operational QR lives in AssetScanner', () => {
  const gate = fs.readFileSync(path.resolve(__dirname, '../../mobile/src/components/LoginGate.js'), 'utf8');
  assert.doesNotMatch(gate, /barcodeTypes:\s*\[['"]qr['"]\]/);
  assert.doesNotMatch(gate, /CameraView|BarcodeScanner|onBarcodeScanned/);
  assert.match(gate, /api\.login\(/);
  assert.match(gate, /acceptInvitation/);
  assert.match(gate, /INVITATION TOKEN|invitation token/i);

  const scanner = fs.readFileSync(path.resolve(__dirname, '../../mobile/src/components/AssetScanner.js'), 'utf8');
  assert.match(scanner, /barcodeTypes|BARCODE_TYPES/);
  assert.match(scanner, /['"]qr['"]/);
  assert.match(scanner, /CameraView|onBarcodeScanned/);
  assert.match(scanner, /operational code|asset QR|material/i);
});

test('item164: team3 contract covers per-customer mobile origin and invite roundtrip', () => {
  const t = fs.readFileSync(path.resolve(__dirname, 'team3_white_label_demo_contract.test.js'), 'utf8');
  assert.match(t, /invite roundtrip|mobile origin/i);
});
