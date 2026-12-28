#!/usr/bin/env node
'use strict';

/**
 * Timed, evidence-producing recovery drill.
 *
 * The measured RPO is the age of the newest successfully stored backup at the
 * declared disaster time. The measured RTO is the full elapsed time from that
 * declaration through restore and content/RLS verification. The target is a
 * disposable PostgreSQL 18 instance; this script never certifies Production.
 */

const fs = require('node:fs');
const crypto = require('node:crypto');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const { decryptFile, readKey } = require('./backup-postgres-encrypted');

const DEFAULT_RPO_SECONDS = 24 * 60 * 60;
const DEFAULT_RTO_SECONDS = 8 * 60 * 60;
const PREFIX_FALLBACK = 'opscore/postgres/daily/';
const MIN_BACKUP_BYTES = 1024;
const AWS_BINARIES = Object.freeze(['/usr/local/bin/aws', '/usr/bin/aws']);

function resolveAwsCli() {
  for (const candidate of AWS_BINARIES) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      /* try the next pinned runner path */
    }
  }
  throw new Error('RECOVERY_DRILL_AWS_CLI_NOT_FOUND');
}

function awsEnvironment(source = process.env) {
  const env = {
    AWS_EC2_METADATA_DISABLED: 'true',
    AWS_CONFIG_FILE: '/dev/null',
    AWS_SHARED_CREDENTIALS_FILE: '/dev/null',
    PATH: '/usr/local/bin:/usr/bin:/bin',
    HOME: '/tmp'
  };
  for (const name of ['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN', 'AWS_DEFAULT_REGION']) {
    if (typeof source[name] === 'string' && source[name].length > 0) env[name] = source[name];
  }
  if (!env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY || !env.AWS_DEFAULT_REGION) {
    throw new Error('RECOVERY_DRILL_B2_CREDENTIALS_REQUIRED');
  }
  return env;
}

function restoreEnvironment(source = process.env) {
  const allowed = ['PATH', 'HOME', 'TMPDIR', 'RUNNER_TEMP', 'GITHUB_RUN_ID', 'DOCKER_HOST', 'DOCKER_CONTEXT', 'DOCKER_CONFIG'];
  const env = {};
  for (const name of allowed) {
    if (typeof source[name] === 'string' && source[name].length > 0) env[name] = source[name];
  }
  env.PATH = env.PATH || '/usr/local/bin:/usr/bin:/bin';
  env.HOME = env.HOME || '/tmp';
  return env;
}

function parseDeclarationTimestamp(value) {
  // Require an explicit UTC designator or numeric offset; timezone-less values
  // otherwise depend on the runner's local timezone.
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value)) {
    return NaN;
  }
  return Date.parse(value);
}

function selectNewestBackupObject(listing, prefix = PREFIX_FALLBACK) {
  const contents = Array.isArray(listing && listing.Contents) ? listing.Contents : [];
  const items = contents.map((item) => {
    const key = item && typeof item.Key === 'string' ? item.Key : '';
    const lastModifiedMs = parseDeclarationTimestamp(item && item.LastModified);
    const bytes = Number(item && item.Size);
    return { key, lastModifiedMs, lastModified: item && item.LastModified, bytes };
  }).filter((item) =>
    item.key.startsWith(prefix) &&
    item.key.endsWith('.aesgcm') &&
    Number.isSafeInteger(item.bytes) &&
    item.bytes >= MIN_BACKUP_BYTES &&
    Number.isFinite(item.lastModifiedMs)
  ).sort((a, b) => b.lastModifiedMs - a.lastModifiedMs);

  if (!items.length) throw new Error('RECOVERY_DRILL_NO_VALID_BACKUP_OBJECT');
  return {
    Key: items[0].key,
    LastModified: items[0].lastModified,
    Size: items[0].bytes
  };
}

