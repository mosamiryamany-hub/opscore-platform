#!/usr/bin/env node
'use strict';

/**
 * Backup freshness gate.
 * Lists encrypted daily backups on B2 and evaluates age against the RPO window.
 * Emits JSON on stdout only — callers capture output; this process never writes files.
 */

const { execFileSync } = require('node:child_process');
const fs = require('node:fs');

const DEFAULT_RPO_HOURS = 24;
const MIN_OBJECT_BYTES = 1024;
const AWS_CANDIDATES = Object.freeze(['/usr/local/bin/aws', '/usr/bin/aws']);

function resolveAwsCli(accessSync = fs.accessSync, candidates = AWS_CANDIDATES) {
  for (const candidate of candidates) {
    try {
      accessSync(candidate, fs.constants.X_OK);
      return candidate;
    } catch {
      /* try next absolute path */
    }
  }
  return null;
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
    .map((item) => ({
      key: item.Key,
      lastModified: item.LastModified,
      bytes: Number(item.Size) || 0
    }))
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
    return Object.assign(base, {
      status: 'BREACH',
      code: 'BACKUP_OBJECT_ABSENT',
      ageHours: null,
      newestBackupAt: null,
      newestBackupKey: null
    });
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

function listDailyBackups(bucket, endpoint, prefix, dependencies = {}) {
  const accessSync = dependencies.accessSync || fs.accessSync;
  const execute = dependencies.execFileSync || execFileSync;
  const env = dependencies.env || process.env;
  const awsBin = resolveAwsCli(accessSync, dependencies.candidates || AWS_CANDIDATES);
  if (!awsBin) throw new Error('AWS_CLI_NOT_FOUND');
  const raw = execute(
    awsBin,
    [
      's3api',
      'list-objects-v2',
      '--endpoint-url',
      endpoint,
      '--bucket',
      bucket,
      '--prefix',
      prefix,
      '--page-size',
      '1000',
      '--output',
      'json'
    ],
    {
      encoding: 'utf8',
      timeout: 120000,
      maxBuffer: 8 * 1024 * 1024,
      windowsHide: true,
      env: {
        AWS_ACCESS_KEY_ID: env.AWS_ACCESS_KEY_ID,
        AWS_SECRET_ACCESS_KEY: env.AWS_SECRET_ACCESS_KEY,
        AWS_DEFAULT_REGION: env.AWS_DEFAULT_REGION || 'us-west-2',
        AWS_EC2_METADATA_DISABLED: 'true',
        PATH: '/usr/local/bin:/usr/bin:/bin',
        HOME: env.HOME || '/home/runner'
      }
    }
  );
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
      rpoHours:
        Number(process.env.OPSC_BACKUP_RPO_HOURS) > 0
          ? Number(process.env.OPSC_BACKUP_RPO_HOURS)
          : DEFAULT_RPO_HOURS,
      pendingApprovals:
        Number(process.env.OPSC_BACKUP_PENDING_APPROVALS) > 0
          ? Number(process.env.OPSC_BACKUP_PENDING_APPROVALS)
          : 0,
      objectCount: 0,
      status: 'BREACH',
      code,
      ageHours: null,
      newestBackupAt: null,
      newestBackupKey: null
    };
  }
  process.stdout.write(JSON.stringify(verdict, null, 2) + '\n');
  process.exitCode = verdict.status === 'PASS' ? 0 : 1;
}

if (require.main === module) main();

module.exports = {
  parseListing,
  evaluateFreshness,
  resolveAwsCli,
  listDailyBackups,
  MIN_OBJECT_BYTES,
  DEFAULT_RPO_HOURS
};
