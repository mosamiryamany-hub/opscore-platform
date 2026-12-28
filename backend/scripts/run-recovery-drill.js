#!/usr/bin/env node
'use strict';

/**
 * Timed production recovery drill.
 *
 * Downloads the newest encrypted daily object from Backblaze B2, decrypts it,
 * restores it into a disposable PostgreSQL 18 target and reports the measured
 * elapsed time against the owner-certified RTO for recording in a certificate.
 */

const fs = require('node:fs');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const fsSyncAccess = require('node:fs');

function resolveAwsCli() {
  for (const candidate of ['/usr/local/bin/aws', '/usr/bin/aws']) {
    try { fsSyncAccess.accessSync(candidate, fsSyncAccess.constants.X_OK); return candidate; } catch { /* next */ }
  }
  return 'aws';
}

const { decryptFile, readKey } = require('./backup-postgres-encrypted');

const DEFAULT_RTO_SECONDS = 8 * 60 * 60;
const PREFIX_FALLBACK = 'opscore/postgres/daily/';

function composeCertificate(input) {
  const declaredAtMs = input.declaredAtMs;
  const elapsedSeconds = Math.round((input.finishedAtMs - declaredAtMs) / 1000);
  const rtoSeconds = Number(input.rtoSeconds) > 0 ? Number(input.rtoSeconds) : DEFAULT_RTO_SECONDS;
  const restore = input.restore || {};
  return {
    schemaVersion: 'opscore.recovery-drill-certificate.v1',
    status: elapsedSeconds <= rtoSeconds ? 'PASS' : 'RTO_BREACH',
    declarationRef: input.declarationRef,
    declaredAt: new Date(declaredAtMs).toISOString(),
    drillStartedAt: new Date(input.startedAtMs).toISOString(),
    restoredAt: new Date(input.finishedAtMs).toISOString(),
    elapsedSeconds,
    rtoSeconds,
    withinRto: elapsedSeconds <= rtoSeconds,
    objectiveBasis: 'RPO <= 24h and RTO <= 8h certified by the owner on 2026-12-28',
    target: restore.target || null,
    archiveBytes: restore.archiveBytes || null,
    restoredTables: restore.tables || null,
    restoredRows: restore.rows || null,
    migrationLedgerRows: restore.migrationLedgerRows || null,
    rlsEnabledTables: restore.rlsEnabledTables === undefined ? null : restore.rlsEnabledTables,
    rlsPolicies: restore.rlsPolicies === undefined ? null : restore.rlsPolicies,
    restoreDrill: restore.restoreDrill || null,
    source: input.source || null,
    productionRpoRto: 'NOT_CERTIFIED'
  };
}

function newestObject(bucket, endpoint, prefix) {
  const raw = execFileSync(resolveAwsCli(), [
    's3api', 'list-objects-v2',
    '--endpoint-url', endpoint,
    '--bucket', bucket,
    '--prefix', prefix,
    '--page-size', '1000',
    '--output', 'json'
  ], { encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024, windowsHide: true });
  const listing = JSON.parse(raw);
  const items = (Array.isArray(listing.Contents) ? listing.Contents : [])
    .filter((item) => item.Key && item.Key.endsWith('.aesgcm'))
    .sort((a, b) => Date.parse(b.LastModified) - Date.parse(a.LastModified));
  if (!items.length) throw new Error('RECOVERY_DRILL_NO_BACKUP_OBJECT');
  return items[0];
}

function parseDeclarationTimestamp(value) {
  // Require an explicit UTC designator or numeric offset; Date.parse alone
  // accepts timezone-less values that depend on the runner's local timezone.
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    return Number.NaN;
  }
  return Date.parse(value);
}

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  return index > -1 ? process.argv[index + 1] : '';
}