function composeCertificate(input) {
  const declaredAtMs = Number(input.declaredAtMs);
  const startedAtMs = Number(input.startedAtMs);
  const finishedAtMs = Number(input.finishedAtMs);
  const rtoSeconds = Number(input.rtoSeconds) > 0 ? Number(input.rtoSeconds) : DEFAULT_RTO_SECONDS;
  const rpoSeconds = Number(input.rpoSeconds) > 0 ? Number(input.rpoSeconds) : DEFAULT_RPO_SECONDS;
  const restore = input.restore || {};
  const backupAtMs = parseDeclarationTimestamp(input.source && input.source.lastModified);
  const rpoEvidenceValid = Number.isFinite(backupAtMs) &&
    Number.isFinite(declaredAtMs) &&
    backupAtMs <= declaredAtMs;
  const measuredRpoSeconds = rpoEvidenceValid ? Math.ceil((declaredAtMs - backupAtMs) / 1000) : null;
  const withinRpo = rpoEvidenceValid && measuredRpoSeconds >= 0 && measuredRpoSeconds <= rpoSeconds;
  const rtoEvidenceValid = Number.isFinite(declaredAtMs) &&
    Number.isFinite(startedAtMs) &&
    Number.isFinite(finishedAtMs) &&
    startedAtMs >= declaredAtMs &&
    finishedAtMs >= startedAtMs;
  const measuredRtoSeconds = rtoEvidenceValid
    ? Math.ceil((finishedAtMs - declaredAtMs) / 1000)
    : null;
  const withinRto = measuredRtoSeconds !== null && measuredRtoSeconds >= 0 && measuredRtoSeconds <= rtoSeconds;
  const restoreAccepted = restore.status === 'PASS' &&
    restore.restoreDrill === 'PASS' &&
    Number.isSafeInteger(restore.tables) && restore.tables > 0 &&
    Number.isSafeInteger(restore.rows) && restore.rows > 0 &&
    Number.isSafeInteger(restore.migrationLedgerRows) && restore.migrationLedgerRows > 0 &&
    Number.isSafeInteger(restore.rlsEnabledTables) && restore.rlsEnabledTables > 0 &&
    Number.isSafeInteger(restore.rlsPolicies) && restore.rlsPolicies > 0;
  const failureCodes = [];
  if (!rpoEvidenceValid) failureCodes.push('RPO_EVIDENCE_INVALID');
  else if (!withinRpo) failureCodes.push('RPO_BREACH');
  if (!rtoEvidenceValid || measuredRtoSeconds === null) failureCodes.push('RTO_EVIDENCE_INVALID');
  else if (!withinRto) failureCodes.push('RTO_BREACH');
  if (!restoreAccepted) failureCodes.push('RESTORE_EVIDENCE_INVALID');

  return {
    schemaVersion: 'opscore.recovery-drill-certificate.v2',
    status: failureCodes.length === 0 ? 'PASS' : 'FAIL',
    failureCodes,
    restoreAccepted,
    declarationRef: input.declarationRef,
    declaredAt: Number.isFinite(declaredAtMs) ? new Date(declaredAtMs).toISOString() : null,
    drillStartedAt: Number.isFinite(startedAtMs) ? new Date(startedAtMs).toISOString() : null,
    restoredAt: Number.isFinite(finishedAtMs) ? new Date(finishedAtMs).toISOString() : null,
    measuredRpoSeconds,
    measuredRpoHours: measuredRpoSeconds === null ? null : Math.round((measuredRpoSeconds / 3600) * 100) / 100,
    rpoLimitSeconds: rpoSeconds,
    withinRpo,
    rpoBackupTimestamp: rpoEvidenceValid ? new Date(backupAtMs).toISOString() : null,
    elapsedSeconds: measuredRtoSeconds,
    rtoSeconds,
    withinRto,
    objectiveBasis: 'Owner-adopted RPO <= 24h and RTO <= 8h on 2026-12-28',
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
  ], {
    encoding: 'utf8',
    timeout: 120000,
    maxBuffer: 8 * 1024 * 1024,
    windowsHide: true,
    env: awsEnvironment()
  });
  let listing;
  try {
    listing = JSON.parse(raw);
  } catch {
    throw new Error('RECOVERY_DRILL_BACKUP_LISTING_INVALID');
  }
  return selectNewestBackupObject(listing, prefix);
}

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  return index > -1 ? process.argv[index + 1] : '';
}

