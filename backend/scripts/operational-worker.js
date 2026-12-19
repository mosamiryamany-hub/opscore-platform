#!/usr/bin/env node
'use strict';

const config = require('../src/config');
const { openDb } = require('../src/db');
const { openDatabase } = require('../src/db-open');
const { runWithRequest } = require('../src/pg-database-sync');
const { Store } = require('../src/store');
const { breaker } = require('../src/enterprise-value-additions');
const { purgeExpired } = require('../src/data-purger');
const { purgeExpiredRateBuckets } = require('../src/firewall');
const { WorkerResourceGuard } = require('../src/worker-guard');

const workerGuard = new WorkerResourceGuard();
const isPostgres = String(config.databaseEngine || 'sqlite').trim().toLowerCase() === 'postgres';
const args = process.argv.slice(2);
const orgArg = (args.find((arg) => arg.startsWith('--organization=')) || '').slice('--organization='.length).trim();
const once = String(process.env.OPSC_WORKER_ONCE || 'false').toLowerCase() === 'true' || args.includes('--once');
const interval = Math.max(250, Number(process.env.OPSC_WORKER_POLL_MS || 1000));
const queues = String(process.env.OPSC_WORKER_QUEUES || (isPostgres ? 'billing' : 'support,billing,incident,general'))
  .split(',').map((value) => value.trim()).filter((value, index, all) => value && all.indexOf(value) === index);

if (isPostgres && !orgArg) {
  process.stderr.write('OPSC_POSTGRES_WORKER_ORGANIZATION_REQUIRED\\n');
  process.exit(1);
}
if (isPostgres && queues.some((queue) => queue !== 'billing')) {
  process.stderr.write('OPSC_POSTGRES_WORKER_BILLING_QUEUE_ONLY\\n');
  process.exit(1);
}

const opened = isPostgres ? openDatabase(config) : { engine: 'sqlite', db: openDb(config.sqlitePath) };
const db = opened.db;
const store = new Store(db, config);

function withSystemTenant(organizationId, fn) {
  if (!isPostgres) return fn();
  const tenantId = String(organizationId || '').trim();
  if (!tenantId || tenantId !== orgArg) throw new Error('OPSC_POSTGRES_WORKER_TENANT_PIN_REQUIRED');
  return runWithRequest(() => {
    // Background billing work is a machine principal. The signed purpose is
    // tenant-pinned and never impersonates a human user or enumerates tenants.
    db.setSession({ tenantId, accessMode: 'system' });
    return fn();
  });
}

