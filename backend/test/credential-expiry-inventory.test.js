'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const inventory = require('../scripts/credential-expiry-inventory');

test('an explicit expiresAt is used as-is', () => {
  const derived = inventory.deriveExpiry({ name: 'a', expiresAt: '2027-01-01T00:00:00Z' });
  assert.equal(derived.source, 'declared_expires_at');
  assert.equal(derived.expiresAt, Math.floor(Date.parse('2027-01-01T00:00:00Z') / 1000));
});

test('a rotation policy derives expiry from the last rotation instant', () => {
  const derived = inventory.deriveExpiry({ name: 'a', lastRotatedAt: 1700000000, rotationDays: 90 });
  assert.equal(derived.source, 'rotation_policy');
  assert.equal(derived.expiresAt, 1700000000 + 90 * 86400);
});

test('a credential with no derivable expiry is never invented', () => {
  const built = inventory.buildInventory({ credentials: [{ name: 'k', rotationDays: 90 }] }, { nowSeconds: 10 });
  assert.equal(built.credentials.length, 0);
  assert.deepEqual(built.coverage.unresolvedEntries, [{ name: 'k', kind: 'unknown', reason: 'MISSING_LAST_ROTATED_AT' }]);
});

test('an unreadable certificate is reported as an unresolved entry, not a silent pass', () => {
  const built = inventory.buildInventory({ tlsCertificates: [{ name: 'cert', path: 'does/not/exist.crt' }] }, { nowSeconds: 10, root: os.tmpdir() });
  assert.equal(built.credentials.length, 0);
  assert.equal(built.coverage.unresolved, 1);
  assert.equal(built.coverage.unresolvedEntries[0].name, 'cert');
});

test('resolved entries are sorted by name and carry their source', () => {
  const built = inventory.buildInventory({
    credentials: [
      { name: 'z', expiresAt: 2000, owner: 'platform' },
      { name: 'a', lastRotatedAt: 1000, rotationDays: 1 },
    ],
  }, { nowSeconds: 5000 });
  assert.deepEqual(built.credentials.map(function (entry) { return entry.name; }), ['a', 'z']);
  assert.equal(built.credentials[0].source, 'rotation_policy');
  assert.equal(built.credentials[1].owner, 'platform');
});

test('the written inventory is owner-readable only and valid JSON', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-cred-'));
  const file = path.join(dir, 'inventory.json');
  inventory.writeInventory(file, inventory.buildInventory({ credentials: [{ name: 'a', expiresAt: 123 }] }, { nowSeconds: 1 }));
  assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).credentials[0].expiresAt, 123);
});
