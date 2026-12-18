'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '..', '..');
const jsonPath = path.join(root, 'backend/docs/verification/TEAM01_PG18_ACCEPTANCE_RESULT_20261218.json');
const mdPath = path.join(root, 'backend/docs/verification/TEAM01_PG18_INTEGRATION_CLOSURE_20261218.md');

test('Team01 JSON and Markdown agree on Picking and Portal as PARTIAL', () => {
  const json = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const md = fs.readFileSync(mdPath, 'utf8');
  const picking = json.journeys.find((j) => j.name.startsWith('Inbox -> WMS'));
  const shipping = json.journeys.find((j) => j.name.startsWith('Shipping -> Customer'));
  assert.ok(picking, 'picking journey missing');
  assert.ok(shipping, 'shipping journey missing');
  assert.equal(picking.status, 'PARTIAL');
  assert.equal(shipping.status, 'PARTIAL');
  assert.equal(json.fullPg18EndToEndAcceptance, 'PARTIAL');
  assert.match(md, /Inbox → WMS → Reservation → Picking \| PARTIAL/);
  assert.match(md, /Shipping → Customer Portal → Notifications \| PARTIAL/);
});

test('Team01 evidence contains no stale unsupported claims', () => {
  const json = JSON.parse(fs.readFileSync(jsonPath, 'utf8'));
  const md = fs.readFileSync(mdPath, 'utf8');
  const blob = JSON.stringify(json) + '\n' + md;
  assert.equal(/picking not implemented/i.test(blob), false);
  assert.equal(/not connected to customer Portal notifications/i.test(blob), false);
  assert.equal(/no backend Picking entity/i.test(blob), false);
  assert.equal(json.overallStatus, 'NOT_CLOSED');
  assert.equal(json.fullPg18EndToEndAcceptance, 'PARTIAL');
});

test('Team01 sha256 sidecars match the files', () => {
  for (const [file, sidecar, rel] of [
    [jsonPath, jsonPath + '.sha256', 'backend/docs/verification/TEAM01_PG18_ACCEPTANCE_RESULT_20261218.json'],
    [mdPath, mdPath + '.sha256', 'TEAM01_PG18_INTEGRATION_CLOSURE_20261218.md'],
  ]) {
    const actual = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
    const recorded = fs.readFileSync(sidecar, 'utf8').trim().split(/\s+/)[0];
    assert.equal(actual, recorded);
    assert.ok(rel.length > 0);
  }
});
