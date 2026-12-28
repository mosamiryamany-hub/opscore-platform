#!/usr/bin/env node
'use strict';

/**
 * Backup freshness gate.
 * Evaluates B2 daily-backup listing against the certified RPO window.
 * Output path is taken only from OPSC_FRESHNESS_OUTPUT or a fixed name under RUNNER_TEMP.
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

function resolveOutputPath() {
  // Never accept free-form CLI paths (Sonar S8707). Only env or fixed basename under RUNNER_TEMP.
  const fromEnv = process.env.OPSC_FRESHNESS_OUTPUT;
  if (fromEnv) {
    const base = path.basename(fromEnv);
    if (!/^[A-Za-z0-9._-]+\.json$/.test(base)) {
      throw new Error('OUTPUT_PATH_NOT_ALLOWED');
    }
    const root = process.env.RUNNER_TEMP || process.env.TMPDIR;
    if (!root) throw new Error('OUTPUT_PATH_NOT_ALLOWED');
    return path.join(root, base);
  }
  const root = process.env.RUNNER_TEMP || process.env.TMPDIR;
  if (!root) return null;
  return path.join(root, 'backup-freshness.json');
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
  return Object.assign(base, {
    status: code === 'BACKUP_WITHIN_RPO' ? 'PASS' : 'BREACH',
    code,
    ageHours,
    newestBackupAt: newest.lastModified,
    newestBackupKey: newest.key,
    newestBackupBytes: newest.bytes
  });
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
    env: { AWS_ACCESS_KEY_ID: process.env.AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY: process.env.AWS_SECRET_ACCESS_KEY, AWS_DEFAULT_REGION: process.env.AWS_DEFAULT_REGION, AWS_EC2_METADATA_DISABLED: 'true', PATH: '/usr/local/bin:/usr/bin:/bin', HOME: process.env.HOME || '/tmp' }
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
  try {
    const outPath = resolveOutputPath();
    if (outPath) fs.writeFileSync(outPath, payload, { mode: 0o600 });
  } catch {
    /* still print payload */
  }
  process.stdout.write(payload);
  process.exitCode = verdict.status === 'PASS' ? 0 : 1;
}

if (require.main === module) main();

module.exports = { parseListing, evaluateFreshness, resolveOutputPath, MIN_OBJECT_BYTES, DEFAULT_RPO_HOURS };
