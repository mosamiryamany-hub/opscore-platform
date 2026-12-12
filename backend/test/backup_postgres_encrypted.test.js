'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { parseDatabaseUrl, readKey, pgPassEscape, resolveBackupTls, run, assertNonEmptyRegularFile, encryptFile, decryptFile } = require('../scripts/backup-postgres-encrypted');

test('PostgreSQL backup URL parser rejects unsupported protocols and missing credentials', () => {
  assert.equal(parseDatabaseUrl('postgresql://backup:secret@db.example.test:5432/opscore').hostname, 'db.example.test');
  assert.throws(() => parseDatabaseUrl('https://db.example.test/opscore'), /BACKUP_DATABASE_URL_INVALID/);
  assert.throws(() => parseDatabaseUrl('postgresql://backup@db.example.test/opscore'), /BACKUP_DATABASE_URL_INVALID/);
});

test('backup encryption key must decode to exactly 32 bytes', () => {
  assert.equal(readKey(crypto.randomBytes(32).toString('base64')).length, 32);
  assert.throws(() => readKey(Buffer.from('too short').toString('base64')), /BACKUP_KEY_MUST_BE_BASE64_32_BYTES/);
});

test('empty or unreadable plaintext cannot become a successful encrypted backup', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-backup-empty-'));
  const empty = path.join(dir, 'empty.dump');
  const missing = path.join(dir, 'missing.dump');
  const encrypted = path.join(dir, 'empty.enc');
  try {
    fs.writeFileSync(empty, Buffer.alloc(0), { mode: 0o600 });
    const key = crypto.randomBytes(32);
    await assert.rejects(() => encryptFile(empty, encrypted, key), /BACKUP_PLAINTEXT_EMPTY/);
    assert.equal(fs.existsSync(encrypted), false, 'empty plaintext must not produce ciphertext');
    await assert.rejects(() => encryptFile(missing, encrypted, key), /BACKUP_PLAINTEXT_UNREADABLE/);
    assert.equal(fs.existsSync(encrypted), false, 'unreadable input must not leave ciphertext');

    const source = path.join(dir, 'source.dump');
    fs.writeFileSync(source, Buffer.from('valid dump'), { mode: 0o600 });
    fs.writeFileSync(encrypted, 'pre-existing-output', { mode: 0o600 });
    await assert.rejects(() => encryptFile(source, encrypted, key), /EEXIST/);
    assert.equal(fs.readFileSync(encrypted, 'utf8'), 'pre-existing-output', 'exclusive create must not delete a pre-existing ciphertext');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a valid AES-GCM envelope with zero ciphertext payload is rejected as truncated', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-backup-zero-payload-'));
  const encrypted = path.join(dir, 'zero-payload.enc');
  const restored = path.join(dir, 'zero-payload.dump');
  const key = crypto.randomBytes(32);
  const nonce = crypto.randomBytes(12);
  try {
    const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
    const payload = Buffer.concat([cipher.update(Buffer.alloc(0)), cipher.final()]);
    const tag = cipher.getAuthTag();
    fs.writeFileSync(encrypted, Buffer.concat([Buffer.from('OPSCORE-BACKUP-AESGCM-V1\n', 'utf8'), nonce, payload, tag]), { mode: 0o600 });
    await assert.rejects(() => decryptFile(encrypted, restored, key), /BACKUP_CIPHERTEXT_TRUNCATED/);
    assert.equal(fs.existsSync(restored), false, 'zero-payload ciphertext must not create plaintext');

    const validInput = path.join(dir, 'valid.enc');
    const existingOutput = path.join(dir, 'existing.dump');
    const validCipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
    const validPayload = Buffer.concat([validCipher.update(Buffer.from('payload')), validCipher.final()]);
    const validTag = validCipher.getAuthTag();
    fs.writeFileSync(validInput, Buffer.concat([Buffer.from('OPSCORE-BACKUP-AESGCM-V1\n', 'utf8'), nonce, validPayload, validTag]), { mode: 0o600 });
    fs.writeFileSync(existingOutput, 'do-not-delete', { mode: 0o600 });
    await assert.rejects(() => decryptFile(validInput, existingOutput, key), /EEXIST/);
    assert.equal(fs.readFileSync(existingOutput, 'utf8'), 'do-not-delete', 'failed exclusive restore must preserve a pre-existing file');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('AES-256-GCM backup round-trip succeeds and tampering is rejected', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-backup-test-'));
  const input = path.join(dir, 'source.dump');
  const encrypted = path.join(dir, 'source.enc');
  const restored = path.join(dir, 'restored.dump');
  const tampered = path.join(dir, 'tampered.enc');
  const rejected = path.join(dir, 'rejected.dump');
  const key = crypto.randomBytes(32);
  try {
    fs.writeFileSync(input, crypto.randomBytes(4096), { mode: 0o600 });
    await encryptFile(input, encrypted, key);
    await decryptFile(encrypted, restored, key);
    assert.deepEqual(fs.readFileSync(restored), fs.readFileSync(input));
    const bytes = fs.readFileSync(encrypted);
    bytes[bytes.length - 1] ^= 0x01;
    fs.writeFileSync(tampered, bytes, { mode: 0o600 });
    await assert.rejects(() => decryptFile(tampered, rejected, key));
    assert.equal(fs.existsSync(rejected), false, 'failed authenticated decryption must not leave partial plaintext');
    const wrongKeyOutput = path.join(dir, 'wrong-key.dump');
    await assert.rejects(() => decryptFile(encrypted, wrongKeyOutput, crypto.randomBytes(32)));
    assert.equal(fs.existsSync(wrongKeyOutput), false, 'wrong-key decryption must not leave partial plaintext');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('pgpass values escape delimiters and reject line breaks', () => {
  assert.equal(pgPassEscape('user:part\\name'), 'user\\:part\\\\name');
  assert.throws(() => pgPassEscape('bad\nentry'), /BACKUP_PGPASS_VALUE_INVALID/);
});

test('backup honors verify-full and the CA path from the connection URL', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-backup-ca-'));
  const ca = path.join(dir, 'root.crt');
  try {
    fs.writeFileSync(ca, 'test-ca', { mode: 0o600 });
    const url = new URL('postgresql://backup:secret@db.example.test/opscore?sslmode=verify-full');
    url.searchParams.set('sslrootcert', ca);
    assert.deepEqual(resolveBackupTls(url, { NODE_ENV: 'production' }), {
      PGSSLMODE: 'verify-full',
      PGSSLROOTCERT: ca
    });
    assert.throws(
      () => resolveBackupTls(new URL('postgresql://backup:secret@db.example.test/opscore?sslmode=require'), { NODE_ENV: 'production' }),
      /BACKUP_POSTGRES_TLS_VERIFICATION_REQUIRED/
    );
    assert.throws(
      () => resolveBackupTls(new URL('postgresql://backup:secret@db.example.test/opscore'), { NODE_ENV: 'production', OPSC_PG_CA_CERT: path.join(dir, 'missing.crt') }),
      /BACKUP_POSTGRES_CA_FILE_UNREADABLE/
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('item 53 — a successful pg_dump exit without a valid output artifact is rejected', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-backup-pgdump-artifact-'));
  const missing = path.join(dir, 'missing.dump');
  const empty = path.join(dir, 'empty.dump');
  const nonEmpty = path.join(dir, 'nonempty.dump');
  try {
    // Simulate pg_dump returning exit code 0 without creating --file output.
    await run(process.execPath, ['-e', 'process.exit(0)'], process.env);
    await assert.rejects(
      () => assertNonEmptyRegularFile(missing, 'BACKUP_PLAINTEXT_EMPTY', 'BACKUP_PLAINTEXT_UNREADABLE'),
      /BACKUP_PLAINTEXT_UNREADABLE/
    );

    // Exit 0 with a zero-byte file is also not a successful backup.
    await run(process.execPath, ['-e', `require('node:fs').writeFileSync(${JSON.stringify(empty)}, Buffer.alloc(0))`], process.env);
    await assert.rejects(
      () => assertNonEmptyRegularFile(empty, 'BACKUP_PLAINTEXT_EMPTY', 'BACKUP_PLAINTEXT_UNREADABLE'),
      /BACKUP_PLAINTEXT_EMPTY/
    );

    // A non-empty regular file passes the artifact-presence gate; production
    // code then decrypts it and requires pg_restore --list before publication.
    await run(process.execPath, ['-e', `require('node:fs').writeFileSync(${JSON.stringify(nonEmpty)}, 'not-a-valid-pg-archive')`], process.env);
    const stat = await assertNonEmptyRegularFile(nonEmpty, 'BACKUP_PLAINTEXT_EMPTY', 'BACKUP_PLAINTEXT_UNREADABLE');
    assert.ok(stat.size > 0);
    await assert.rejects(
      () => run(process.execPath, ['-e', 'process.exit(1)'], process.env),
      /BACKUP_TOOL_FAILED/
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
