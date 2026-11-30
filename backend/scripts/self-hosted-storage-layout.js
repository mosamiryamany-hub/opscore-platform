'use strict';

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const SCHEMA = 'opscore.self-hosted-storage-layout.v1';
const JOURNAL_SCHEMA = 'opscore.self-hosted-restore-journal.v1';

function rootPath(env = process.env) {
  return path.resolve(env.OPSC_FILES_VOLUME_ROOT || '/var/lib/opscore/files');
}
function fail(code) {
  const error = new Error(code);
  error.code = code;
  throw error;
}
function syncDirectory(directory) {
  const fd = fs.openSync(directory, 'r');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function removeJournal(root) {
  const meta = path.join(root, '.opscore');
  const file = path.join(meta, 'restore-journal.json');
  fs.unlinkSync(file);
  // Journal deletion is the durable commit point for both finalize and rollback.
  syncDirectory(meta);
}
function assertRealDirectory(target, code) {
  let stat;
  try { stat = fs.lstatSync(target); } catch { fail(code); }
  if (!stat.isDirectory() || stat.isSymbolicLink()) fail(code);
}
function activeRelativeTarget(target) {
  if (typeof target !== 'string' || !/^generations\/(?!\.{1,2}$)[A-Za-z0-9][A-Za-z0-9._-]{7,99}$/.test(target)) {
    fail('SELF_HOSTED_STORAGE_ACTIVE_TARGET_INVALID');
  }
  return target;
}
function readJournal(root) {
  const file = path.join(root, '.opscore', 'restore-journal.json');
  let stat;
  try { stat = fs.lstatSync(file); }
  catch (error) {
    if (error && error.code === 'ENOENT') return null;
    throw error;
  }
  if (!stat.isFile() || stat.isSymbolicLink()) fail('SELF_HOSTED_RESTORE_JOURNAL_INVALID');
  let value;
  try { value = JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { fail('SELF_HOSTED_RESTORE_JOURNAL_INVALID'); }
  if (!value || value.schemaVersion !== JOURNAL_SCHEMA ||
      !['PREPARED', 'SWITCHED', 'ROLLING_BACK'].includes(value.phase) ||
      !/^generations\/[A-Za-z0-9._-]{8,100}$/.test(value.previousGeneration || '') ||
      !/^generations\/[A-Za-z0-9._-]{8,100}$/.test(value.targetGeneration || '') ||
      value.previousGeneration === value.targetGeneration) {
    fail('SELF_HOSTED_RESTORE_JOURNAL_INVALID');
  }
  if (value.database) {
    const names = [
      value.database.databaseName,
      value.database.stagingDatabaseName,
      value.database.previousDatabaseName
    ];
    if (!value.services || typeof value.services.appWasRunning !== 'boolean' ||
        typeof value.services.webhookWorkerWasRunning !== 'boolean') {
      fail('SELF_HOSTED_RESTORE_SERVICE_RECOVERY_METADATA_INVALID');
    }
    if (names.some(name => typeof name !== 'string' || !/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(name)) ||
        new Set(names).size !== 3) {
      fail('SELF_HOSTED_RESTORE_DATABASE_RECOVERY_METADATA_INVALID');
    }
  }
  return value;
}
function writeJournal(root, journal) {
  const meta = path.join(root, '.opscore');
  const target = path.join(meta, 'restore-journal.json');
  const temp = target + '.tmp-' + crypto.randomBytes(8).toString('hex');
  const payload = JSON.stringify({ ...journal, schemaVersion: JOURNAL_SCHEMA }, null, 2) + '\n';
  let fd;
  try {
    fd = fs.openSync(temp, 'wx', 0o600);
    fs.writeFileSync(fd, payload);
    fs.fsyncSync(fd);
    fs.closeSync(fd);
    fd = undefined;
    fs.renameSync(temp, target);
    syncDirectory(meta);
  } catch (error) {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
    // If rename already published the journal, this unlink only targets the
    // temporary name and cannot remove the authoritative recovery record.
    try { fs.unlinkSync(temp); } catch {}
    throw error;
  }
}
function currentTarget(root) {
  const active = path.join(root, '.opscore', 'active');
  let stat;
  try { stat = fs.lstatSync(active); } catch { fail('SELF_HOSTED_STORAGE_ACTIVE_MISSING'); }
  if (!stat.isSymbolicLink()) fail('SELF_HOSTED_STORAGE_ACTIVE_NOT_SYMLINK');
  const rel = activeRelativeTarget(fs.readlinkSync(active));
  const generation = path.join(root, '.opscore', rel);
  assertRealDirectory(generation, 'SELF_HOSTED_STORAGE_ACTIVE_GENERATION_MISSING');
  return rel;
}
function createActivePointer(root, relativeTarget) {
  const target = activeRelativeTarget(relativeTarget);
  const meta = path.join(root, '.opscore');
  const generation = path.join(meta, target);
  assertRealDirectory(generation, 'SELF_HOSTED_STORAGE_GENERATION_MISSING');
  const active = path.join(meta, 'active');
  const temp = path.join(meta, '.active-next-' + crypto.randomBytes(8).toString('hex'));
  fs.symlinkSync(target, temp, 'dir');
  try {
    fs.renameSync(temp, active);
  } catch (error) {
    try { fs.unlinkSync(temp); } catch {}
    throw error;
  }
  const dir = fs.openSync(meta, 'r');
  try { fs.fsyncSync(dir); } finally { fs.closeSync(dir); }
}
function copyTree(source, destination) {
  const stat = fs.lstatSync(source);
  if (stat.isSymbolicLink()) fail('SELF_HOSTED_STORAGE_LEGACY_SYMLINK_REJECTED');
  if (stat.isDirectory()) {
    fs.mkdirSync(destination, { recursive: false, mode: 0o700 });
    for (const name of fs.readdirSync(source).sort()) {
      copyTree(path.join(source, name), path.join(destination, name));
    }
    syncDirectory(destination);
    return;
  }
  if (!stat.isFile() || stat.nlink > 1) fail('SELF_HOSTED_STORAGE_LEGACY_SPECIAL_FILE_REJECTED');
  fs.copyFileSync(source, destination, fs.constants.COPYFILE_EXCL);
  fs.chmodSync(destination, 0o600);
  const fd = fs.openSync(destination, 'r+');
  try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
}
function ensureLayout(root = rootPath()) {
  fs.mkdirSync(root, { recursive: true, mode: 0o700 });
  assertRealDirectory(root, 'SELF_HOSTED_STORAGE_ROOT_INVALID');
  const meta = path.join(root, '.opscore');
  if (fs.existsSync(meta)) assertRealDirectory(meta, 'SELF_HOSTED_STORAGE_META_INVALID');
  else fs.mkdirSync(meta, { mode: 0o700 });
  const generations = path.join(meta, 'generations');
  if (fs.existsSync(generations)) assertRealDirectory(generations, 'SELF_HOSTED_STORAGE_GENERATIONS_INVALID');
  else fs.mkdirSync(generations, { mode: 0o700 });

  const active = path.join(meta, 'active');
  if (fs.existsSync(active) || (() => { try { fs.lstatSync(active); return true; } catch { return false; } })()) {
    const target = currentTarget(root);
    const journal = readJournal(root);
    if (journal && (journal.phase === 'PREPARED' || journal.phase === 'ROLLING_BACK')) {
      fail('SELF_HOSTED_RESTORE_RECOVERY_REQUIRED');
    }
    if (journal && journal.phase === 'SWITCHED' && target !== journal.targetGeneration) {
      fail('SELF_HOSTED_RESTORE_JOURNAL_POINTER_MISMATCH');
    }
    return { schemaVersion: SCHEMA, activeGeneration: target, restorePending: Boolean(journal) };
  }

  if (fs.existsSync(path.join(meta, 'restore-journal.json'))) fail('SELF_HOSTED_RESTORE_JOURNAL_WITHOUT_ACTIVE_POINTER');
  const generationId = 'initial-' + crypto.randomBytes(12).toString('hex');
  const generation = path.join(generations, generationId);
  fs.mkdirSync(generation, { mode: 0o700 });
  const legacyNames = fs.readdirSync(root).filter(name => name !== '.opscore').sort();
  try {
    for (const name of legacyNames) copyTree(path.join(root, name), path.join(generation, name));
    syncDirectory(generation);
    syncDirectory(generations);
    const relative = 'generations/' + generationId;
    // Keep the original root intact. The complete copied generation is published
    // through one pointer rename, avoiding partial legacy-file moves after a crash.
    createActivePointer(root, relative);
    return {
      schemaVersion: SCHEMA,
      activeGeneration: relative,
      restorePending: false,
      migratedLegacyEntries: legacyNames.length,
      legacyEntriesPreserved: true
    };
  } catch (error) {
    // Before the pointer is published, preserve the original tree and remove only
    // the incomplete generation created by this invocation.
    try {
      if (!fs.existsSync(active)) {
        const legacyRoot = path.join(meta, 'legacy', generationId);
        if (fs.existsSync(legacyRoot)) {
          for (const name of fs.readdirSync(legacyRoot)) {
            const destination = path.join(root, name);
            if (!fs.existsSync(destination)) fs.renameSync(path.join(legacyRoot, name), destination);
          }
          fs.rmSync(legacyRoot, { recursive: true, force: true });
        }
        fs.rmSync(generation, { recursive: true, force: true });
      }
    } catch {}
    throw error;
  }
}
function assertReady(root = rootPath()) {
  const state = ensureLayout(root);
  const journal = readJournal(root);
  if (journal && journal.phase !== 'SWITCHED') fail('SELF_HOSTED_RESTORE_RECOVERY_REQUIRED');
  if (journal && state.activeGeneration !== journal.targetGeneration) fail('SELF_HOSTED_RESTORE_JOURNAL_POINTER_MISMATCH');
  return state;
}
function createStagingGeneration(root = rootPath()) {
  ensureLayout(root);
  if (readJournal(root)) fail('SELF_HOSTED_RESTORE_ALREADY_IN_PROGRESS');
  const previousGeneration = currentTarget(root);
  const id = 'restore-' + crypto.randomBytes(12).toString('hex');
  const relative = 'generations/' + id;
  const directory = path.join(root, '.opscore', relative);
  fs.mkdirSync(directory, { mode: 0o700 });
  syncDirectory(path.join(root, '.opscore', 'generations'));
  syncDirectory(directory);
  return { generationId: relative, directory, previousGeneration };
}
function safeDatabaseName(value, code) {
  const name = String(value || '');
  if (!/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(name)) fail(code);
  return name;
}
function registerPreparedRestore(root, previousGeneration, targetGeneration, bundleSha256, recovery = {}) {
  if (readJournal(root)) fail('SELF_HOSTED_RESTORE_ALREADY_IN_PROGRESS');
  const current = currentTarget(root);
  if (current !== previousGeneration) fail('SELF_HOSTED_RESTORE_SOURCE_GENERATION_CHANGED');
  const target = activeRelativeTarget(targetGeneration);
  assertRealDirectory(path.join(root, '.opscore', target), 'SELF_HOSTED_RESTORE_TARGET_GENERATION_MISSING');
  if (!/^[a-f0-9]{64}$/.test(String(bundleSha256 || ''))) fail('SELF_HOSTED_RESTORE_BUNDLE_DIGEST_INVALID');
  const databaseName = safeDatabaseName(recovery.databaseName, 'SELF_HOSTED_RESTORE_DATABASE_NAME_INVALID');
  const stagingDatabaseName = safeDatabaseName(recovery.stagingDatabaseName, 'SELF_HOSTED_RESTORE_STAGING_DATABASE_NAME_INVALID');
  const previousDatabaseName = safeDatabaseName(recovery.previousDatabaseName, 'SELF_HOSTED_RESTORE_PREVIOUS_DATABASE_NAME_INVALID');
  if (new Set([databaseName, stagingDatabaseName, previousDatabaseName]).size !== 3) {
    fail('SELF_HOSTED_RESTORE_DATABASE_NAMES_NOT_DISTINCT');
  }
  writeJournal(root, {
    phase: 'PREPARED',
    previousGeneration,
    targetGeneration: target,
    bundleSha256,
    database: {
      databaseName,
      stagingDatabaseName,
      previousDatabaseName
    },
    services: {
      appWasRunning: recovery.appWasRunning === true,
      webhookWorkerWasRunning: recovery.webhookWorkerWasRunning === true
    },
    preparedAt: new Date().toISOString()
  });
}
function switchPreparedRestore(root = rootPath()) {
  const journal = readJournal(root);
  if (!journal || journal.phase !== 'PREPARED') fail('SELF_HOSTED_RESTORE_NOT_PREPARED');
  if (currentTarget(root) !== journal.previousGeneration) fail('SELF_HOSTED_RESTORE_SOURCE_GENERATION_CHANGED');
  createActivePointer(root, journal.targetGeneration);
  writeJournal(root, { ...journal, phase: 'SWITCHED', switchedAt: new Date().toISOString() });
  return { previousGeneration: journal.previousGeneration, activeGeneration: journal.targetGeneration };
}
function markRollbackRestore(root = rootPath()) {
  const journal = readJournal(root);
  if (!journal) fail('SELF_HOSTED_RESTORE_NOT_PENDING');
  if (journal.phase === 'ROLLING_BACK') {
    return { status: 'ROLLBACK_ALREADY_MARKED', phase: journal.phase };
  }
  if (!['PREPARED', 'SWITCHED'].includes(journal.phase)) fail('SELF_HOSTED_RESTORE_PHASE_NOT_ROLLBACKABLE');
  writeJournal(root, {
    ...journal,
    phase: 'ROLLING_BACK',
    rollbackStartedAt: new Date().toISOString()
  });
  return { status: 'ROLLBACK_MARKED', phase: 'ROLLING_BACK' };
}
function rollbackRestore(root = rootPath()) {
  const journal = readJournal(root);
  if (!journal) return { status: 'NO_RESTORE_PENDING' };
  if (!['PREPARED', 'SWITCHED', 'ROLLING_BACK'].includes(journal.phase)) {
    fail('SELF_HOSTED_RESTORE_PHASE_NOT_ROLLBACKABLE');
  }
  const current = currentTarget(root);
  if (current !== journal.previousGeneration) createActivePointer(root, journal.previousGeneration);
  removeJournal(root);
  // The target generation was created by this restore and is not part of the
  // retained pre-restore recovery point. Remove it only after the old pointer
  // is restored and the journal is gone.
  fs.rmSync(path.join(root, '.opscore', journal.targetGeneration), { recursive: true, force: true });
  syncDirectory(path.join(root, '.opscore', 'generations'));
  return { status: 'ROLLED_BACK', activeGeneration: journal.previousGeneration, failedGeneration: journal.targetGeneration };
}
function finalizeRestore(root = rootPath()) {
  const journal = readJournal(root);
  if (!journal || journal.phase !== 'SWITCHED') fail('SELF_HOSTED_RESTORE_NOT_SWITCHED');
  if (currentTarget(root) !== journal.targetGeneration) fail('SELF_HOSTED_RESTORE_ACTIVE_GENERATION_MISMATCH');
  removeJournal(root);
  return { status: 'FINALIZED', activeGeneration: journal.targetGeneration, retainedGeneration: journal.previousGeneration };
}
function removeUnjournaledGeneration(root, relative) {
  const target = activeRelativeTarget(relative);
  const journal = readJournal(root);
  if (journal && (journal.targetGeneration === target || journal.previousGeneration === target)) {
    fail('SELF_HOSTED_RESTORE_GENERATION_REFERENCED_BY_JOURNAL');
  }
  if (currentTarget(root) === target) fail('SELF_HOSTED_RESTORE_CANNOT_REMOVE_ACTIVE_GENERATION');
  fs.rmSync(path.join(root, '.opscore', target), { recursive: true, force: true });
}

function main(argv = process.argv.slice(2)) {
  const command = argv[0];
  const root = argv[1] ? path.resolve(argv[1]) : rootPath();
  let result;
  if (command === 'init' || command === 'assert-ready') result = assertReady(root);
  else if (command === 'switch') result = switchPreparedRestore(root);
  else if (command === 'rollback') result = rollbackRestore(root);
  else if (command === 'mark-rollback') result = markRollbackRestore(root);
  else if (command === 'finalize') result = finalizeRestore(root);
  else if (command === 'status') {
    const journal = readJournal(root);
    result = {
      status: journal ? journal.phase : 'NO_RESTORE_PENDING',
      activeGeneration: currentTarget(root),
      journal
    };
  } else if (command === 'recover-info') {
    const journal = readJournal(root);
    if (!journal) {
      process.stdout.write('NO_RESTORE_PENDING\n');
      return;
    }
    if (!journal.database) fail('SELF_HOSTED_RESTORE_DATABASE_RECOVERY_METADATA_MISSING');
    const values = [
      journal.phase,
      journal.database.databaseName,
      journal.database.stagingDatabaseName,
      journal.database.previousDatabaseName,
      journal.previousGeneration,
      journal.targetGeneration,
      currentTarget(root),
      journal.services.appWasRunning ? '1' : '0',
      journal.services.webhookWorkerWasRunning ? '1' : '0'
    ];
    process.stdout.write(values.join('\t') + '\n');
    return;
  } else if (command === 'remove-generation' && argv[2]) result = (removeUnjournaledGeneration(root, argv[2]), { status: 'REMOVED', generation: argv[2] });
  else fail('SELF_HOSTED_STORAGE_COMMAND_INVALID');
  process.stdout.write(JSON.stringify(result) + '\n');
}

if (require.main === module) {
  try { main(); }
  catch (error) {
    process.stderr.write(String(error && error.code || error && error.message || 'SELF_HOSTED_STORAGE_LAYOUT_FAILED') + '\n');
    process.exitCode = 1;
  }
}

module.exports = {
  SCHEMA, JOURNAL_SCHEMA, rootPath, ensureLayout, assertReady, createStagingGeneration, syncDirectory,
  registerPreparedRestore, switchPreparedRestore, markRollbackRestore, rollbackRestore, finalizeRestore,
  removeUnjournaledGeneration, currentTarget, readJournal
};
