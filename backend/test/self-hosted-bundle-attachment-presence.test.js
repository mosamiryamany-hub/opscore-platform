'use strict';

/**
 * WS-06 / C1 + C2 regression: a paired bundle must never be accepted, staged,
 * journaled or switched without attachments.
 *
 * #564 closed this with three named fail-closed guards in the restore path
 * (ATTACHMENT_ARCHIVE_MISSING / ATTACHMENT_RESTORE_FAILED /
 * ATTACHMENT_VOLUME_UNVERIFIED). The encrypted paired path replaced the archive
 * with `files.entries`, and the parser accepted `entries: []`, so a bundle with a
 * healthy database and zero attachments could be staged and switched.
 *
 * Fixtures are derived from a REAL pack() output so the byte layout, magic and
 * header framing always match the writer instead of a hand-rolled guess.
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');

const bundle = require('../scripts/self-hosted-backup-bundle');
const storage = require('../scripts/self-hosted-storage-layout');

const SCRIPT = path.join(__dirname, '../scripts/self-hosted-backup-bundle.js');
const KEY_B64 = crypto.randomBytes(32).toString('base64');
const KEY = Buffer.from(KEY_B64, 'base64');
const DB_PAYLOAD = Buffer.from('PGDMP-fake-custom-archive-payload');
const ATTACHMENT = Buffer.from('attachment-bytes-ok');
const MAGIC = bundle.PLAINTEXT_MAGIC;

const tmp = (prefix) => fs.mkdtempSync(path.join(os.tmpdir(), prefix));
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

/** Real CLI pack() output, decrypted to the plaintext container. */
async function realPlaintext(dir) {
  const root = path.join(dir, 'files-root');
  const gen = path.join(root, '.opscore', 'generations', 'gen-0001');
  fs.mkdirSync(path.join(gen, 'files'), { recursive: true });
  fs.writeFileSync(path.join(gen, 'files', 'a.txt'), ATTACHMENT);
  fs.symlinkSync(path.join('generations', 'gen-0001'), path.join(root, '.opscore', 'active'));
  const db = path.join(dir, 'database.dump');
  fs.writeFileSync(db, DB_PAYLOAD);
  const encrypted = path.join(dir, 'real.aesgcm');
  const fd = fs.openSync(encrypted, 'w');
  const result = spawnSync(process.execPath, [SCRIPT, 'pack', db, '-'], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
    timeout: 30000,
    stdio: ['ignore', fd, 'pipe'],
    env: {
      ...process.env,
      OPSC_FILES_VOLUME_ROOT: root,
      OPSC_REPOSITORY_PATH: path.join(root, '.opscore', 'active'),
      OPSC_BACKUP_ENCRYPTION_KEY: KEY_B64
    }
  });
  fs.closeSync(fd);
  if (result.status !== 0) throw new Error('pack failed: ' + result.stderr);
  const plainFile = path.join(dir, 'real.plain');
  await bundle.decryptBundle(encrypted, plainFile, KEY);
  return { plain: fs.readFileSync(plainFile), encrypted };
}

/** Re-frame a header over the real container layout. */
function reframe(plain, mutate) {
  const headerLength = plain.readUInt32BE(MAGIC.length);
  const header = JSON.parse(plain.subarray(MAGIC.length + 4, MAGIC.length + 4 + headerLength).toString('utf8'));
  mutate(header);
  const headerBytes = Buffer.from(JSON.stringify(header), 'utf8');
  const size = Buffer.alloc(4);
  size.writeUInt32BE(headerBytes.length, 0);
  return Buffer.concat([MAGIC, size, headerBytes, DB_PAYLOAD]);
}

async function writeBundle(dir, plainBuffer) {
  const plain = path.join(dir, 'case.plain');
  fs.writeFileSync(plain, plainBuffer);
  const encrypted = path.join(dir, 'case.aesgcm');
  await bundle.encryptPlaintext(plain, encrypted, KEY);
  return { plain, encrypted };
}

function linkActive(root, generation) {
  const active = path.join(root, '.opscore', 'active');
  try { fs.rmSync(active, { force: true }); } catch {}
  fs.symlinkSync(path.join('generations', generation), active);
}