function validateOutputPath(requested) {
  if (typeof requested !== 'string' || !requested.trim() || requested.includes('\0')) {
    throw new Error('RECOVERY_DRILL_OUTPUT_INVALID');
  }
  const output = path.resolve(requested);
  const allowedRoots = [process.env.RUNNER_TEMP, process.env.TMPDIR, os.tmpdir()].filter(Boolean);
  const realRoots = allowedRoots.map((root) => {
    try { return fs.realpathSync(root); } catch { return null; }
  }).filter(Boolean);
  let realParent;
  try {
    realParent = fs.realpathSync(path.dirname(output));
  } catch {
    throw new Error('RECOVERY_DRILL_OUTPUT_INVALID');
  }
  if (!output.endsWith('.json') ||
      !realRoots.some((root) => realParent === root || realParent.startsWith(root + path.sep))) {
    throw new Error('RECOVERY_DRILL_OUTPUT_INVALID');
  }
  const safeOutput = path.join(realParent, path.basename(output));
  try {
    const existing = fs.lstatSync(safeOutput);
    if (existing.isSymbolicLink() || !existing.isFile()) throw new Error('RECOVERY_DRILL_OUTPUT_INVALID');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return safeOutput;
}

function writeCertificateSafely(filePath, certificate) {
  const flags = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL |
    (fs.constants.O_NOFOLLOW || 0);
  const fd = fs.openSync(filePath, flags, 0o600);
  try {
    fs.writeFileSync(fd, JSON.stringify(certificate, null, 2) + '\n', 'utf8');
  } finally {
    fs.closeSync(fd);
  }
}

async function main() {
  const declarationRef = argumentValue('--declaration-ref');
  const declarationAt = argumentValue('--declared-at');
  const declaredAtMs = parseDeclarationTimestamp(declarationAt);
  const output = validateOutputPath(argumentValue('--output'));
  const bucket = process.env.OPSC_B2_BUCKET;
  const endpoint = process.env.OPSC_B2_ENDPOINT;
  const encryptionKey = process.env.OPSC_BACKUP_ENCRYPTION_KEY;

  if (!declarationRef || !declarationAt || !Number.isFinite(declaredAtMs) ||
      declaredAtMs > Date.now() || !bucket || !endpoint || !encryptionKey) {
    throw new Error('RECOVERY_DRILL_INPUT_REQUIRED');
  }

  const startedAtMs = Date.now();
  const prefix = process.env.OPSC_BACKUP_KEY_PREFIX || PREFIX_FALLBACK;
  const object = newestObject(bucket, endpoint, prefix);
  const tempRoot = process.env.RUNNER_TEMP || process.env.TMPDIR || os.tmpdir();
  const workDir = fs.mkdtempSync(path.join(tempRoot, 'opscore-recovery-drill-' + crypto.randomBytes(6).toString('hex') + '-'));
  fs.chmodSync(workDir, 0o700);

  try {
    const encrypted = path.join(workDir, 'object.aesgcm');
    const dump = path.join(workDir, 'restore.dump');
    execFileSync(resolveAwsCli(), [
      's3api', 'get-object',
      '--endpoint-url', endpoint,
      '--bucket', bucket,
      '--key', object.Key,
      encrypted
    ], {
      encoding: 'utf8',
      timeout: 300000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
      env: awsEnvironment()
    });

    await decryptFile(encrypted, dump, readKey(encryptionKey));
    const stdout = execFileSync(process.execPath, [
      path.join(__dirname, 'verify-encrypted-postgres-backup-restore.js'),
      dump
    ], {
      encoding: 'utf8',
      timeout: 40 * 60 * 1000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
      env: restoreEnvironment()
    });
    const restore = JSON.parse(stdout);
    const finishedAtMs = Date.now();
    const certificate = composeCertificate({
      declarationRef,
      declaredAtMs,
      startedAtMs,
      finishedAtMs,
      rtoSeconds: process.env.OPSC_RECOVERY_RTO_SECONDS,
      rpoSeconds: process.env.OPSC_RECOVERY_RPO_SECONDS,
      restore,
      source: {
        bucket,
        objectKey: object.Key,
        lastModified: object.LastModified,
        bytes: Number(object.Size) || null
      }
    });
    writeCertificateSafely(output, certificate);
    process.stdout.write(JSON.stringify(certificate, null, 2) + '\n');
    process.exitCode = certificate.status === 'PASS' ? 0 : 1;
  } finally {
    // A decrypted whole-database dump is sensitive tenant data; remove it on
    // success and on every error path before the runner continues.
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

if (require.main === module) {
  main().catch((error) => {
    const message = String((error && error.message) || 'RECOVERY_DRILL_FAILED');
    const safeCode = message.split(':')[0].match(/^[A-Z0-9_]{3,100}$/)
      ? message.split(':')[0]
      : 'RECOVERY_DRILL_FAILED';
    process.stderr.write(safeCode + '\n');
    process.exitCode = 1;
  });
}

module.exports = {
  composeCertificate,
  parseDeclarationTimestamp,
  selectNewestBackupObject,
  resolveAwsCli,
  awsEnvironment,
  restoreEnvironment,
  DEFAULT_RPO_SECONDS,
  DEFAULT_RTO_SECONDS
};
