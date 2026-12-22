'use strict';
/**
 * Process cluster entry for long-running Node hosts.
 *
 * Why: backend/src/pg-database-sync.js bridges PostgreSQL through a synchronous
 * IPC worker (Atomics.wait / readSync). While a query is in flight the event
 * loop of that process cannot serve other HTTP requests. Multiple OS processes
 * restore concurrency without rewriting the synchronous store surface.
 *
 * Vercel serverless must stay single-process (one request per isolate).
 * Opt out: OPSC_DISABLE_CLUSTER=true or OPSC_WEB_WORKERS=1.
 * Opt in / size: OPSC_WEB_WORKERS=<n> (1..32). Production default: min(4, CPUs).
 */
const cluster = require('node:cluster');
const os = require('node:os');

function resolveWorkerCount(env = process.env) {
  if (String(env.VERCEL || '') === '1' || String(env.OPSC_DISABLE_CLUSTER || '').toLowerCase() === 'true') {
    return 1;
  }
  const raw = env.OPSC_WEB_WORKERS;
  if (raw !== undefined && String(raw).trim() !== '') {
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(32, Math.floor(n));
  }
  if (String(env.NODE_ENV || '').toLowerCase() === 'production') {
    const cpus = typeof os.availableParallelism === 'function'
      ? os.availableParallelism()
      : (os.cpus() || []).length || 1;
    return Math.min(4, Math.max(1, cpus));
  }
  return 1;
}

function boot(env = process.env) {
  const workers = resolveWorkerCount(env);
  if (workers > 1 && cluster.isPrimary) {
    for (let i = 0; i < workers; i += 1) cluster.fork();
    cluster.on('exit', (worker, code) => {
      if (code !== 0 && worker && worker.exitedAfterDisconnect !== true) {
        cluster.fork();
      }
    });
    return { mode: 'primary', workers };
  }
  require('./server.js');
  return { mode: 'worker', workers: 1 };
}

if (require.main === module) {
  boot();
}

module.exports = { resolveWorkerCount, boot };