function resolveSafeOutputPath(output, runnerTemp, fsImpl = fs) {
  if (!runnerTemp) throw new Error('RECOVERY_DRILL_RUNNER_TEMP_REQUIRED');
  if (typeof output !== 'string' || !output.trim()) {
    throw new Error('RECOVERY_DRILL_OUTPUT_INVALID');
  }
  const resolved = path.resolve(output);
  let realRoot;
  let realParent;
  try {
    realRoot = fsImpl.realpathSync(runnerTemp);
    realParent = fsImpl.realpathSync(path.dirname(resolved));
  } catch {
    throw new Error('RECOVERY_DRILL_OUTPUT_INVALID');
  }
  const relativeParent = path.relative(realRoot, realParent);
  const parentIsAllowed = relativeParent === '' ||
    (relativeParent !== '..' && !relativeParent.startsWith('..' + path.sep) && !path.isAbsolute(relativeParent));
  if (path.extname(resolved) !== '.json' || !parentIsAllowed) {
    throw new Error('RECOVERY_DRILL_OUTPUT_INVALID');
  }
  const safeOutput = path.join(realParent, path.basename(resolved));
  try {
    const existing = fsImpl.lstatSync(safeOutput);
    if (existing.isSymbolicLink() || !existing.isFile()) {
      throw new Error('RECOVERY_DRILL_OUTPUT_INVALID');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return safeOutput;
}

function createRecoveryWorkDir(tempRoot, fsImpl = fs, randomBytes = crypto.randomBytes) {
  if (!tempRoot) throw new Error('RECOVERY_DRILL_RUNNER_TEMP_REQUIRED');
  const workDir = fsImpl.mkdtempSync(
    path.join(tempRoot, 'opscore-recovery-drill-' + randomBytes(6).toString('hex') + '-')
  );
  fsImpl.chmodSync(workDir, 0o700);
  return workDir;
}

function main() {
  const declarationRef = argumentValue('--declaration-ref');
  const declarationAt = argumentValue('--declared-at');
  const declaredAtMs = parseDeclarationTimestamp(declarationAt);
  const output = argumentValue('--output');
  const bucket = process.env.OPSC_B2_BUCKET;
  const endpoint = process.env.OPSC_B2_ENDPOINT;
  const encryptionKey = process.env.OPSC_BACKUP_ENCRYPTION_KEY;
  if (!declarationRef || !declarationAt || Number.isNaN(declaredAtMs) || declaredAtMs > Date.now() || !bucket || !endpoint || !encryptionKey) {
    process.stderr.write('RECOVERY_DRILL_INPUT_REQUIRED\n');
    process.exit(2);
  }
  const startedAtMs = Date.now();
  const prefix = process.env.OPSC_BACKUP_KEY_PREFIX || PREFIX_FALLBACK;
  const object = newestObject(bucket, endpoint, prefix);
  let safeOutput;
  let workDir;
  try {
    safeOutput = resolveSafeOutputPath(output, process.env.RUNNER_TEMP);
    workDir = createRecoveryWorkDir(process.env.RUNNER_TEMP);
  } catch (error) {
    process.stderr.write(String(error.message || 'RECOVERY_DRILL_OUTPUT_INVALID') + '\\n');
    process.exit(2);
  }
  const encrypted = path.join(workDir, 'object.aesgcm');
  const dump = path.join(workDir, 'restore.dump');
  execFileSync(resolveAwsCli(), [
    's3api', 'get-object',
    '--endpoint-url', endpoint,
    '--bucket', bucket,
    '--key', object.Key,
    encrypted
  ], { encoding: 'utf8', timeout: 300000, windowsHide: true });
  decryptFile(encrypted, dump, readKey(encryptionKey))
    .then(() => {
      const stdout = execFileSync(process.execPath, [path.join(__dirname, 'verify-encrypted-postgres-backup-restore.js'), dump], {
        encoding: 'utf8',
        timeout: 40 * 60 * 1000,
        maxBuffer: 8 * 1024 * 1024,
        windowsHide: true
      });
      const restore = JSON.parse(stdout);
      const certificate = composeCertificate({
        declarationRef,
        declaredAtMs,
        startedAtMs,
        finishedAtMs: Date.now(),
        rtoSeconds: process.env.OPSC_RECOVERY_RTO_SECONDS,
        restore,
        source: { bucket, objectKey: object.Key, lastModified: object.LastModified, bytes: Number(object.Size) || null }
      });
      fs.writeFileSync(safeOutput, JSON.stringify(certificate, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
      process.stdout.write(JSON.stringify(certificate, null, 2) + '\n');
      fs.rmSync(workDir, { recursive: true, force: true });
      process.exitCode = certificate.status === 'PASS' ? 0 : 1;
    })
    .catch((error) => {
      process.stderr.write(String((error && error.message) || 'RECOVERY_DRILL_FAILED') + '\n');
      process.exitCode = 1;
    });
}

if (require.main === module) main();

module.exports = { composeCertificate, parseDeclarationTimestamp, resolveSafeOutputPath, createRecoveryWorkDir, DEFAULT_RTO_SECONDS };
