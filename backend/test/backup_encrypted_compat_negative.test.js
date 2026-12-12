'use strict';

// Items 54/55/57/58/76 — format-compat, key-loss, temp-hygiene and perms proofs
// for the encrypted PostgreSQL backup path on main (3ce1ee20).
// No real credentials: all keys are generated at runtime in this process.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { encryptFile, decryptFile, ensureBackupDir, sweepStaleWorkDirs } = require('../scripts/backup-postgres-encrypted');
const LEGACY_V1_MAGIC = Buffer.from('OPSCORE-BACKUP-AESGCM-V1\n', 'utf8');

function tmpdir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-bk-compat-')); }
function mode(p) { return (fs.statSync(p).mode & 0o777).toString(8); }

// Fixed, precomputed v1 fixture. Its bytes are independent of the current
// encryptFile() implementation and follow the archived format:
// MAGIC + 12-byte nonce + AES-256-GCM ciphertext + 16-byte tag.
// Test-only key/nonce/plaintext; never use these values outside this fixture.
const LEGACY_V1_TEST_KEY = Buffer.from(
  '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f',
  'hex'
);
const LEGACY_V1_FIXTURE_BASE64 =
  'T1BTQ09SRS1CQUNLVVAtQUVTR0NNLVYxCgABAgMEBQYHCAkKC2ov9nS1lqF0/yS3596OEQ7iuqdQhRYvXF8IieF4ByDBYH3ekMrLUcox5SuoqNNpeqIcQPlyv8f6VvleMCPpy9CC9PCYJivFEE7j99aI9w==';

function writeLegacyV1Fixture(file) {
  fs.writeFileSync(file, Buffer.from(LEGACY_V1_FIXTURE_BASE64, 'base64'), { mode: 0o600 });
}

