'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const { parseDatabaseUrl, readKey, pgPassEscape, resolveBackupTls, encryptFile, decryptFile } = require('../scripts/backup-postgres-encrypted');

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

test('pg_dump exit 0 without creating a non-empty archive fails before pg_restore', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-pgdump-empty-exit0-'));
  const bin = path.join(root, 'bin');
  const outputDir = path.join(root, 'backups');
  const restoreMarker = path.join(root, 'pg-restore-was-called');
  const dumpTool = path.join(bin, 'pg_dump');
  const restoreTool = path.join(bin, 'pg_restore');
  const script = path.join(__dirname, '../scripts/backup-postgres-encrypted.js');
  try {
    fs.mkdirSync(bin, { recursive: true, mode: 0o700 });
    fs.writeFileSync(dumpTool, '#!/usr/bin/env node\nprocess.exit(0);\n', { mode: 0o700 });
    fs.writeFileSync(restoreTool,
      '#!/usr/bin/env node\nrequire("node:fs").writeFileSync(process.env.OPSC_TEST_PG_RESTORE_MARKER, "called");\n',
      { mode: 0o700 });
    fs.chmodSync(dumpTool, 0o700);
    fs.chmodSync(restoreTool, 0o700);
    const run = spawnSync(process.execPath, [script], {
      encoding: 'utf8',
      timeout: 15000,
      env: {
        ...process.env,
        PATH: bin + path.delimiter + (process.env.PATH || ''),
        OPSC_BACKUP_DATABASE_URL: 'postgresql://backup:test-only@127.0.0.1:5432/opscore',
        OPSC_BACKUP_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64'),
        OPSC_BACKUP_DIR: outputDir,
        OPSC_TEST_PG_RESTORE_MARKER: restoreMarker
      }
    });
    assert.equal(run.error, undefined, run.error && run.error.message);
    assert.notEqual(run.status, 0, 'zero-exit pg_dump with no archive must fail closed');
    assert.match(run.stderr, /BACKUP_DUMP_UNREADABLE/);
    assert.equal(fs.existsSync(restoreMarker), false, 'pg_restore must not run without a valid dump');
    assert.deepEqual(fs.readdirSync(outputDir), [], 'no backup artifact may be published');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('backup runtime enforces 0600 files and 0700 working/output directories', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-backup-permissions-'));
  const bin = path.join(root, 'bin');
  const outputDir = path.join(root, 'backups');
  const permissionMarker = path.join(root, 'permission-evidence.json');
  const dumpTool = path.join(bin, 'pg_dump');
  const restoreTool = path.join(bin, 'pg_restore');
  const script = path.join(__dirname, '../scripts/backup-postgres-encrypted.js');
  try {
    fs.mkdirSync(bin, { recursive: true, mode: 0o700 });
    const fakeDump = [
      '#!/usr/bin/env node',
      'const fs = require("node:fs");',
      'const args = process.argv.slice(2);',
      'const index = args.indexOf("--file");',
      'if (index < 0 || !args[index + 1]) process.exit(3);',
      'fs.writeFileSync(args[index + 1], Buffer.from("simulated-valid-custom-archive"), { mode: 0o600 });',
      'const mode = file => fs.statSync(file).mode & 0o777;',
      'fs.writeFileSync(process.env.OPSC_TEST_PERMISSION_MARKER, JSON.stringify({ pgpass: mode(process.env.PGPASSFILE), workdir: mode(require("node:path").dirname(process.env.PGPASSFILE)) }));'
    ].join('\n') + '\n';
    fs.writeFileSync(dumpTool, fakeDump, { mode: 0o700 });
    fs.writeFileSync(restoreTool, '#!/usr/bin/env node\nprocess.exit(0);\n', { mode: 0o700 });
    fs.chmodSync(dumpTool, 0o700);
    fs.chmodSync(restoreTool, 0o700);
    const run = spawnSync(process.execPath, [script], {
      encoding: 'utf8',
      timeout: 15000,
      env: {
        ...process.env,
        PATH: bin + path.delimiter + (process.env.PATH || ''),
        OPSC_BACKUP_DATABASE_URL: 'postgresql://backup:test-only@127.0.0.1:5432/opscore',
        OPSC_BACKUP_ENCRYPTION_KEY: crypto.randomBytes(32).toString('base64'),
        OPSC_BACKUP_DIR: outputDir,
        OPSC_TEST_PERMISSION_MARKER: permissionMarker
      }
    });
    assert.equal(run.error, undefined, run.error && run.error.message);
    assert.equal(run.status, 0, run.stderr || run.stdout);
    const result = JSON.parse(run.stdout);
    assert.equal(result.status, 'PASS');
    assert.equal(result.restoreListValidation, 'PASS');
    assert.equal(fs.statSync(outputDir).mode & 0o777, 0o700, 'backup output directory must be private');
    assert.equal(fs.statSync(path.join(outputDir, result.file)).mode & 0o777, 0o600, 'published encrypted artifact must be 0600');
    const evidence = JSON.parse(fs.readFileSync(permissionMarker, 'utf8'));
    assert.deepEqual(evidence, { pgpass: 0o600, workdir: 0o700 });
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('corrupt backup header and ciphertext payload are rejected without leaving plaintext', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-backup-corrupt-input-'));
  const input = path.join(dir, 'source.dump');
  const valid = path.join(dir, 'valid.enc');
  const badHeader = path.join(dir, 'bad-header.enc');
  const badPayload = path.join(dir, 'bad-payload.enc');
  const headerOutput = path.join(dir, 'header-restored.dump');
  const payloadOutput = path.join(dir, 'payload-restored.dump');
  const key = crypto.randomBytes(32);
  const prefixLength = Buffer.byteLength('OPSCORE-BACKUP-AESGCM-V1\n', 'utf8') + 12;
  try {
    fs.writeFileSync(input, Buffer.from('non-empty authenticated PostgreSQL dump'), { mode: 0o600 });
    await encryptFile(input, valid, key);
    const original = fs.readFileSync(valid);

    const headerBytes = Buffer.from(original);
    headerBytes[0] ^= 0x01;
    fs.writeFileSync(badHeader, headerBytes, { mode: 0o600 });
    await assert.rejects(() => decryptFile(badHeader, headerOutput, key), /BACKUP_FORMAT_INVALID/);
    assert.equal(fs.existsSync(headerOutput), false, 'invalid format must not leave plaintext');

    const payloadBytes = Buffer.from(original);
    payloadBytes[prefixLength] ^= 0x01;
    fs.writeFileSync(badPayload, payloadBytes, { mode: 0o600 });
    await assert.rejects(() => decryptFile(badPayload, payloadOutput, key));
    assert.equal(fs.existsSync(payloadOutput), false, 'unauthenticated ciphertext must not leave plaintext');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


test('truncated AES-GCM envelopes fail closed at header, nonce, ciphertext and tag boundaries', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-backup-truncated-matrix-'));
  const input = path.join(dir, 'source.dump');
  const valid = path.join(dir, 'valid.enc');
  const key = crypto.randomBytes(32);
  const magicLength = Buffer.byteLength('OPSCORE-BACKUP-AESGCM-V1\\n', 'utf8');
  try {
    fs.writeFileSync(input, Buffer.from('non-empty backup payload for truncation matrix'), { mode: 0o600 });
    await encryptFile(input, valid, key);
    const bytes = fs.readFileSync(valid);
    const cutPoints = [
      ['partial-header', magicLength - 1],
      ['partial-nonce', magicLength + 11],
      ['missing-tag', bytes.length - 16],
      ['partial-tag', bytes.length - 1]
    ];
    for (const [label, end] of cutPoints) {
      const truncated = path.join(dir, label + '.enc');
      const restored = path.join(dir, label + '.dump');
      fs.writeFileSync(truncated, bytes.subarray(0, end), { mode: 0o600 });
      await assert.rejects(() => decryptFile(truncated, restored, key), undefined, label + ' must be rejected');
      assert.equal(fs.existsSync(restored), false, label + ' must not leave partial plaintext');
    }
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
