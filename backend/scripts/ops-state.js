#!/usr/bin/env node
'use strict';

// Operator state files consumed by backend/scripts/observability-textfile-exporter.js.
//
// Every writer merges into the existing document, so the backup job, the worker and the
// credential inventory never erase one another's facts. Writes are atomic (temp + rename,
// mode 0600) and never fabricate a value the caller did not observe.

const fs = require('node:fs');
const path = require('node:path');

function nowSeconds() {
  return Math.floor(Date.now() / 1000);
}

function readState(file) {
  if (!file) return {};
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    return {};
  }
}

function mergeState(previous, patch, at) {
  const next = Object.assign({}, previous);
  for (const key of Object.keys(patch || {})) {
    if (patch[key] === undefined || patch[key] === null) continue;
    next[key] = patch[key];
  }
  next.updatedAt = at;
  return next;
}

function writeState(file, patch, at) {
  if (!file) return null;
  const instant = Number.isFinite(at) ? at : nowSeconds();
  const next = mergeState(readState(file), patch, instant);
  const target = path.resolve(file);
  const dir = path.dirname(target);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const temp = path.join(dir, '.' + path.basename(target) + '.' + process.pid + '.tmp');
  fs.writeFileSync(temp, JSON.stringify(next, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(temp, target);
  return next;
}

function recordBackupSuccess(file, details, at) {
  const instant = Number.isFinite(at) ? at : nowSeconds();
  const observed = details || {};
  return writeState(file, {
    lastSuccessAt: instant,
    lastAttemptAt: instant,
    lastStatus: 'success',
    lastDurationMs: Number(observed.durationMs) || undefined,
    lastBytes: Number(observed.bytes) || undefined,
    lastArtifact: observed.artifact,
  }, instant);
}

function recordBackupFailure(file, details, at) {
  const instant = Number.isFinite(at) ? at : nowSeconds();
  const previous = readState(file);
  return writeState(file, {
    lastAttemptAt: instant,
    lastFailureAt: instant,
    lastStatus: 'failed',
    lastFailureCode: String((details || {}).code || 'UNKNOWN').slice(0, 200),
    failuresTotal: Number(previous.failuresTotal || 0) + 1,
  }, instant);
}

function recordBackupVerification(file, details, at) {
  const instant = Number.isFinite(at) ? at : nowSeconds();
  return writeState(file, {
    lastVerificationSuccess: (details || {}).ok === true,
    lastVerificationAt: instant,
  }, instant);
}

function recordHeartbeat(file, details, at) {
  const instant = Number.isFinite(at) ? at : nowSeconds();
  const previous = readState(file);
  const observed = details || {};
  return writeState(file, {
    lastHeartbeatAt: instant,
    worker: observed.worker || 'unknown',
    pid: process.pid,
    heartbeatsTotal: Number(previous.heartbeatsTotal || 0) + 1,
    lastTickDelivered: observed.delivered,
  }, instant);
}

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token.slice(0, 2) !== '--') continue;
    const key = token.slice(2);
    const value = argv[index + 1];
    if (value === undefined || value.slice(0, 2) === '--') { args[key] = 'true'; continue; }
    args[key] = value;
    index += 1;
  }
  return args;
}

const COMMANDS = {
  'backup-success': function (file, args) {
    return recordBackupSuccess(file, {
      durationMs: Number(args['duration-ms']) || undefined,
      bytes: Number(args.bytes) || undefined,
      artifact: args.artifact,
    });
  },
  'backup-failure': function (file, args) { return recordBackupFailure(file, { code: args.code }); },
  'backup-verification': function (file, args) { return recordBackupVerification(file, { ok: args.result === 'success' }); },
  heartbeat: function (file, args) { return recordHeartbeat(file, { worker: args.worker, delivered: args.delivered === 'true' }); },
};

function main() {
  const command = process.argv[2];
  const args = parseArgs(process.argv.slice(3));
  const handler = COMMANDS[command];
  if (!handler) {
    process.stderr.write('usage: node ops-state.js <' + Object.keys(COMMANDS).join('|') + '> --file <path>\n');
    process.exitCode = 2;
    return;
  }
  const file = args.file || (command === 'heartbeat' ? process.env.OPSC_WORKER_HEARTBEAT_FILE : process.env.OPSC_BACKUP_STATE_FILE);
  if (!file) {
    process.stderr.write('ops-state: no state file (pass --file or set the matching OPSC_*_FILE variable)\n');
    process.exitCode = 2;
    return;
  }
  const state = handler(file, args);
  process.stdout.write('ops-state: wrote ' + file + ' command=' + command + ' updatedAt=' + state.updatedAt + '\n');
}

if (require.main === module) main();

module.exports = {
  nowSeconds, readState, mergeState, writeState, recordBackupSuccess,
  recordBackupFailure, recordBackupVerification, recordHeartbeat, parseArgs,
};
