#!/usr/bin/env node
'use strict';

/**
 * Backup freshness gate.
 * Evaluates B2 daily-backup listing against the certified RPO window.
 * Output path is accepted only from OPSC_FRESHNESS_OUTPUT and is validated
 * against a trusted temporary root before an exclusive, no-follow create.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const DEFAULT_RPO_HOURS = 24;
const MIN_OBJECT_BYTES = 1024;
const AWS_BINARIES = Object.freeze(['/usr/local/bin/aws', '/usr/bin/aws']);

function resolveAwsCli() {
  for (const candidate of AWS_BINARIES) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      /* next */
    }
  }
  return null;
}

function assertSafeOutputPath(outPath) {
  if (typeof outPath !== 'string' || !outPath.trim() || outPath.includes('\0')) {
    throw new Error('OUTPUT_PATH_NOT_ALLOWED');
  }
  const resolved = path.resolve(outPath);
  if (!resolved.endsWith('.json')) throw new Error('OUTPUT_PATH_NOT_ALLOWED');

  const roots = [process.env.RUNNER_TEMP, process.env.TMPDIR, '/tmp'].filter(Boolean);
  const realRoots = roots.map((root) => {
    try { return fs.realpathSync(root); } catch { return null; }
  }).filter(Boolean);
  let realParent;
  try { realParent = fs.realpathSync(path.dirname(resolved)); } catch {
    throw new Error('OUTPUT_PATH_NOT_ALLOWED');
  }
  const allowed = realRoots.some(
    (root) => realParent === root || realParent.startsWith(root + path.sep)
  );
  if (!allowed) throw new Error('OUTPUT_PATH_NOT_ALLOWED');

  const safePath = path.join(realParent, path.basename(resolved));
  try {
    const existing = fs.lstatSync(safePath);
    if (existing.isSymbolicLink() || !existing.isFile()) {
      throw new Error('OUTPUT_PATH_NOT_ALLOWED');
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  return safePath;
}

function resolveOutputPath() {
  const requested = process.env.OPSC_FRESHNESS_OUTPUT;
  return requested ? assertSafeOutputPath(requested) : null;
}

function writeOutputSafely(outPath, payload) {
  const safePath = assertSafeOutputPath(outPath);
  const flags = fs.constants.O_WRONLY | fs.constants.O_CREAT | fs.constants.O_EXCL |
    (fs.constants.O_NOFOLLOW || 0);
  const fd = fs.openSync(safePath, flags, 0o600);
  try {
    fs.writeFileSync(fd, payload, 'utf8');
  } finally {
    fs.closeSync(fd);
  }
}

function parseListing(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('BACKUP_LISTING_NOT_JSON');
  }
  const contents = Array.isArray(parsed.Contents) ? parsed.Contents : [];
  return contents
    .filter((item) => item && typeof item.Key === 'string' && item.Key.endsWith('.aesgcm'))
    .map((item) => ({ key: item.Key, lastModified: item.LastModified, bytes: Number(item.Size) || 0 }))
    .filter((item) => item.lastModified && !Number.isNaN(Date.parse(item.lastModified)))
    .sort((a, b) => Date.parse(b.lastModified) - Date.parse(a.lastModified));
}

function evaluateFreshness(options) {
  const nowMs = Date.parse(options.nowIso);
  if (Number.isNaN(nowMs)) throw new Error('NOW_TIMESTAMP_INVALID');
  const rpoHours = Number(options.rpoHours) > 0 ? Number(options.rpoHours) : DEFAULT_RPO_HOURS;
  const pending = Number(options.pendingApprovals) > 0 ? Number(options.pendingApprovals) : 0;
  const objects = (Array.isArray(options.objects) ? options.objects : [])
    .filter((item) => item && Number.isFinite(Date.parse(item.lastModified)))
    .slice()
    .sort((a, b) => Date.parse(b.lastModified) - Date.parse(a.lastModified));
  const newest = objects.length ? objects[0] : null;
  const base = {
    schemaVersion: 'opscore.backup-freshness.v1',
    checkedAt: options.nowIso,
    rpoHours,
    pendingApprovals: pending,
    objectCount: objects.length
  };
  if (!newest) {
    return Object.assign(base, { status: 'BREACH', code: 'BACKUP_OBJECT_ABSENT', ageHours: null, newestBackupAt: null, newestBackupKey: null });
  }
  const rawAgeHours = (nowMs - Date.parse(newest.lastModified)) / 3600000;
  const ageHours = Math.round(rawAgeHours * 100) / 100;
  let code = 'BACKUP_WITHIN_RPO';
  if (pending > 0) code = 'BACKUP_APPROVAL_PENDING';
  else if (newest.bytes < MIN_OBJECT_BYTES) code = 'BACKUP_OBJECT_TOO_SMALL';
  else if (rawAgeHours < 0) code = 'BACKUP_TIMESTAMP_IN_FUTURE';
  else if (rawAgeHours > rpoHours) code = 'BACKUP_AGE_EXCEEDS_RPO';
  return Object.assign(base, {
    status: code === 'BACKUP_WITHIN_RPO' ? 'PASS' : 'BREACH',
    code,
    ageHours,
    newestBackupAt: newest.lastModified,
    newestBackupKey: newest.key,
    newestBackupBytes: newest.bytes
  });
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
    throw new Error('BACKUP_FRESHNESS_B2_CREDENTIALS_REQUIRED');
  }
  return env;
}

