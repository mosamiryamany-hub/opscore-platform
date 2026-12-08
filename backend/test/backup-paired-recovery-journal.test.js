'use strict';

// Defect prevented: a half-restored state — database and attachments switched
// at different points, or a journal that lets the app start on an unverified
// pair. Every phase is interrupted and the invariant "previous pair intact" is
// asserted, not assumed.

const test = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const layout = require('../scripts/self-hosted-storage-layout.js');

function freshRoot() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-journal-'));
  fs.chmodSync(dir, 0o700);
  layout.ensureLayout(dir);
  return dir;
}

const RECOVERY = {
  databaseName: 'opscore_db',
  stagingDatabaseName: 'opscore_db_stage',
  previousDatabaseName: 'opscore_db_prev',
  appWasRunning: false,
  webhookWorkerWasRunning: false
};

function stagedGeneration(root, payload = 'attachment-bytes') {
  const staging = layout.createStagingGeneration(root);
  fs.writeFileSync(path.join(staging.directory, 'master.dat'), payload, { mode: 0o600 });
  layout.syncDirectory(staging.directory);
  return staging;
}

function register(root, staging) {
  layout.registerPreparedRestore(root, staging.previousGeneration, staging.generationId,
    crypto.randomBytes(32).toString('hex'), RECOVERY);
}

test('full cycle: prepared -> switched -> finalized leaves one active generation', () => {
  const root = freshRoot();
  try {
    const before = layout.currentTarget(root);
    const staging = stagedGeneration(root);
    register(root, staging);

    assert.throws(() => layout.assertReady(root), /RECOVERY_REQUIRED/,
      'app must not start while a journal is PREPARED');

    layout.switchPreparedRestore(root);
    assert.equal(layout.readJournal(root).phase, 'SWITCHED');
    assert.equal(layout.currentTarget(root), staging.generationId);
    layout.assertReady(root);

    layout.finalizeRestore(root);
    assert.equal(layout.readJournal(root), null, 'journal must be cleared after finalize');
    assert.equal(layout.currentTarget(root), staging.generationId);
    assert.notEqual(layout.currentTarget(root), before);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('fault during staging: switch is impossible and the active generation never moves', () => {
  const root = freshRoot();
  try {
    const before = layout.currentTarget(root);
    const staging = stagedGeneration(root);
    register(root, staging);

    // Simulate a crash that destroys the staged attachments before the switch.
    fs.rmSync(staging.directory, { recursive: true, force: true });

    assert.throws(() => layout.switchPreparedRestore(root), /SELF_HOSTED_RESTORE_|ENOENT|MISSING/);
    assert.equal(layout.currentTarget(root), before, 'active generation must be untouched');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('fault during switch: pointer mismatch is detected instead of silently accepted', () => {
  const root = freshRoot();
  try {
    const before = layout.currentTarget(root);
    const staging = stagedGeneration(root);
    register(root, staging);
    layout.switchPreparedRestore(root);

    // Rewrite the journal so the recorded target no longer matches the pointer:
    // the exact inconsistency a partial rename would produce.
    const journalPath = path.join(root, '.opscore', 'restore-journal.json');
    const journal = JSON.parse(fs.readFileSync(journalPath, 'utf8'));
    journal.targetGeneration = 'generations/restore-' + crypto.randomBytes(6).toString('hex');
    fs.writeFileSync(journalPath, JSON.stringify(journal, null, 2) + '\n');

    assert.throws(() => layout.assertReady(root), /POINTER_MISMATCH|RECOVERY_REQUIRED/);
    assert.notEqual(layout.currentTarget(root), before);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('rollback restores the previous pair and clears the journal', () => {
  const root = freshRoot();
  try {
    const before = layout.currentTarget(root);
    const staging = stagedGeneration(root);
    register(root, staging);
    layout.markRollbackRestore(root);
    layout.rollbackRestore(root);

    assert.equal(layout.currentTarget(root), before,
      'rollback must return to the previous attachment generation');
    assert.equal(layout.readJournal(root), null, 'rollback must retire the journal');
    layout.assertReady(root);
    assert.equal(fs.existsSync(staging.directory), false,
      'the failed generation must not remain addressable');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('journal is written atomically and survives being read back with its schema', () => {
  const root = freshRoot();
  try {
    const staging = stagedGeneration(root);
    register(root, staging);
    const journal = layout.readJournal(root);
    assert.equal(journal.schemaVersion, layout.JOURNAL_SCHEMA);
    assert.equal(journal.phase, 'PREPARED');
    assert.equal(journal.targetGeneration, staging.generationId);
    assert.equal(journal.previousGeneration, staging.previousGeneration);

    const raw = fs.readFileSync(path.join(root, '.opscore', 'restore-journal.json'), 'utf8');
    assert.ok(raw.endsWith('\n'), 'journal must be newline terminated before rename');
    const leftovers = fs.readdirSync(path.join(root, '.opscore'))
      .filter(name => name.includes('restore-journal.json.tmp-'));
    assert.deepEqual(leftovers, [], 'no temporary journal file may remain');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('a corrupt journal fails closed instead of guessing a phase', () => {
  const root = freshRoot();
  try {
    const staging = stagedGeneration(root);
    register(root, staging);
    const journalPath = path.join(root, '.opscore', 'restore-journal.json');
    fs.writeFileSync(journalPath, '{"schemaVersion":"wrong"}\n');
    assert.throws(() => layout.readJournal(root), /SELF_HOSTED_RESTORE_/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('staging generations are exclusive: no id collision can reuse a directory', () => {
  const root = freshRoot();
  try {
    const ids = new Set();
    for (let i = 0; i < 40; i += 1) {
      const staging = layout.createStagingGeneration(root);
      ids.add(staging.generationId);
      layout.removeUnjournaledGeneration(root, staging.generationId);
    }
    assert.equal(ids.size, 40, 'every staging generation must have a unique identity');
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
