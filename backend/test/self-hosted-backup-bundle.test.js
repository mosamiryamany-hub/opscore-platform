'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawnSync } = require('node:child_process');
const storage = require('../scripts/self-hosted-storage-layout');
const { safeRelativePath } = require('../scripts/self-hosted-backup-bundle');

const script = path.join(__dirname, '../scripts/self-hosted-backup-bundle.js');

function run(command, input, root, key) {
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
      OPSC_RESTORE_PREVIOUS_WEBHOOK_WORKER_RUNNING: '0'
    }
  });
}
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
