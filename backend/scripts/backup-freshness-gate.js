#!/usr/bin/env node
'use strict';

/**
 * Backup freshness gate.
 *
 * Evaluates a Backblaze B2 daily-backup listing and fails closed when the newest
 * encrypted object is older than the certified RPO window, or when a scheduled
 * run is still waiting for a human approval to enter the protected environment.
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const DEFAULT_RPO_HOURS = 24;
const MIN_OBJECT_BYTES = 1024;

function resolveAwsCli() {
  const candidates = ['/usr/local/bin/aws', '/usr/bin/aws'];
  for (const candidate of candidates) {
    try {
      fs.accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      /* try next */
    }
  }
  // Fall back only to basename when absolute paths are absent (local dev).
  return 'aws';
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

function parseListing(raw) {
  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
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
  const objects = Array.isArray(options.objects) ? options.objects : [];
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
  const ageHours = Math.round(((nowMs - Date.parse(newest.lastModified)) / 3600000) * 100) / 100;
  let code = 'BACKUP_WITHIN_RPO';
  if (pending > 0) code = 'BACKUP_APPROVAL_PENDING';
  else if (newest.bytes < MIN_OBJECT_BYTES) code = 'BACKUP_OBJECT_TOO_SMALL';
  else if (ageHours > rpoHours) code = 'BACKUP_AGE_EXCEEDS_RPO';
  const healthy = code === 'BACKUP_WITHIN_RPO';
  return Object.assign(base, {
    status: healthy ? 'PASS' : 'BREACH',
    code,
    ageHours,
    newestBackupAt: newest.lastModified,
    newestBackupKey: newest.key,
    newestBackupBytes: newest.bytes
  });
}

function listDailyBackups(bucket, endpoint, prefix) {
  const awsBin = resolveAwsCli();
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
    env: Object.assign({}, process.env, { PATH: '/usr/local/bin:/usr/bin:/bin' })
  });
  return parseListing(raw);
}

function main() {
  const bucket = process.env.OPSC_B2_BUCKET;
  const endpoint = process.env.OPSC_B2_ENDPOINT;
  const outArg = process.argv[2];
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
  if (outArg) {
    const safeOut = assertSafeOutputPath(outArg);
    fs.writeFileSync(safeOut, payload, { flag: 'wx', mode: 0o600 });
  }
  process.stdout.write(payload);
  process.exitCode = verdict.status === 'PASS' ? 0 : 1;
}

if (require.main === module) main();

module.exports = { parseListing, evaluateFreshness, assertSafeOutputPath, MIN_OBJECT_BYTES, DEFAULT_RPO_HOURS };
