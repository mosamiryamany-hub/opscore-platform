'use strict';

// Defect prevented: accepting empty / truncated / tampered ciphertext, silently
// overwriting an existing artifact, and letting a testMode-only guard bypass
// production size limits.

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const bundle = require('../scripts/self-hosted-backup-bundle.js');

const KEY = bundle.readKey(crypto.randomBytes(32).toString('base64'));

function workspace() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-integrity-'));
  fs.chmodSync(dir, 0o700);
  return dir;
}

function plainFile(dir, bytes) {
  const file = path.join(dir, 'plain.bin');
  fs.writeFileSync(file, bytes, { mode: 0o600 });
  return file;
}

test('empty plaintext is refused before encryption', async () => {
  const dir = workspace();
  try {
    const empty = plainFile(dir, Buffer.alloc(0));
    const out = path.join(dir, 'empty.aesgcm');
    await assert.rejects(() => bundle.encryptPlaintext(empty, out, KEY), /EMPTY|SIZE|UNREADABLE/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('truncated ciphertext fails the AEAD check and leaves no partial plaintext', async () => {
  const dir = workspace();
  try {
    const plain = plainFile(dir, crypto.randomBytes(4096));
    const enc = path.join(dir, 'trunc.aesgcm');
    await bundle.encryptPlaintext(plain, enc, KEY);
    const full = fs.readFileSync(enc);
    fs.writeFileSync(enc, full.subarray(0, full.length - 24));

    const out = path.join(dir, 'trunc.plain');
    await assert.rejects(() => bundle.decryptBundle(enc, out, KEY, 1 << 20), /authenticat|AUTH|TAG|TRUNC|INVALID|EMPTY|decipher/i);
    assert.equal(fs.existsSync(out), false, 'no partial plaintext may survive a failed decrypt');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a single flipped ciphertext byte is rejected (authenticated encryption, not obfuscation)', async () => {
  const dir = workspace();
  try {
    const plain = plainFile(dir, crypto.randomBytes(2048));
    const enc = path.join(dir, 'flip.aesgcm');
    await bundle.encryptPlaintext(plain, enc, KEY);
    const bytes = fs.readFileSync(enc);
    bytes[Math.floor(bytes.length / 2)] ^= 0x01;
    fs.writeFileSync(enc, bytes);

    const out = path.join(dir, 'flip.plain');
    await assert.rejects(() => bundle.decryptBundle(enc, out, KEY, 1 << 20), /authenticat|AUTH|TAG|INVALID|EMPTY|decipher/i);
    assert.equal(fs.existsSync(out), false);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a wrong key is indistinguishable from tampering', async () => {
  const dir = workspace();
  try {
    const plain = plainFile(dir, crypto.randomBytes(1024));
    const enc = path.join(dir, 'wrongkey.aesgcm');
    await bundle.encryptPlaintext(plain, enc, KEY);
    const other = bundle.readKey(crypto.randomBytes(32).toString('base64'));
    await assert.rejects(() => bundle.decryptBundle(enc, path.join(dir, 'x.plain'), other, 1 << 20),
      /authenticat|AUTH|TAG|INVALID|EMPTY|decipher/i);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('exclusive create: an existing artifact is never overwritten or destroyed', async () => {
  const dir = workspace();
  try {
    const plain = plainFile(dir, crypto.randomBytes(512));
    const enc = path.join(dir, 'collision.aesgcm');
    await bundle.encryptPlaintext(plain, enc, KEY);

    const existing = path.join(dir, 'collision.plain');
    fs.writeFileSync(existing, 'DO-NOT-TOUCH', { mode: 0o600 });
    await assert.rejects(() => bundle.decryptBundle(enc, existing, KEY, 1 << 20), /EEXIST|EXIST/i);
    assert.equal(fs.readFileSync(existing, 'utf8'), 'DO-NOT-TOUCH');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('a non-bundle payload is rejected by the pinned magic and manifest schema', async () => {
  const dir = workspace();
  try {
    const junk = plainFile(dir, Buffer.from('this is not a bundle at all'.repeat(20)));
    await assert.rejects(() => bundle.parsePlainBundle(junk, 1 << 20),
      /MAGIC|SCHEMA|MANIFEST|INVALID|TRUNC/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('production size limits are enforced without any testMode guard', () => {
  const saved = { ...process.env };
  try {
    process.env.NODE_ENV = 'production';
    const normal = bundle.resolveMaxTotalBytes({});
    assert.equal(normal, bundle.DEFAULT_MAX_TOTAL_BYTES);

    assert.ok(bundle.HARD_MAX_TOTAL_BYTES > 0);
    assert.throws(() => bundle.resolveMaxTotalBytes({
      OPSC_BACKUP_MAX_TOTAL_BYTES: String(bundle.HARD_MAX_TOTAL_BYTES + 1)
    }), /SIZE|MAX|LIMIT/);

    // Any configured ceiling must stay inside the hard production bound.
    const configured = bundle.resolveMaxTotalBytes({ OPSC_BACKUP_MAX_TOTAL_BYTES: '1048576' });
    assert.equal(configured, 1048576);
    assert.ok(configured <= bundle.HARD_MAX_TOTAL_BYTES);
  } finally { process.env = saved; }
});

test('writing a stream beyond the byte budget aborts instead of truncating silently', async () => {
  const dir = workspace();
  try {
    const target = path.join(dir, 'limited.bin');
    const { Readable } = require('node:stream');
    await assert.rejects(
      () => bundle.writeLimitedStream(Readable.from([Buffer.alloc(4096)]), target, 1024, 'BACKUP_TEST_LIMIT'),
      /LIMIT/
    );
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
