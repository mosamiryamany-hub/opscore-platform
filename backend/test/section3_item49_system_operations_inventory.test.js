'use strict';
// Item 49: every operational entry point is declared with its reach and the
// identity allowed to run it, and the declaration is checked against the code.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const inventory = require('../scripts/system-operations-inventory');

test('item49: every operational script carries a reviewed scope declaration', () => {
  const report = inventory.build();
  assert.ok(report.scriptCount >= 15, 'the inventory must cover the operational scripts, found ' + report.scriptCount);
  assert.deepEqual(report.gaps, [], 'no operational script may be undeclared or carry an invalid declaration');
  for (const entry of report.entries) {
    assert.ok(['platform', 'tenant', 'tenant-agnostic'].includes(entry.scope), entry.script);
    assert.ok(entry.permissionRequired && entry.permissionRequired.length > 10, entry.script + ' must name the permission it needs');
    assert.equal(entry.owner, 'mosamiryamany-hub', entry.script + ' must name the identity that may run it');
    assert.match(entry.reviewBy, /^\d{4}-\d{2}-\d{2}$/, entry.script + ' must carry a review date');
    assert.equal(entry.scopeProblem, null, entry.script + ': ' + entry.scopeProblem);
  }
});

test('item49: a declaration that understates reach is rejected', () => {
  const tenantTouching = { mentionsTenantColumns: true, signedTenantContext: false, requiresExplicitOrganization: false };
  assert.equal(inventory.scopeProblem(tenantTouching, null), 'NOT_DECLARED');
  assert.equal(inventory.scopeProblem(tenantTouching, {
    scope: 'tenant-agnostic', reason: 'a reason long enough to pass the length check', owner: 'x', reviewBy: '2099-01-01'
  }), 'SCOPE_UNDERSTATED');
  assert.equal(inventory.scopeProblem({ mentionsTenantColumns: true, signedTenantContext: false }, {
    scope: 'tenant', reason: 'a reason long enough to pass the length check', owner: 'x', reviewBy: '2099-01-01'
  }), 'TENANT_SCOPE_WITHOUT_SIGNED_CONTEXT');
  assert.equal(inventory.scopeProblem({ mentionsTenantColumns: false, signedTenantContext: false }, {
    scope: 'platform', reason: 'a reason long enough to pass the length check', owner: 'x', reviewBy: '2000-01-01'
  }), 'REVIEW_EXPIRED');
});

test('item49: global operations are reachable only from the operator host, never over HTTP', () => {
  const backend = path.join(__dirname, '..');
  const server = fs.readFileSync(path.join(backend, 'src', 'server.js'), 'utf8');
  const platformScripts = inventory.build().entries.filter((entry) => entry.scope === 'platform');
  assert.ok(platformScripts.length > 0);
  for (const entry of platformScripts) {
    const moduleName = entry.script.replace(/\.(js|cjs|mjs|sh)$/, '');
    assert.doesNotMatch(server, new RegExp(`require\\(['"]\\.\\./scripts/${moduleName}['"]\\)`),
      `${entry.script} must not be loaded into the HTTP server process`);
  }
});

test('item49: the inventory records what each operation can do to data', () => {
  const report = inventory.build();
  for (const entry of report.entries) {
    assert.equal(typeof entry.writesData, 'boolean', entry.script);
    assert.equal(typeof entry.destructiveStatements, 'boolean', entry.script);
    assert.ok(Array.isArray(entry.envVars), entry.script + ' must record its environment contract');
  }
  const restoreDrill = report.entries.find((entry) => entry.script === 'postgres-logical-restore-drill.js');
  assert.ok(restoreDrill, 'the logical restore drill must be inventoried');
  assert.equal(restoreDrill.scope, 'platform', 'a whole-database drill is platform scoped');
});
