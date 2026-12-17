#!/usr/bin/env node
'use strict';
// Operator entry point: drains integration_outbox events of type
// commerce.order.submitted.v1 through the idempotent inbox consumer.
//   node scripts/commerce-order-inbox-worker.js --once --organization=<id>
//
// Engines:
//   DATABASE_ENGINE=sqlite   → node:sqlite via openDb
//   DATABASE_ENGINE=postgres → pg-database-sync bridge via openDatabase
// Never claim PostgreSQL success from a SQLite run.
const path = require('node:path');
const config = require('../src/config');
const { openDatabase } = require('../src/db-open');
const { runWithRequest } = require('../src/pg-database-sync');
const { Store } = require('../src/store');
const { CommerceOrderInboxConsumer } = require('../src/commerce-order-inbox-consumer');

const args = process.argv.slice(2);
const once = args.includes('--once');
const orgArg = (args.find(a => a.startsWith('--organization=')) || '').split('=')[1] || '';
const limit = Number((args.find(a => a.startsWith('--limit=')) || '').split('=')[1] || 25);
const interval = Math.max(250, Number(process.env.OPSC_INBOX_POLL_MS || 2000));

const opened = openDatabase(config);
const db = opened.db;
const store = new Store(db, config);
store.databaseEngineResolved = opened.engine;
store.postgresRuntimeWired = opened.postgresRuntimeWired === true;
const consumer = new CommerceOrderInboxConsumer(store);
const isPostgres = opened.engine === 'postgres';

function systemContext(organizationId) {
  return {
    organizationId,
    userId: null,
    role: 'admin',
    sessionId: null,
    source: 'worker',
    scopes: ['*'],
    worker: true
  };
}

function withTenantScope(organizationId, fn) {
  if (!isPostgres) return fn();
  const tenantId = String(organizationId || '').trim();
  if (!tenantId) throw new Error('OPSC_INBOX_WORKER_ORGANIZATION_REQUIRED');
  return runWithRequest(() => {
    // A background worker is a machine principal, not a synthetic user session.
    // Use the transaction-bound signed system purpose while pinning every query
    // to one explicit organization; global Postgres enumeration is forbidden.
    db.setSession({ tenantId, accessMode: 'system' });
    return fn();
  });
}

function organizationsWithPendingEvents() {
  if (orgArg) return [orgArg];
  if (isPostgres) {
    // Worker enumeration uses a field session; prefer --organization when possible.
    return runWithRequest(() => {
      db.setSession({
        tenantId: '',
        userId: 'system-inbox-worker',
        sessionId: 'inbox-worker:enumerator',
        accessMode: 'field'
      });
      return db.prepare(
        "SELECT DISTINCT organization_id FROM integration_outbox WHERE event_type='commerce.order.submitted.v1' AND status IN ('queued','failed')"
      ).all().map(r => r.organization_id);
    });
  }
  return db.prepare(
    "SELECT DISTINCT organization_id FROM integration_outbox WHERE event_type='commerce.order.submitted.v1' AND status IN ('queued','failed')"
  ).all().map(r => r.organization_id);
}

function drain() {
  const organizations = organizationsWithPendingEvents();
  const report = [];
  for (const organizationId of organizations) {
    const outcomes = withTenantScope(organizationId, () => {
      const ctx = systemContext(organizationId);
      return consumer.consumeBatch(ctx, { limit });
    });
    report.push({ organizationId, outcomes, engine: opened.engine });
  }
  return report;
}

function shutdown() {
  try {
    if (db && typeof db.close === 'function') db.close();
  } catch (error) {
    process.stderr.write('OPSC_INBOX_WORKER_CLOSE_FAILED ' + String(error && error.message || error) + '\n');
  }
}

if (isPostgres && !orgArg) {
  process.stderr.write('OPSC_INBOX_WORKER_ORGANIZATION_REQUIRED\n');
  shutdown();
  process.exit(1);
}

if (once) {
  try {
    const report = drain();
    process.stdout.write(JSON.stringify({
      mode: 'once',
      engine: opened.engine,
      postgresRuntimeWired: opened.postgresRuntimeWired === true,
      report
    }, null, 2) + '\n');
    shutdown();
    process.exit(0);
  } catch (error) {
    process.stderr.write('OPSC_INBOX_WORKER_ONCE_FAILED ' + String(error && error.message || error) + '\n');
    shutdown();
    process.exit(1);
  }
}

function tick() {
  try { drain(); }
  catch (error) { process.stderr.write('OPSC_INBOX_WORKER_TICK_FAILED ' + String(error && error.message || error) + '\n'); }
  setTimeout(tick, interval);
}

process.on('SIGINT', () => { shutdown(); process.exit(0); });
process.on('SIGTERM', () => { shutdown(); process.exit(0); });
process.stdout.write(JSON.stringify({
  event: 'OPSC_INBOX_WORKER_STARTED',
  engine: opened.engine,
  postgresRuntimeWired: opened.postgresRuntimeWired === true
}) + '\n');
tick();