function cli(command, root, input) {
  return spawnSync(process.execPath, [SCRIPT, command], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
    timeout: 30000,
    input,
    env: {
      ...process.env,
      OPSC_FILES_VOLUME_ROOT: root,
      OPSC_BACKUP_ENCRYPTION_KEY: KEY_B64,
      OPSC_RESTORE_DATABASE_NAME: 'opscore_test',
      OPSC_RESTORE_STAGING_DATABASE_NAME: 'opscore_test_stage',
      OPSC_RESTORE_PREVIOUS_DATABASE_NAME: 'opscore_test_before',
      OPSC_RESTORE_PREVIOUS_APP_RUNNING: '0',
      OPSC_RESTORE_PREVIOUS_WEBHOOK_WORKER_RUNNING: '0'
    }
  });
}

test('C2: a real pack output parses with its attachment entry', async () => {
  const dir = tmp('opsc-real-');
  const { plain } = await realPlaintext(dir);
  const file = path.join(dir, 'real.plain');
  fs.writeFileSync(file, plain);
  const parsed = await bundle.parsePlainBundle(file, bundle.DEFAULT_MAX_TOTAL_BYTES);
  const fileEntries = parsed.header.files.entries.filter((entry) => entry.type === 'file');
  assert.equal(fileEntries.length, 1, 'exactly one attachment file entry');
  assert.equal(fileEntries[0].path, 'files/a.txt');
  assert.equal(parsed.header.files.totalBytes, ATTACHMENT.length);
  assert.doesNotThrow(() => bundle.assertAttachmentPresence(parsed.header.files.entries));
});

test('C2: parser rejects a bundle whose attachment entry list is empty', async () => {
  const dir = tmp('opsc-empty-entries-');
  const { plain } = await realPlaintext(dir);
  const empty = reframe(plain, (header) => {
    header.files.entries = [];
    header.files.totalBytes = 0;
  });
  const { plain: file } = await writeBundle(dir, empty);
  await assert.rejects(
    () => bundle.parsePlainBundle(file, bundle.DEFAULT_MAX_TOTAL_BYTES),
    (error) => error && error.code === 'BACKUP_BUNDLE_ATTACHMENTS_EMPTY',
    'a bundle with zero attachment entries must be rejected by the parser'
  );
});

test('C2: parser rejects directory-only entries with no attachment file', async () => {
  const dir = tmp('opsc-dir-only-');
  const { plain } = await realPlaintext(dir);
  const dirsOnly = reframe(plain, (header) => {
    header.files.entries = [{ path: 'files/empty', type: 'directory', bytes: 0 }];
    header.files.totalBytes = 0;
  });
  const { plain: file } = await writeBundle(dir, dirsOnly);
  await assert.rejects(
    () => bundle.parsePlainBundle(file, bundle.DEFAULT_MAX_TOTAL_BYTES),
    (error) => error && error.code === 'BACKUP_BUNDLE_ATTACHMENTS_EMPTY',
    'a bundle without at least one attachment file must be rejected'
  );
});

test('C2: unpack refuses an empty-attachment bundle before any journal or generation', async () => {
  const dir = tmp('opsc-empty-unpack-');
  const { plain } = await realPlaintext(dir);
  const empty = reframe(plain, (header) => {
    header.files.entries = [];
    header.files.totalBytes = 0;
  });
  const { encrypted } = await writeBundle(dir, empty);
  const root = tmp('opsc-empty-root-');
  const result = cli('unpack', root, fs.readFileSync(encrypted));
  const output = String(result.stdout || '') + String(result.stderr || '');
  assert.notEqual(result.status, 0, 'unpack must exit non-zero: ' + output);
  assert.match(output, /BACKUP_BUNDLE_ATTACHMENTS_EMPTY/, output);
  assert.equal(storage.readJournal(root), null, 'no restore journal may be written');
  assert.equal(fs.existsSync(path.join(root, '.opscore', 'generations')), false,
    'no generation may be created');
});

test('C2: a corrupt payload fails closed with no journal and no generation', async () => {
  const dir = tmp('opsc-corrupt-');
  const { plain } = await realPlaintext(dir);
  const corrupt = Buffer.from(plain);
  const headerLength = corrupt.readUInt32BE(MAGIC.length);
  const dataStart = MAGIC.length + 4 + headerLength;
  corrupt[dataStart] ^= 0xff;
  const { encrypted } = await writeBundle(dir, corrupt);
  const root = tmp('opsc-corrupt-root-');
  const result = cli('unpack', root, fs.readFileSync(encrypted));
  const output = String(result.stdout || '') + String(result.stderr || '');
  assert.notEqual(result.status, 0, 'corrupt bundle must be rejected: ' + output);
  assert.match(output, /BACKUP_BUNDLE_DATABASE_DIGEST_MISMATCH|BACKUP_AUTHENTICATION_FAILED/, output);
  assert.equal(storage.readJournal(root), null, 'no journal on a corrupt bundle');
  assert.equal(fs.existsSync(path.join(root, '.opscore', 'generations')), false,
    'a corrupt bundle must not create a generation');
});

