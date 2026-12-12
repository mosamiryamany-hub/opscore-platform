'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { Readable } = require('node:stream');
const { spawnSync } = require('node:child_process');
const storage = require('../scripts/self-hosted-storage-layout');
const {
  safeRelativePath,
  createWorkspace,
  cleanupOrphanedWorkspaces,
  copyFileLimited,
  writeLimitedStream,
  decryptBundle,
  parsePlainBundle,
  PLAINTEXT_MAGIC,
  readKey
} = require('../scripts/self-hosted-backup-bundle');

const script = path.join(__dirname, '../scripts/self-hosted-backup-bundle.js');

function run(command, input, root, key, extraEnv = {}) {
  return spawnSync(process.execPath, [script, command], {
    cwd: path.join(__dirname, '..'),
    input,
    encoding: null,
    maxBuffer: 64 * 1024 * 1024,
    timeout: 30000,
    env: {
      ...process.env,
      OPSC_FILES_VOLUME_ROOT: root,
      OPSC_REPOSITORY_PATH: path.join(root, '.opscore', 'active'),
      OPSC_BACKUP_ENCRYPTION_KEY: key,
      OPSC_RESTORE_DATABASE_NAME: 'opscore_test',
      OPSC_RESTORE_STAGING_DATABASE_NAME: 'opscore_test_stage',
      OPSC_RESTORE_PREVIOUS_DATABASE_NAME: 'opscore_test_before',
      OPSC_RESTORE_PREVIOUS_APP_RUNNING: '0',
      OPSC_RESTORE_PREVIOUS_WEBHOOK_WORKER_RUNNING: '0',
      ...extraEnv
    }
  });
}
test('bounded stream writer accepts exact limit and rejects one byte over while cleaning partial output', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-stream-limit-'));
  const exact = path.join(root, 'exact.dump');
  const overflow = path.join(root, 'overflow.dump');
  try {
    assert.equal(await writeLimitedStream(Readable.from([Buffer.from('1234'), Buffer.from('5678')]),
      exact, 8, 'BACKUP_DATABASE_SIZE_LIMIT_EXCEEDED'), 8);
    assert.deepEqual(fs.readFileSync(exact), Buffer.from('12345678'));
    await assert.rejects(
      writeLimitedStream(Readable.from([Buffer.from('1234'), Buffer.from('56789')]),
        overflow, 8, 'BACKUP_DATABASE_SIZE_LIMIT_EXCEEDED'),
      /BACKUP_DATABASE_SIZE_LIMIT_EXCEEDED/
    );
    assert.equal(fs.existsSync(overflow), false, 'stream overflow must remove partial plaintext output');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('file-backed database input is streamed under the exact byte budget', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-file-input-limit-'));
  const source = path.join(root, 'source.dump');
  const output = path.join(root, 'copy.dump');
  try {
    fs.writeFileSync(source, Buffer.from('12345678'), { mode: 0o600 });
    assert.equal(await copyFileLimited(source, output, 8, 'BACKUP_DATABASE_SIZE_LIMIT_EXCEEDED'), 8);
    assert.deepEqual(fs.readFileSync(output), Buffer.from('12345678'));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('file-backed database input aborts and removes partial output one byte over budget', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-file-input-overflow-'));
  const source = path.join(root, 'source.dump');
  const output = path.join(root, 'copy.dump');
  try {
    fs.writeFileSync(source, Buffer.from('123456789'), { mode: 0o600 });
    await assert.rejects(
      copyFileLimited(source, output, 8, 'BACKUP_DATABASE_SIZE_LIMIT_EXCEEDED'),
      /BACKUP_DATABASE_SIZE_LIMIT_EXCEEDED/
    );
    assert.equal(fs.existsSync(output), false, 'overflow must not leave a partial plaintext dump');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('file-backed database input rejects symlinks and hardlinks', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-file-input-links-'));
  const source = path.join(root, 'source.dump');
  const output = path.join(root, 'copy.dump');
  const hardlink = path.join(root, 'hardlink.dump');
  const symlink = path.join(root, 'symlink.dump');
  try {
    fs.writeFileSync(source, Buffer.from('database'), { mode: 0o600 });
    fs.linkSync(source, hardlink);
    fs.symlinkSync(source, symlink);
    await assert.rejects(copyFileLimited(hardlink, output, 64, 'BACKUP_DATABASE_SIZE_LIMIT_EXCEEDED'),
      /BACKUP_DUMP_UNREADABLE/);
    await assert.rejects(copyFileLimited(symlink, output, 64, 'BACKUP_DATABASE_SIZE_LIMIT_EXCEEDED'));
    assert.equal(fs.existsSync(output), false);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function makeRoot() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-self-hosted-bundle-'));
  fs.mkdirSync(path.join(root, 'org-original'), { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(root, 'org-original', 'existing.txt'), 'original attachment', { mode: 0o600 });
  const initial = storage.ensureLayout(root);
  assert.equal(initial.restorePending, false);
  return root;
}
const key = () => crypto.randomBytes(32).toString('base64');

test('encrypted recovery bundle restores the database stream and atomically switches the complete attachment generation', () => {
  const root = makeRoot();
  const secret = key();
  const database = Buffer.from('controlled PostgreSQL custom archive test bytes');
  try {
    const active = path.join(root, '.opscore', 'active');
    fs.mkdirSync(path.join(active, 'org-new'), { recursive: true });
    fs.writeFileSync(path.join(active, 'org-new', 'during-snapshot.txt'), 'present in snapshot', { mode: 0o600 });

    const packed = run('pack', database, root, secret);
    assert.equal(packed.status, 0, packed.stderr.toString());
    assert.ok(packed.stdout.length > 64, 'encrypted bundle must contain an authenticated payload');
    assert.match(packed.stderr.toString(), /"status":"PASS"/);
    assert.match(packed.stderr.toString(), /"encryption":"AES-256-GCM"/);

    fs.writeFileSync(path.join(active, 'org-original', 'existing.txt'), 'mutated after snapshot', { mode: 0o600 });
    fs.writeFileSync(path.join(active, 'stale-after-snapshot.txt'), 'must disappear after restore', { mode: 0o600 });

    const restored = run('unpack', packed.stdout, root, secret);
    assert.equal(restored.status, 0, restored.stderr.toString());
    assert.deepEqual(restored.stdout, database, 'unpack emits only the verified PostgreSQL archive on stdout');
    assert.match(restored.stderr.toString(), /"phase":"PREPARED"/);
    assert.throws(() => storage.assertReady(root), /SELF_HOSTED_RESTORE_RECOVERY_REQUIRED/);

    const switched = storage.switchPreparedRestore(root);
    assert.equal(switched.activeGeneration.startsWith('generations/restore-'), true);
    storage.assertReady(root);
    const newActive = path.join(root, '.opscore', 'active');
    assert.equal(fs.readFileSync(path.join(newActive, 'org-original', 'existing.txt'), 'utf8'), 'original attachment');
    assert.equal(fs.readFileSync(path.join(newActive, 'org-new', 'during-snapshot.txt'), 'utf8'), 'present in snapshot');
    assert.equal(fs.existsSync(path.join(newActive, 'stale-after-snapshot.txt')), false);

    const finalized = storage.finalizeRestore(root);
    assert.equal(finalized.status, 'FINALIZED');
    assert.equal(storage.readJournal(root), null);
    assert.ok(fs.existsSync(path.join(root, '.opscore', finalized.retainedGeneration, 'org-original', 'existing.txt')),
      'the previous generation remains available for rollback/retention review');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('item60 — database dump and attachment manifest share one authenticated snapshot id', async () => {
  const root = makeRoot();
  const secret = key();
  try {
    const active = path.join(root, '.opscore', 'active');
    fs.mkdirSync(path.join(active, 'org-snapshot'), { recursive: true });
    fs.writeFileSync(path.join(active, 'org-snapshot', 'attachment.txt'), 'same logical snapshot', { mode: 0o600 });

    const packed = run('pack', Buffer.from('database snapshot payload'), root, secret);
    assert.equal(packed.status, 0, packed.stderr.toString());

    const encryptedFile = path.join(root, 'snapshot.bundle.aesgcm');
    const plaintextFile = path.join(root, 'snapshot.bundle.plain');
    fs.writeFileSync(encryptedFile, packed.stdout, { mode: 0o600 });
    await decryptBundle(encryptedFile, plaintextFile, readKey(secret));
    const parsed = await parsePlainBundle(plaintextFile);
    const snapshotId = parsed.header.snapshotId;
    assert.match(snapshotId, /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i);
    assert.equal(parsed.header.database.snapshotId, snapshotId);
    assert.equal(parsed.header.files.snapshotId, snapshotId);

    const plainBytes = fs.readFileSync(plaintextFile);
    const payload = plainBytes.subarray(parsed.dataOffset);
    const mismatchedHeader = {
      ...parsed.header,
      files: { ...parsed.header.files, snapshotId: crypto.randomUUID() }
    };
    const headerBytes = Buffer.from(JSON.stringify(mismatchedHeader), 'utf8');
    const headerLength = Buffer.alloc(4);
    headerLength.writeUInt32BE(headerBytes.length, 0);
    const mismatchedFile = path.join(root, 'mismatched-snapshot.bundle.plain');
    fs.writeFileSync(mismatchedFile, Buffer.concat([PLAINTEXT_MAGIC, headerLength, headerBytes, payload]), { mode: 0o600 });
    await assert.rejects(() => parsePlainBundle(mismatchedFile), /BACKUP_BUNDLE_SNAPSHOT_ID_MISMATCH/);

    // Backward compatibility: pre-binding v1 bundles remain readable, but new
    // bundles must carry a single shared snapshot id across both resources.
    const legacyHeader = { ...parsed.header, database: { ...parsed.header.database }, files: { ...parsed.header.files } };
    delete legacyHeader.snapshotId;
    delete legacyHeader.database.snapshotId;
    delete legacyHeader.files.snapshotId;
    const legacyHeaderBytes = Buffer.from(JSON.stringify(legacyHeader), 'utf8');
    const legacyLength = Buffer.alloc(4);
    legacyLength.writeUInt32BE(legacyHeaderBytes.length, 0);
    const legacyFile = path.join(root, 'legacy-v1.bundle.plain');
    fs.writeFileSync(legacyFile, Buffer.concat([PLAINTEXT_MAGIC, legacyLength, legacyHeaderBytes, payload]), { mode: 0o600 });
    await assert.doesNotReject(() => parsePlainBundle(legacyFile));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('failed restore can roll back a prepared generation without changing the active files', () => {
  const root = makeRoot();
  const secret = key();
  try {
    const database = Buffer.from('database payload');
    const packed = run('pack', database, root, secret);
    assert.equal(packed.status, 0, packed.stderr.toString());
    const active = path.join(root, '.opscore', 'active');
    fs.writeFileSync(path.join(active, 'org-original', 'existing.txt'), 'live-before-failed-restore');

    const restored = run('unpack', packed.stdout, root, secret);
    assert.equal(restored.status, 0, restored.stderr.toString());
    const journal = storage.readJournal(root);
    assert.ok(journal);
    const result = storage.rollbackRestore(root);
    assert.equal(result.status, 'ROLLED_BACK');
    assert.equal(fs.readFileSync(path.join(active, 'org-original', 'existing.txt'), 'utf8'), 'live-before-failed-restore');
    assert.equal(fs.existsSync(path.join(root, '.opscore', journal.targetGeneration)), false,
      'failed stage is removed only after the previous pointer is restored');
    assert.equal(storage.readJournal(root), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('wrong keys and modified ciphertext fail closed without creating a restore journal', () => {
  const root = makeRoot();
  const secret = key();
  try {
    const packed = run('pack', Buffer.from('db'), root, secret);
    assert.equal(packed.status, 0, packed.stderr.toString());

    const wrongKey = run('unpack', packed.stdout, root, key());
    assert.notEqual(wrongKey.status, 0);
    assert.equal(storage.readJournal(root), null);
    assert.match(wrongKey.stderr.toString(), /BACKUP_AUTHENTICATION_FAILED|Unsupported state|bad decrypt|authentication/i);

    const changed = Buffer.from(packed.stdout);
    changed[changed.length - 1] ^= 0x01;
    const tampered = run('unpack', changed, root, secret);
    assert.notEqual(tampered.status, 0);
    assert.equal(storage.readJournal(root), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('bundle path validation rejects absolute paths, traversal, duplicate separators and backslashes', () => {
  for (const value of ['/etc/passwd', '../escape', 'org/../../escape', 'org//file', 'org\\file']) {
    assert.throws(() => safeRelativePath(value), /BACKUP_BUNDLE_PATH_INVALID/);
  }
  assert.equal(safeRelativePath('org-1/evidence/file.pdf'), 'org-1/evidence/file.pdf');
});

test('bundle creation refuses symlinks and special entries in the active attachment tree', () => {
  const root = makeRoot();
  const secret = key();
  try {
    const active = path.join(root, '.opscore', 'active');
    fs.symlinkSync('/etc/passwd', path.join(active, 'host-file-link'));
    const packed = run('pack', Buffer.from('db'), root, secret);
    assert.notEqual(packed.status, 0);
    assert.match(packed.stderr.toString(), /BACKUP_FILES_SYMLINK_REJECTED/);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rollback intent is durable and keeps app startup fail-closed until both resources are restored', () => {
  const root = makeRoot();
  try {
    const staged = storage.createStagingGeneration(root);
    fs.writeFileSync(path.join(staged.directory, 'replacement.txt'), 'candidate files');
    const bundleSha256 = crypto.createHash('sha256').update('bundle').digest('hex');
    storage.registerPreparedRestore(root, staged.previousGeneration, staged.generationId, bundleSha256, {
      databaseName: 'opscore_test',
      stagingDatabaseName: 'opscore_test_stage',
      previousDatabaseName: 'opscore_test_before',
      appWasRunning: true,
      webhookWorkerWasRunning: false
    });
    storage.switchPreparedRestore(root);
    const marked = storage.markRollbackRestore(root);
    assert.equal(marked.phase, 'ROLLING_BACK');
    assert.equal(storage.readJournal(root).phase, 'ROLLING_BACK');
    assert.throws(() => storage.assertReady(root), /SELF_HOSTED_RESTORE_RECOVERY_REQUIRED/);

    const rolledBack = storage.rollbackRestore(root);
    assert.equal(rolledBack.status, 'ROLLED_BACK');
    assert.equal(storage.currentTarget(root), staged.previousGeneration);
    assert.equal(storage.readJournal(root), null);
    assert.equal(fs.existsSync(path.join(root, '.opscore', staged.generationId)), false);
    assert.equal(fs.existsSync(path.join(root, '.opscore', staged.previousGeneration, 'org-original', 'existing.txt')), true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('rollback intent can be marked idempotently after a crash during compensation', () => {
  const root = makeRoot();
  try {
    const staged = storage.createStagingGeneration(root);
    fs.writeFileSync(path.join(staged.directory, 'replacement.txt'), 'candidate files');
    storage.registerPreparedRestore(root, staged.previousGeneration, staged.generationId,
      crypto.createHash('sha256').update('bundle-2').digest('hex'), {
        databaseName: 'opscore_test',
        stagingDatabaseName: 'opscore_test_stage',
        previousDatabaseName: 'opscore_test_before',
        appWasRunning: false,
        webhookWorkerWasRunning: true
      });
    const first = storage.markRollbackRestore(root);
    const second = storage.markRollbackRestore(root);
    assert.equal(first.status, 'ROLLBACK_MARKED');
    assert.equal(second.status, 'ROLLBACK_ALREADY_MARKED');
    const recovered = storage.rollbackRestore(root);
    assert.equal(recovered.status, 'ROLLED_BACK');
    assert.equal(storage.readJournal(root), null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
test('backup bundle enforces the configured total database and attachment byte budget', () => {
  const root = makeRoot();
  const secret = key();
  try {
    const oversizedDatabase = run('pack', Buffer.from('database payload exceeds cap'), root, secret, {
      OPSC_BACKUP_MAX_TOTAL_BYTES: '8'
    });
    assert.notEqual(oversizedDatabase.status, 0);
    assert.match(oversizedDatabase.stderr.toString(), /BACKUP_DATABASE_SIZE_LIMIT_EXCEEDED/);
    assert.equal(oversizedDatabase.stdout.length, 0, 'no partial encrypted artifact is published');

    const active = path.join(root, '.opscore', 'active');
    fs.writeFileSync(path.join(active, 'large-attachment.bin'), Buffer.alloc(24, 7), { mode: 0o600 });
    const oversizedPair = run('pack', Buffer.from('db'), root, secret, {
      OPSC_BACKUP_MAX_TOTAL_BYTES: '16'
    });
    assert.notEqual(oversizedPair.status, 0);
    assert.match(oversizedPair.stderr.toString(), /BACKUP_FILES_SIZE_LIMIT_EXCEEDED/);
    assert.equal(oversizedPair.stdout.length, 0, 'database plus attachments are bounded as one pair');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('restore rejects a valid authenticated bundle that exceeds the configured payload budget', () => {
  const root = makeRoot();
  const secret = key();
  try {
    const database = Buffer.from('database larger than the restore budget');
    const packed = run('pack', database, root, secret, { OPSC_BACKUP_MAX_TOTAL_BYTES: '1024' });
    assert.equal(packed.status, 0, packed.stderr.toString());

    const restored = run('unpack', packed.stdout, root, secret, { OPSC_BACKUP_MAX_TOTAL_BYTES: '8' });
    assert.notEqual(restored.status, 0);
    assert.match(restored.stderr.toString(), /BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED/);
    assert.equal(restored.stdout.length, 0);
    assert.equal(storage.readJournal(root), null, 'oversized bundle must be rejected before a restore journal is published');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});


test('backup and restore enforce the complete uncompressed bundle size at the exact byte boundary', async () => {
  const root = makeRoot();
  const secret = key();
  const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-backup-exact-limit-'));
  const encryptedFile = path.join(scratch, 'seed.bundle.aesgcm');
  const plaintextFile = path.join(scratch, 'seed.bundle.plain');
  try {
    const database = Buffer.from('exact-boundary-database');
    const seed = run('pack', database, root, secret, { OPSC_BACKUP_MAX_TOTAL_BYTES: '1048576' });
    assert.equal(seed.status, 0, seed.stderr.toString());
    fs.writeFileSync(encryptedFile, seed.stdout, { mode: 0o600, flag: 'wx' });
    await decryptBundle(encryptedFile, plaintextFile, readKey(secret), 1048576);
    const exactLimitBytes = fs.statSync(plaintextFile).size;
    assert.ok(exactLimitBytes > database.length, 'measured total includes manifest and framing');

    const exactPack = run('pack', database, root, secret, {
      OPSC_BACKUP_MAX_TOTAL_BYTES: String(exactLimitBytes)
    });
    assert.equal(exactPack.status, 0, exactPack.stderr.toString());
    assert.match(exactPack.stderr.toString(),
      new RegExp('"totalUncompressedBundleBytes":' + exactLimitBytes));

    const oneByteOverPack = run('pack', database, root, secret, {
      OPSC_BACKUP_MAX_TOTAL_BYTES: String(exactLimitBytes - 1)
    });
    assert.notEqual(oneByteOverPack.status, 0);
    assert.match(oneByteOverPack.stderr.toString(), /BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED/);
    assert.equal(oneByteOverPack.stdout.length, 0, 'no partial encrypted artifact is published');

    const exactRestore = run('unpack', exactPack.stdout, root, secret, {
      OPSC_BACKUP_MAX_TOTAL_BYTES: String(exactLimitBytes)
    });
    assert.equal(exactRestore.status, 0, exactRestore.stderr.toString());
    assert.deepEqual(exactRestore.stdout, database);
    assert.equal(storage.rollbackRestore(root).status, 'ROLLED_BACK');

    const oneByteOverRestore = run('unpack', exactPack.stdout, root, secret, {
      OPSC_BACKUP_MAX_TOTAL_BYTES: String(exactLimitBytes - 1)
    });
    assert.notEqual(oneByteOverRestore.status, 0);
    assert.match(oneByteOverRestore.stderr.toString(), /BACKUP_BUNDLE_SIZE_LIMIT_EXCEEDED/);
    assert.equal(oneByteOverRestore.stdout.length, 0);
    assert.equal(storage.readJournal(root), null, 'oversized restore rejected before journaling');
  } finally {
    fs.rmSync(scratch, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('orphaned plaintext workspaces are reaped without touching a live workspace', async () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-backup-workspace-test-'));
  let live;
  try {
    live = await createWorkspace('pack', { OPSC_BACKUP_TMP_DIR: base });
    const orphan = path.join(base, 'opscore-bundle-restore-orphaned');
    fs.mkdirSync(orphan, { mode: 0o700 });
    fs.writeFileSync(path.join(orphan, '.opscore-workspace-owner.json'), JSON.stringify({
      pid: 2147483647,
      startTicks: '1',
      createdAt: '2026-11-01T00:00:00.000Z'
    }) + '\n', { mode: 0o600 });
    fs.writeFileSync(path.join(orphan, 'bundle.plain'), 'sensitive plaintext residue', { mode: 0o600 });

    const removed = await cleanupOrphanedWorkspaces(base);
    assert.equal(removed, 1);
    assert.equal(fs.existsSync(orphan), false, 'workspace owned by an exited process is removed');
    assert.equal(fs.existsSync(live.directory), true, 'workspace owned by the current process is retained');
  } finally {
    if (live) await live.cleanup();
    fs.rmSync(base, { recursive: true, force: true });
  }
});