test('item 55/76 — a legacy v1 archive decrypts byte-for-byte after key rotation', async () => {
  const dir = tmpdir();
  try {
    const archive = path.join(dir, 'legacy-2026-06-01.aesgcm');
    const restored = path.join(dir, 'restored.sql');
    const plaintext = Buffer.from('-- opscore logical dump golden sample\nCREATE TABLE t(id int);\n');
    writeLegacyV1Fixture(archive);
    // The fixture's fixed historical-format test key is independent of the
    // current writer. A different current key must not replace the old key.
    const currentKey = Buffer.alloc(32, 0xa5);
    assert.notEqual(LEGACY_V1_TEST_KEY.toString('hex'), currentKey.toString('hex'));
    await decryptFile(archive, restored, LEGACY_V1_TEST_KEY);
    assert.equal(fs.readFileSync(restored).equals(plaintext), true);
    assert.equal(mode(restored), '600', 'restored file must be 0600');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('item 76 — decrypting a legacy archive with the WRONG (rotated-in) key fails with no output', async () => {
  const dir = tmpdir();
  try {
    const archive = path.join(dir, 'legacy.aesgcm');
    const restored = path.join(dir, 'restored.sql');
    writeLegacyV1Fixture(archive);
    await assert.rejects(() => decryptFile(archive, restored, Buffer.alloc(32, 0xa5)));
    assert.equal(fs.existsSync(restored), false, 'no partial plaintext after wrong-key failure');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('item 57 — failed encryption leaves no output file and no temp residue in the target dir', async () => {
  const dir = tmpdir();
  try {
    const missing = path.join(dir, 'does-not-exist.dump');
    const output = path.join(dir, 'out.aesgcm');
    await assert.rejects(() => encryptFile(missing, output, crypto.randomBytes(32)), /BACKUP_PLAINTEXT_UNREADABLE/);
    assert.equal(fs.existsSync(output), false, 'no ciphertext may exist after failed encryption');
    const residue = fs.readdirSync(dir).filter(f => f !== 'does-not-exist.dump');
    assert.deepEqual(residue, [], 'no orphan temp files may remain after failure');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('item 57 — successful encryption leaves exactly the ciphertext and cleans intermediates', async () => {
  const dir = tmpdir();
  try {
    const plain = path.join(dir, 'dump.sql');
    const output = path.join(dir, 'dump.aesgcm');
    fs.writeFileSync(plain, Buffer.from('CREATE TABLE t(id int);\n'), { mode: 0o600 });
    await encryptFile(plain, output, crypto.randomBytes(32));
    const files = fs.readdirSync(dir).sort();
    assert.deepEqual(files, ['dump.aesgcm', 'dump.sql'], 'exactly input+ciphertext, no temp residue');
    assert.equal(mode(output), '600');
    assert.equal(fs.statSync(output).size > LEGACY_V1_MAGIC.length + 12 + 16, true);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('item 58 — symlinked input is rejected without following it and without creating output', async () => {
  const dir = tmpdir();
  try {
    const real = path.join(dir, 'real.dump');
    fs.writeFileSync(real, Buffer.from('x'.repeat(64)), { mode: 0o600 });
    const link = path.join(dir, 'link.dump');
    fs.symlinkSync(real, link);
    const output = path.join(dir, 'out.aesgcm');
    await assert.rejects(
      () => encryptFile(link, output, crypto.randomBytes(32)),
      /BACKUP_PLAINTEXT_UNREADABLE/
    );
    assert.equal(fs.existsSync(output), false, 'symlink input must never create ciphertext');
    assert.equal(fs.lstatSync(link).isSymbolicLink(), true, 'the symlink itself must remain untouched');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('item 58 — live backup output directory is a real owned directory with mode 0700', async () => {
  const dir = tmpdir();
  try {
    const outputDir = path.join(dir, 'new', 'backups');
    const created = await ensureBackupDir(outputDir);
    assert.equal(created.mode, '700');
    assert.equal(mode(outputDir), '700');

    const permissive = path.join(dir, 'permissive');
    fs.mkdirSync(permissive);
    fs.chmodSync(permissive, 0o755);
    const hardened = await ensureBackupDir(permissive);
    assert.equal(hardened.mode, '700');
    assert.equal(mode(permissive), '700');

    const target = path.join(dir, 'target');
    fs.mkdirSync(target);
    fs.chmodSync(target, 0o755);
    const link = path.join(dir, 'backup-link');
    fs.symlinkSync(target, link, 'dir');
    await assert.rejects(() => ensureBackupDir(link), /BACKUP_OUTPUT_DIR_INVALID/);
    assert.equal(mode(target), '755', 'rejecting a symlink must not chmod its target');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('item 57 — stale owned backup workdirs are swept but fresh, foreign-name and symlink entries are preserved', async () => {
  const dir = tmpdir();
  try {
    const stale = path.join(dir, 'opscore-pg-backup-stale');
    const fresh = path.join(dir, 'opscore-pg-backup-fresh');
    const unrelated = path.join(dir, 'other-workdir');
    const target = path.join(dir, 'target');
    const link = path.join(dir, 'opscore-pg-backup-link');
    for (const item of [stale, fresh, unrelated, target]) fs.mkdirSync(item);
    fs.symlinkSync(target, link, 'dir');
    const old = new Date(Date.now() - 2 * 60 * 60 * 1000);
    const now = new Date();
    await fs.promises.utimes(stale, old, old);
    await fs.promises.utimes(fresh, now, now);

    const removed = await sweepStaleWorkDirs(dir, 60 * 60 * 1000);
    assert.deepEqual(removed, ['opscore-pg-backup-stale']);
    assert.equal(fs.existsSync(stale), false);
    assert.equal(fs.existsSync(fresh), true);
    assert.equal(fs.existsSync(unrelated), true);
    assert.equal(fs.lstatSync(link).isSymbolicLink(), true);
    assert.equal(fs.existsSync(target), true);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('item 58 — ciphertext output refuses to overwrite via wx flag and stays 0600', async () => {
  const dir = tmpdir();
  try {
    const plain = path.join(dir, 'dump.sql');
    const output = path.join(dir, 'existing.aesgcm');
    fs.writeFileSync(plain, Buffer.from('data'), { mode: 0o600 });
    fs.writeFileSync(output, Buffer.from('previous-archive-do-not-clobber'), { mode: 0o600 });
    await assert.rejects(() => encryptFile(plain, output, crypto.randomBytes(32)));
    assert.equal(fs.readFileSync(output, 'utf8'), 'previous-archive-do-not-clobber', 'existing archive must never be clobbered');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
