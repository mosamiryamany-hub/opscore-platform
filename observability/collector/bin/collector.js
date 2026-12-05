'use strict';

// Entry point for the OpsCore durable metrics collector.
// Configuration is read from named environment variables only.

const { Aggregator } = require('../src/aggregator');
const { StateStore } = require('../src/state-store');
const { createCollector } = require('../src/server');

const proc = require('node:process');

function env(name) {
  return String((proc.env[name] || '')).trim();
}

function number(name, fallback) {
  const value = Number(env(name));
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

const port = number('OPSC_COLLECTOR_PORT', 9464);
const stateDir = env('OPSC_COLLECTOR_STATE_DIR') || '/var/lib/opscore-collector';
const hmacKey = env('OPSC_COLLECTOR_HMAC_KEY');
const metricsToken = env('OPSC_COLLECTOR_METRICS_TOKEN');
const saveIntervalMs = number('OPSC_COLLECTOR_SAVE_INTERVAL_MS', 15000);

if (!hmacKey) {
  process.stderr.write('collector: OPSC_COLLECTOR_HMAC_KEY is required\n');
  process.exit(1);
}

const store = new StateStore({ dir: stateDir });
const aggregator = new Aggregator({
  staleAfterMs: number('OPSC_COLLECTOR_STALE_AFTER_MS', 90000),
  retentionMs: number('OPSC_COLLECTOR_RETENTION_MS', 7 * 24 * 3600 * 1000)
});
const restored = aggregator.restore(store.load());
const collector = createCollector({
  aggregator: aggregator,
  hmacKey: hmacKey,
  metricsToken: metricsToken
});

function persist() {
  try {
    store.save(aggregator.toJSON());
  } catch (error) {
    process.stderr.write('collector: state persist failed\n');
  }
}

const timer = setInterval(function () {
  aggregator.prune();
  persist();
}, saveIntervalMs);
timer.unref();

collector.server.listen(port, function () {
  process.stdout.write('collector: listening on ' + port + ' (restored instances: ' + restored + ')\n');
});

function shutdown() {
  persist();
  collector.server.close(function () { process.exit(0); });
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);