function listDailyBackups(bucket, endpoint, prefix) {
  const awsBin = resolveAwsCli();
  if (!awsBin) throw new Error('AWS_CLI_NOT_FOUND');
  const raw = execFileSync(awsBin, [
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
  return parseListing(raw);
}

function main() {
  const bucket = process.env.OPSC_B2_BUCKET;
  const endpoint = process.env.OPSC_B2_ENDPOINT;
  let verdict;
  try {
    if (!bucket || !endpoint) throw new Error('BACKUP_FRESHNESS_B2_TARGET_REQUIRED');
    const prefix = process.env.OPSC_BACKUP_KEY_PREFIX || 'opscore/postgres/daily/';
    const objects = listDailyBackups(bucket, endpoint, prefix);
    verdict = evaluateFreshness({
      objects,
      nowIso: new Date().toISOString(),
      rpoHours: process.env.OPSC_BACKUP_RPO_HOURS,
      pendingApprovals: process.env.OPSC_BACKUP_PENDING_APPROVALS
    });
  } catch (error) {
    const rawCode = String((error && error.message) || 'BACKUP_FRESHNESS_CHECK_FAILED').split(':')[0];
    const code = /^[A-Z0-9_]{3,80}$/.test(rawCode) ? rawCode : 'BACKUP_FRESHNESS_CHECK_FAILED';
    verdict = {
      schemaVersion: 'opscore.backup-freshness.v1',
      checkedAt: new Date().toISOString(),
      rpoHours: Number(process.env.OPSC_BACKUP_RPO_HOURS) > 0 ? Number(process.env.OPSC_BACKUP_RPO_HOURS) : DEFAULT_RPO_HOURS,
      pendingApprovals: Number(process.env.OPSC_BACKUP_PENDING_APPROVALS) > 0 ? Number(process.env.OPSC_BACKUP_PENDING_APPROVALS) : 0,
      objectCount: 0,
      status: 'BREACH',
      code,
      ageHours: null,
      newestBackupAt: null,
      newestBackupKey: null
    };
  }
  const payload = JSON.stringify(verdict, null, 2) + '\n';
  const outPath = resolveOutputPath();
  if (outPath) writeOutputSafely(outPath, payload);
  process.stdout.write(payload);
  process.exitCode = verdict.status === 'PASS' ? 0 : 1;
}

if (require.main === module) main();

module.exports = {
  parseListing,
  evaluateFreshness,
  assertSafeOutputPath,
  resolveOutputPath,
  writeOutputSafely,
  resolveAwsCli,
  awsEnvironment,
  MIN_OBJECT_BYTES,
  DEFAULT_RPO_HOURS
};
