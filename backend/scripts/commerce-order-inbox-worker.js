#!/usr/bin/env node
'use strict';
// Operator entry point: drains integration_outbox events of type
// commerce.order.submitted.v1 through the idempotent inbox consumer.
//   node scripts/commerce-order-inbox-worker.js --once --organization=<id>
const path = require('node:path');
const config = require('../src/config');
const { openDb } = require('../src/db');
const { Store } = require('../src/store');
const { CommerceOrderInboxConsumer } = require('../src/commerce-order-inbox-consumer');
const { EnterpriseSupplyChain } = require('../src/enterprise-supply-chain');

if (String(config.databaseEngine || 'sqlite').trim().toLowerCase() === 'postgres') {
  process.stderr.write('OPSC_POSTGRES_INBOX_WORKER_NOT_IMPLEMENTED\n');
  process.exit(1);
}

const args = process.argv.slice(2);
const once = args.includes('--once');
const orgArg = (args.find(a => a.startsWith('--organization=')) || '').split('=')[1] || '';
const limit = Number((args.find(a => a.startsWith('--limit=')) || '').split('=')[1] || 25);
const interval = Math.max(250, Number(process.env.OPSC_INBOX_POLL_MS || 2000));

const db = openDb();
const store = new Store(db, config);
const consumer = new CommerceOrderInboxConsumer(store);

function systemContext(organizationId) {
  return { organizationId, userId: null, role: 'admin', sessionId: 'inbox-worker', source: 'worker', scopes: ['*'], worker: true };
}

function organizationsWithPendingEvents() {
  return db.prepare("SELECT DISTINCT organization_id FROM integration_outbox WHERE event_type='commerce.order.submitted.v1' AND status IN ('queued','failed')").all().map(r => r.organization_id);
}

function drain() {
  const organizations = orgArg ? [orgArg] : organizationsWithPendingEvents();
  const report = [];
  for (const organizationId of organizations) {
    const ctx = systemContext(organizationId);
    const outcomes = consumer.consumeBatch(ctx, { limit });
    report.push({ organizationId, outcomes });
  }
  return report;
}

if (once) {
  const report = drain();
  process.stdout.write(JSON.stringify({ mode: 'once', report }, null, 2) + '\n');
  process.exit(0);
}

function tick() {
  try { drain(); } catch (error) { process.stderr.write('OPSC_INBOX_WORKER_TICK_FAILED ' + String(error && error.message || error) + '\n'); }
  setTimeout(tick, interval);
}
process.stdout.write('OPSC_INBOX_WORKER_STARTED\n');
tick();