function parsePayload(value) {
  try {
    const parsed = JSON.parse(value || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    throw new Error('OPERATIONAL_JOB_PAYLOAD_INVALID');
  }
}

function claimPostgresBillingJob(organizationId) {
  return withSystemTenant(organizationId, () => {
    const now = new Date().toISOString();
    const leaseUntil = new Date(Date.now() + 60_000).toISOString();
    db.exec('BEGIN');
    try {
      const row = db.prepare(`
        SELECT id, organization_id, queue_name, job_type, entity_type, entity_id,
               payload_json, status, attempts, max_attempts, created_by
          FROM operational_jobs
         WHERE organization_id = ? AND queue_name = 'billing'
           AND job_type = 'invoice_reconciliation'
           AND status IN ('queued','processing')
           AND available_at <= ?
           AND (status = 'queued' OR lease_until IS NULL OR lease_until < ?)
           AND attempts < max_attempts
         ORDER BY available_at, created_at, id
         LIMIT 1
         FOR UPDATE SKIP LOCKED
      `).get(organizationId, now, now);
      if (!row) {
        db.exec('COMMIT');
        return null;
      }
      const claimed = db.prepare(`
        UPDATE operational_jobs
           SET status = 'processing', attempts = attempts + 1,
               lease_until = ?, updated_at = ?
         WHERE id = ? AND organization_id = ?
           AND status IN ('queued','processing') AND attempts < max_attempts
         RETURNING id, organization_id, queue_name, job_type, entity_type, entity_id,
                   payload_json, attempts, max_attempts, created_by, lease_until
      `).get(leaseUntil, now, row.id, organizationId);
      if (!claimed) throw new Error('OPERATIONAL_JOB_CLAIM_LOST');
      db.exec('COMMIT');
      return { ...claimed, payload: parsePayload(claimed.payload_json) };
    } catch (error) {
      try { db.exec('ROLLBACK'); } catch (_) { /* preserve the claim failure */ }
      throw error;
    }
  });
}

async function handlePostgresBillingJob(job) {
  const provider = String(job.payload?.provider || 'local').trim().toLowerCase();
  if (!['stripe', 'local'].includes(provider)) throw new Error('BILLING_RECONCILIATION_PROVIDER_UNSUPPORTED');
  if (provider === 'local' && !job.created_by) throw new Error('BILLING_RECONCILIATION_CREATOR_REQUIRED');
  const context = {
    organizationId: job.organization_id,
    // Stripe reconciliation is a provider/system action; local reconciliation
    // retains the actual creator and never fabricates a user identity.
    userId: provider === 'stripe' ? null : job.created_by,
    role: 'admin',
    apiKeyId: null,
    scopes: ['*'],
    worker: true,
    source: 'operational_worker'
  };
  return breaker.execute(`billing:${provider}`, () => provider === 'stripe'
    ? store.reconcileCommercialStripe(context, {})
    : store.reconcileCommercial(context, { provider }), job.organization_id);
}

function completePostgresJob(job, result) {
  return withSystemTenant(job.organization_id, () => {
    const now = new Date().toISOString();
    const row = db.prepare(`
      UPDATE operational_jobs
         SET status = 'completed', result_json = ?, lease_until = NULL,
             updated_at = ?, completed_at = ?, last_error = NULL
       WHERE id = ? AND organization_id = ? AND status = 'processing' AND lease_until = ?
       RETURNING id
    `).get(JSON.stringify(result ?? {}), now, now, job.id, job.organization_id, job.lease_until);
    if (!row) throw new Error('OPERATIONAL_JOB_LEASE_LOST');
    return row;
  });
}

function failPostgresJob(job, error) {
  return withSystemTenant(job.organization_id, () => {
    const nowMs = Date.now();
    const dead = Number(job.attempts) >= Number(job.max_attempts);
    const status = dead ? 'dead_letter' : 'failed';
    const backoffSeconds = Math.min(3600, 2 ** Math.max(0, Number(job.attempts) - 1) * 15);
    const availableAt = new Date(nowMs + backoffSeconds * 1000).toISOString();
    const code = String(error?.code || error?.message || 'OPERATIONAL_JOB_FAILED').slice(0, 500);
    const row = db.prepare(`
      UPDATE operational_jobs
         SET status = ?, last_error = ?, available_at = ?, lease_until = NULL, updated_at = ?
       WHERE id = ? AND organization_id = ? AND status = 'processing' AND lease_until = ?
       RETURNING id, status, attempts
    `).get(status, code, availableAt, new Date(nowMs).toISOString(), job.id, job.organization_id, job.lease_until);
    if (!row) throw new Error('OPERATIONAL_JOB_LEASE_LOST');
    return row;
  });
}

async function tickPostgres() {
  const job = claimPostgresBillingJob(orgArg);
  if (!job) return false;
  try {
    const result = await withSystemTenant(job.organization_id, () => handlePostgresBillingJob(job));
    completePostgresJob(job, result);
    process.stdout.write(JSON.stringify({ status: 'completed', engine: 'postgres', queue: 'billing', jobId: job.id, organizationId: job.organization_id }) + '\\n');
  } catch (error) {
    try {
      const outcome = failPostgresJob(job, error);
      process.stderr.write(JSON.stringify({ status: outcome.status, engine: 'postgres', queue: 'billing', jobId: job.id, organizationId: job.organization_id, error: String(error?.code || error?.message || error) }) + '\\n');
    } catch (leaseError) {
      process.stderr.write(JSON.stringify({ status: 'lease_lost', engine: 'postgres', jobId: job.id, organizationId: job.organization_id, error: String(leaseError?.message || leaseError) }) + '\\n');
    }
  }
  return true;
}

// PostgreSQL mode intentionally supports only tenant-pinned billing
// reconciliation. Other operational queues remain fail-closed until they have
// their own PostgreSQL-native handlers and acceptance evidence.
if (isPostgres) {
  let busy = false;
  let stopped = false;
  const shutdown = () => {
    if (stopped) return;
    stopped = true;
    try { db.close(); } catch (error) {
      process.stderr.write('OPSC_POSTGRES_WORKER_CLOSE_FAILED ' + String(error?.message || error) + '\\n');
    }
  };
  const tick = async () => {
    if (busy || stopped) return;
    busy = true;
    try {
      const didWork = await tickPostgres();
      if (once && !didWork) shutdown();
    } catch (error) {
      process.stderr.write('OPSC_POSTGRES_WORKER_TICK_FAILED ' + String(error?.code || error?.message || error) + '\\n');
      if (once) shutdown();
    } finally {
      busy = false;
    }
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  if (once) {
    tick().finally(() => { if (!stopped) shutdown(); });
  } else {
    process.stdout.write(JSON.stringify({ event: 'OPSC_POSTGRES_BILLING_WORKER_STARTED', organizationId: orgArg, engine: 'postgres' }) + '\\n');
    const timer = setInterval(() => { void tick(); }, interval);
    const stop = () => { clearInterval(timer); shutdown(); };
    process.removeAllListeners('SIGINT');
    process.removeAllListeners('SIGTERM');
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
    void tick();
  }
} else {
  const workerGuard = new WorkerResourceGuard();
  function purgeForOrg(organizationId) {
    try {
      const result = purgeExpired(store.db, { repositoryPath: process.env.OPSC_REPOSITORY_PATH || './data/files' });
      store.db.prepare('INSERT INTO privacy_purge_runs(id,organization_id,summary_json,created_at) VALUES (?,?,?,?)')
        .run(`purge_${Date.now()}_${organizationId}`, organizationId, JSON.stringify({ ...result, organizationId }), new Date().toISOString());
      return { ...result, organizationId };
    } catch (error) { return { error: error.message, organizationId }; }
  }
  async function handle(job) {
    const system = { organizationId: job.organization_id, userId: job.created_by || 'system-worker', role: 'admin', apiKeyId: null, scopes: ['*'], worker: true };
    if (job.job_type === 'invoice_reconciliation') {
      const provider = job.payload?.provider || 'local';
      const reconciliationContext = provider === 'stripe'
        ? { ...system, userId: job.created_by || null, source: 'operational_worker' }
        : system;
      return breaker.execute(`billing:${provider}`, () => provider === 'stripe'
        ? store.reconcileCommercialStripe(reconciliationContext, {})
        : store.reconcileCommercial(reconciliationContext, { provider }));
    }
    if (job.job_type === 'closure_sheet_compile') return store.compileClosureSheet(system, { date: job.payload?.date, technicianId: job.payload?.technicianId || null });
    if (job.job_type === 'field_event_observation') {
      const payload = job.payload && typeof job.payload === 'object' ? job.payload : {};
      const eventKey = String(payload.eventKey || '');
      if (!eventKey) throw new Error('FIELD_EVENT_KEY_REQUIRED');
      store.db.prepare(`INSERT OR IGNORE INTO operational_event_receipts
        (id,organization_id,event_key,event_type,aggregate_type,aggregate_id,payload_json,event_sha256,observed_at)
        VALUES(?,?,?,?,?,?,?,?,?)`).run(
        `orec_${Date.now()}_${Math.random().toString(16).slice(2)}`, job.organization_id, eventKey, 'field.sync.applied', 'sync_event',
        String(payload.clientEventId || job.entity_id || ''), JSON.stringify(payload), String(payload.eventHash || ''), new Date().toISOString()
      );
      return { observed: true, eventKey };
    }
    if (job.job_type === 'notification_delivery') {
      const payload = job.payload && typeof job.payload === 'object' ? job.payload : {};
      if (!payload.notificationId || !payload.channel || !payload.to) throw new Error('NOTIFICATION_DELIVERY_INPUT_REQUIRED');
      return store.deliverNotificationExternal(system, payload.notificationId, { channel: payload.channel, to: payload.to });
    }
    if (job.job_type === 'outbox_housekeeping') {
      const r = store.db.prepare("UPDATE integration_outbox SET status='failed',last_error='WORKER_LEASE_EXPIRED',updated_at=? WHERE organization_id=? AND status='processing' AND updated_at<?")
        .run(new Date().toISOString(), job.organization_id, new Date(Date.now() - 15 * 60 * 1000).toISOString());
      return { requeuedExpiredOutbox: r.changes, organizationId: job.organization_id };
    }
    throw new Error('OPERATIONAL_JOB_TYPE_UNSUPPORTED');
  }
  let busy = false;
  let lastRateBucketPurge = 0;
  async function tick() {
    if (busy) return false;
    busy = true;
    let did = false;
    try {
      if (Date.now() - lastRateBucketPurge >= Math.max(60000, Number(process.env.OPSC_FIREWALL_RATE_PURGE_MS || 300000))) {
        try { purgeExpiredRateBuckets(store.db, Date.now(), Math.max(60000, Number(process.env.FIREWALL_RATE_WINDOW_MS || 60000))); }
        catch (error) { process.stderr.write(JSON.stringify({ status: 'rate_bucket_cleanup_failed', error: error.message }) + '\\n'); }
        lastRateBucketPurge = Date.now();
      }
      for (const queue of queues) {
        const decision = workerGuard.admit(store.db, queue, null);
        if (!decision.allow) continue;
        workerGuard.active++;
        try {
          const job = store.claimOperationalJob(queue, 60);
          if (!job) continue;
          did = true;
          try {
            const result = await handle(job);
            store.completeOperationalJob(job.id, result);
            process.stdout.write(JSON.stringify({ status: 'completed', jobId: job.id, queue }) + '\\n');
          } catch (error) {
            store.failOperationalJob(job.id, error.message);
            process.stderr.write(JSON.stringify({ status: 'failed', jobId: job.id, error: error.message, queue }) + '\\n');
          }
          break;
        } finally {
          workerGuard.active = Math.max(0, workerGuard.active - 1);
        }
      }
      return did;
    } finally { busy = false; }
  }
  function stop() { clearInterval(timer); db.close(); process.exit(0); }
  if (String(process.env.OPSC_WORKER_PURGE === 'true')) {
    try { purgeExpired(store.db, {}); } catch (_) { /* best effort local maintenance */ }
  }
  const timer = setInterval(() => {
    tick().then((didWork) => { if (!didWork && once) stop(); }).catch(() => { if (once) stop(); });
  }, interval);
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  tick().catch(() => {});
}
