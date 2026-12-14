'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.resolve(__dirname, '../..');
const emptySha256 = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';
const artifacts = [
  ...[
    'docs/closure/team-1/blocked-50-81/raw/faults/item64-retry.txt',
    'docs/closure/team-1/blocked-50-81/raw/faults/item65.stderr',
    'docs/closure/team-1/blocked-50-81/raw/filesystem/item54-backup.stderr',
    'docs/closure/team-1/blocked-50-81/raw/filesystem/item57-fail.json',
    'docs/closure/team-1/blocked-50-81/raw/negative-battery.stderr',
    'docs/closure/team-1/blocked-50-81/raw/paired/pg_restore.stderr',
    'docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/backup.stderr',
    'docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/decrypt.stderr',
    'docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/fingerprint.diff',
    'docs/closure/team-1/blocked-50-81/raw/restore-drill-after-fix/pg_restore.stderr',
    'docs/closure/team-1/blocked-50-81/raw/restore-drill/backup.stderr',
    'docs/closure/team-1/blocked-50-81/raw/restore-drill/decrypt.stderr',
    'docs/closure/team-1/blocked-50-81/raw/restore-drill/fingerprint.diff',
    'docs/closure/team-1/blocked-50-81/raw/restore-drill/pg_restore.stderr',
    'docs/closure/team-1/blocked-50-81/harness/raw/restore-drill/backup.stderr'
  ].map(file => ({ file, bytes: 0, sha256: emptySha256 })),
  { file: 'mobile/backend-patch/README.md', bytes: 1207, sha256: '3855f8d5d24c571f7def0dbcde7598553a19bd5bf90d12405c0c0acc8ce6e322' },
  { file: 'mobile/backend-patch/server.mobile-login.diff', bytes: 852, sha256: '32a37756753197027ce66b6e3dac19be0c549cf4f458382941d090b8f0a7007e' }
];

test('all 17 historical evidence artifacts are present with original byte lengths and SHA-256', () => {
  assert.equal(artifacts.length, 17);
  for (const expected of artifacts) {
    const absolute = path.join(root, expected.file);
    assert.ok(fs.existsSync(absolute), 'missing artifact: ' + expected.file);
    const bytes = fs.readFileSync(absolute);
    assert.equal(bytes.length, expected.bytes, 'byte length mismatch: ' + expected.file);
    const actual = crypto.createHash('sha256').update(bytes).digest('hex');
    assert.equal(actual, expected.sha256, 'SHA-256 mismatch: ' + expected.file);
  }
});
