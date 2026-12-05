'use strict';

// Emits OpsCore operational metrics for node_exporter's textfile collector.
// Sources: the application PostgreSQL database (integration outbox) and two
// operator-maintained JSON state files. When a source is unavailable the metric is
// omitted rather than fabricated, so alert rules stay truthful.

const fs = require('node:fs');
const path = require('node:path');

const proc = require('node:process');

function env(name) {
  return String(proc.env[name] || '').trim();
}

const outputDir = env('OPSC_TEXTFILE_DIR') || '/var/lib/node-exporter/textfile';
const databaseUrl = env('OPSC_EXPORTER_DATABASE_URL');
const backupStateFile = env('OPSC_BACKUP_STATE_FILE');
const credentialInventoryFile = env('OPSC_CREDENTIAL_INVENTORY_FILE');
const heartbeatFile = env('OPSC_WORKER_HEARTBEAT_FILE');

const lines = [];

function metric(name, type, help, value, labels) {
  lines.push('# HELP ' + name + ' ' + help);
  lines.push('# TYPE ' + name + ' ' + type);
  const suffix = labels ? '{' + Object.keys(labels).map(function (key) {
    return key + '="' + String(labels[key]).replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
  }).join(',') + '}' : '';
  lines.push(name + suffix + ' ' + Number(value));
}

function readJson(file) {
  if (!file) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    return null;
  }
}

async function collectOutbox() {
  if (!databaseUrl) return;
  let pg;
  try {
    pg = require('pg');
  } catch (error) {
    return;
  }
  const client = new pg.Client({ connectionString: databaseUrl, ssl: { rejectUnauthorized: true } });
  try {
    await client.connect();
    const pending = await client.query(
      "SELECT count(*)::int AS pending, coalesce(extract(epoch from (now() - min(created_at))), 0)::float AS oldest FROM integration_outbox WHERE status IN ('queued','processing','failed')"
    );
    const counts = await client.query("SELECT status, count(*)::int AS total FROM integration_outbox GROUP BY status");
    metric('opscore_outbox_pending', 'gauge', 'Webhook outbox deliveries waiting to be sent.', pending.rows[0].pending);
    metric('opscore_outbox_oldest_pending_age_seconds', 'gauge', 'Age of the oldest pending webhook delivery.', Math.max(0, pending.rows[0].oldest));
    for (const row of counts.rows) {
      if (row.status === 'failed') metric('opscore_outbox_failed_total', 'counter', 'Webhook deliveries currently marked failed.', row.total);
      if (row.status === 'delivered') metric('opscore_outbox_delivered_total', 'counter', 'Webhook deliveries marked delivered.', row.total);
    }
  } catch (error) {
    process.stderr.write('observability-textfile: outbox collection skipped (' + (error.code || 'ERROR') + ')\n');
  } finally {
    await client.end().catch(function (error) { return error; });
  }
}

function collectBackup() {
  const state = readJson(backupStateFile);
  if (!state) return;
  if (Number.isFinite(Number(state.lastSuccessAt))) {
    metric('opscore_backup_last_success_timestamp_seconds', 'gauge', 'Unix time of the last successful backup.', Number(state.lastSuccessAt));
  }
  if (Number.isFinite(Number(state.failuresTotal))) {
    metric('opscore_backup_failures_total', 'counter', 'Backup runs that failed.', Number(state.failuresTotal));
  }
  if (state.lastVerificationSuccess !== undefined) {
    metric('opscore_backup_last_verification_success', 'gauge', 'Whether the last restore verification succeeded (1/0).', state.lastVerificationSuccess ? 1 : 0);
  }
}

function collectCredentials() {
  const inventory = readJson(credentialInventoryFile);
  if (!inventory || !Array.isArray(inventory.credentials)) return;
  for (const entry of inventory.credentials) {
    if (!entry || !entry.name || !Number.isFinite(Number(entry.expiresAt))) continue;
    metric('opscore_credential_expiry_timestamp_seconds', 'gauge', 'Unix time at which an operational credential expires.',
      Number(entry.expiresAt), { credential: entry.name, owner: entry.owner || 'unassigned' });
  }
}

function collectHeartbeat() {
  const heartbeat = readJson(heartbeatFile);
  if (!heartbeat || !Number.isFinite(Number(heartbeat.lastHeartbeatAt))) return;
  metric('opscore_worker_last_heartbeat_timestamp_seconds', 'gauge', 'Unix time of the last operational worker heartbeat.', Number(heartbeat.lastHeartbeatAt));
}

async function main() {
  await collectOutbox();
  collectBackup();
  collectCredentials();
  collectHeartbeat();
  if (!lines.length) {
    process.stdout.write('observability-textfile: no metric sources available\n');
    return;
  }
  fs.mkdirSync(outputDir, { recursive: true });
  const target = path.join(outputDir, 'opscore.prom');
  const temp = target + '.tmp';
  fs.writeFileSync(temp, lines.join('\n') + '\n', { mode: 0o644 });
  fs.renameSync(temp, target);
  process.stdout.write('observability-textfile: wrote ' + target + '\n');
}

main().catch(function (error) {
  process.stderr.write('observability-textfile: fatal ' + (error.code || error.message) + '\n');
  process.exit(1);
});