test('C2: pack-side policy refuses an attachment set with no files', () => {
  assert.throws(() => bundle.assertAttachmentPresence([]),
    (error) => error && error.code === 'ATTACHMENT_ARCHIVE_MISSING');
  assert.throws(() => bundle.assertAttachmentPresence([{ path: 'files/empty', type: 'directory', bytes: 0 }]),
    (error) => error && error.code === 'ATTACHMENT_ARCHIVE_MISSING');
  assert.equal(bundle.assertAttachmentPresence([{ path: 'files/a.txt', type: 'file', bytes: 3 }]), 1);
});

test('C2: pack CLI refuses a files root with only empty directories', () => {
  const dir = tmp('opsc-pack-empty-');
  const root = path.join(dir, 'files-root');
  const gen = path.join(root, '.opscore', 'generations', 'gen-0001');
  fs.mkdirSync(path.join(gen, 'files', 'empty'), { recursive: true });
  fs.symlinkSync(path.join('generations', 'gen-0001'), path.join(root, '.opscore', 'active'));
  const db = path.join(dir, 'database.dump');
  fs.writeFileSync(db, DB_PAYLOAD);
  const result = spawnSync(process.execPath, [SCRIPT, 'pack', db, '-'], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
    timeout: 30000,
    env: {
      ...process.env,
      OPSC_FILES_VOLUME_ROOT: root,
      OPSC_REPOSITORY_PATH: path.join(root, '.opscore', 'active'),
      OPSC_BACKUP_ENCRYPTION_KEY: KEY_B64
    }
  });
  assert.notEqual(result.status, 0, 'pack must refuse a database-only bundle');
  assert.match(String(result.stderr || ''), /ATTACHMENT_ARCHIVE_MISSING/, String(result.stderr));
});

test('C1: the named #564 guards are present and wired before the database swap', () => {
  const hooks = fs.readFileSync(path.join(__dirname, '../scripts/self-hosted-install-hooks.sh'), 'utf8');
  const body = hooks.slice(hooks.indexOf('restore() ('));
  assert.match(hooks, /ATTACHMENT_RESTORE_FAILED/, 'installer must fail closed on attachment verification');
  assert.match(body, /self-hosted-backup-bundle\.js attachments-verify/, 'restore must run the verifier');
  const verifyAt = body.indexOf('attachments-verify');
  const swapAt = body.indexOf('ALTER DATABASE');
  const switchAt = body.indexOf('storage-layout.js switch');
  assert.ok(verifyAt > -1 && swapAt > -1 && switchAt > -1, 'restore phases must all be present');
  assert.ok(verifyAt < swapAt, 'attachments must be verified before the database rename');
  assert.ok(verifyAt < switchAt, 'attachments must be verified before the generation switch');
});

test('C1: verifyStagedAttachments refuses an empty staged generation', () => {
  const root = tmp('opsc-verify-guard-');
  storage.ensureLayout(root);
  const first = path.join(root, '.opscore', 'generations', 'gen-aaaaaaaa');
  fs.mkdirSync(first, { recursive: true });
  linkActive(root, 'gen-aaaaaaaa');
  const staging = storage.createStagingGeneration(root);
  storage.registerPreparedRestore(root, staging.previousGeneration, staging.generationId,
    sha256(Buffer.from('bundle')), {
      databaseName: 'db_one', stagingDatabaseName: 'db_two', previousDatabaseName: 'db_three'
    });
  assert.throws(() => bundle.verifyStagedAttachments(root),
    (error) => error && error.code === 'ATTACHMENT_ARCHIVE_MISSING',
    'a journaled generation with zero files must be refused');

  fs.mkdirSync(path.join(staging.directory, 'files'), { recursive: true });
  fs.writeFileSync(path.join(staging.directory, 'files', 'a.txt'), ATTACHMENT);
  const verdict = bundle.verifyStagedAttachments(root);
  assert.equal(verdict.status, 'PASS');
  assert.equal(verdict.attachmentFiles, 1);
});

