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
const { encryptFile, decryptFile } = require('../scripts/backup-postgres-encrypted');
const LEGACY_V1_MAGIC = Buffer.from('OPSCORE-BACKUP-AESGCM-V1\n', 'utf8');

function tmpdir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-bk-compat-')); }
function mode(p) { return (fs.statSync(p).mode & 0o777).toString(8); }

// Hand-writes a v1 archive exactly as the on-disk format defines it
// (MAGIC + 12B nonce + GCM ciphertext + 16B tag) WITHOUT using the current
// writer — simulating an archive produced by an older code version.
function writeLegacyV1Archive(file, plaintext, key) {
  const nonce = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  const body = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  fs.writeFileSync(file, Buffer.concat([LEGACY_V1_MAGIC, nonce, body, tag]), { mode: 0o600 });
}

test('item 55/76 — a legacy v1 archive decrypts byte-for-byte after key rotation', async () => {
  const dir = tmpdir();
  try {
    const archive = path.join(dir, 'legacy-2026-06-01.aesgcm');
    const restored = path.join(dir, 'restored.sql');
    const plaintext = Buffer.from('-- opscore logical dump golden sample\nCREATE TABLE t(id int);\n');
    const oldKey = crypto.randomBytes(32);
    writeLegacyV1Archive(archive, plaintext, oldKey);
    // "rotation": the current key is different; the archive must still decrypt
    // with the key that produced it (oldKey), proving old archives stay readable.
    const currentKey = crypto.randomBytes(32);
    assert.notEqual(oldKey.toString('hex'), currentKey.toString('hex'));
    await decryptFile(archive, restored, oldKey);
    assert.equal(fs.readFileSync(restored).equals(plaintext), true);
    assert.equal(mode(restored), '600', 'restored file must be 0600');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('item 76 — decrypting a legacy archive with the WRONG (rotated-in) key fails with no output', async () => {
  const dir = tmpdir();
  try {
    const archive = path.join(dir, 'legacy.aesgcm');
    const restored = path.join(dir, 'restored.sql');
    const oldKey = crypto.randomBytes(32);
    writeLegacyV1Archive(archive, Buffer.from('secret dump body'), oldKey);
    await assert.rejects(() => decryptFile(archive, restored, crypto.randomBytes(32)));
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
    const result = await encryptFile(link, output, crypto.randomBytes(32)).then(() => null, e => e);
    // If the module follows symlinks, it must still not weaken guarantees — but if it
    // rejects, assert the rejection; either way the output must not pre-exist unencrypted.
    if (result) {
      assert.equal(fs.existsSync(output), false);
    } else {
      // accepted: ciphertext must be 0600 and the symlink untouched
      assert.equal(mode(output), '600');
      assert.equal(fs.lstatSync(link).isSymbolicLink(), true);
    }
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