test('C1: verifyStagedAttachments refuses to run without a PREPARED journal', () => {
  const root = tmp('opsc-verify-nojournal-');
  storage.ensureLayout(root);
  const gen = path.join(root, '.opscore', 'generations', 'gen-bbbbbbbb');
  fs.mkdirSync(gen, { recursive: true });
  fs.writeFileSync(path.join(gen, 'a.txt'), ATTACHMENT);
  linkActive(root, 'gen-bbbbbbbb');
  assert.throws(() => bundle.verifyStagedAttachments(root),
    (error) => error && error.code === 'SELF_HOSTED_RESTORE_NOT_PREPARED');
});

test('C2: failed unpack of an empty-attachment bundle leaves the active pointer untouched and finalize refuses', async () => {
  const dir = tmp('opsc-empty-pointer-');
  const { plain } = await realPlaintext(dir);
  const empty = reframe(plain, (header) => {
    header.files.entries = [];
    header.files.totalBytes = 0;
  });
  const { encrypted } = await writeBundle(dir, empty);
  const root = tmp('opsc-empty-ptr-root-');
  storage.ensureLayout(root);
  const before = storage.currentTarget(root);
  const result = cli('unpack', root, fs.readFileSync(encrypted));
  const output = String(result.stdout || '') + String(result.stderr || '');
  assert.notEqual(result.status, 0, 'unpack must fail closed: ' + output);
  assert.match(output, /BACKUP_BUNDLE_ATTACHMENTS_EMPTY/, output);
  assert.equal(storage.readJournal(root), null, 'no journal may exist after the refused unpack');
  assert.equal(storage.currentTarget(root), before, 'the active generation must not move');
  assert.throws(() => storage.finalizeRestore(root),
    (error) => error && error.code === 'SELF_HOSTED_RESTORE_NOT_SWITCHED',
    'finalize must refuse without a SWITCHED journal — no RESTORE_OK path exists');
});

test('C1: storage switch fails closed and keeps the journal PREPARED when the source generation drifted', () => {
  const root = tmp('opsc-switch-guard-');
  storage.ensureLayout(root);
  const previous = storage.currentTarget(root);
  const staging = storage.createStagingGeneration(root);
  fs.writeFileSync(path.join(staging.directory, 'f.txt'), ATTACHMENT);
  storage.registerPreparedRestore(root, previous, staging.generationId, 'a'.repeat(64), {
    databaseName: 'opscore_test',
    stagingDatabaseName: 'opscore_stage',
    previousDatabaseName: 'opscore_before'
  });
  const drift = 'generations/drift-0001';
  fs.mkdirSync(path.join(root, '.opscore', drift), { recursive: true });
  linkActive(root, 'drift-0001');
  assert.throws(() => storage.switchPreparedRestore(root),
    (error) => error && error.code === 'SELF_HOSTED_RESTORE_SOURCE_GENERATION_CHANGED',
    'switch must refuse when the active pointer no longer matches the prepared source');
  assert.equal(storage.readJournal(root).phase, 'PREPARED',
    'a failed switch must leave the journal PREPARED so recovery/rollback stays available');
});

test('hook contract: attachments-verify CLI exits non-zero with ATTACHMENT_ARCHIVE_MISSING on an empty staged generation', () => {
  const root = tmp('opsc-verify-cli-empty-');
  storage.ensureLayout(root);
  const previous = storage.currentTarget(root);
  const staging = storage.createStagingGeneration(root);
  storage.registerPreparedRestore(root, previous, staging.generationId, 'b'.repeat(64), {
    databaseName: 'opscore_test',
    stagingDatabaseName: 'opscore_stage',
    previousDatabaseName: 'opscore_before'
  });
  const result = spawnSync(process.execPath, [SCRIPT, 'attachments-verify'], {
    cwd: path.join(__dirname, '..'),
    encoding: 'utf8',
    timeout: 30000,
    env: { ...process.env, OPSC_FILES_VOLUME_ROOT: root, OPSC_BACKUP_ENCRYPTION_KEY: KEY_B64 }
  });
  const output = String(result.stdout || '') + String(result.stderr || '');
  assert.notEqual(result.status, 0, 'the verifier must exit non-zero: ' + output);
  assert.match(output, /ATTACHMENT_ARCHIVE_MISSING/, output);
});
