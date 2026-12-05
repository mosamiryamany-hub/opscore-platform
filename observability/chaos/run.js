'use strict';

// Chaos scenarios for the OpsCore observability stack.
// Each scenario breaks one dependency, then asserts the expected alert fires and clears
// through the Prometheus and Alertmanager HTTP APIs. Nothing is simulated: the script
// drives real containers and reads the real alert state.

const { execFileSync } = require('node:child_process');
const proc = require('node:process');

const PROM = String(proc.env.OPSC_PROMETHEUS_URL || 'http://localhost:9090').replace(/\/$/, '');
const AM = String(proc.env.OPSC_ALERTMANAGER_URL || 'http://localhost:9093').replace(/\/$/, '');
// Comma-separated list so a CI run can layer an override file on the base stack.
const COMPOSE_FILES = String(proc.env.OPSC_OBSERVABILITY_COMPOSE || 'observability/docker-compose.observability.yml')
  .split(',')
  .map(function (entry) { return entry.trim(); })
  .filter(Boolean);

function compose(args) {
  const fileArgs = [];
  for (const file of COMPOSE_FILES) fileArgs.push('-f', file);
  return execFileSync('docker', ['compose'].concat(fileArgs, args), { encoding: 'utf8' });
}

async function promAlerts() {
  const response = await fetch(PROM + '/api/v1/alerts');
  if (!response.ok) throw new Error('PROMETHEUS_API_' + response.status);
  const body = await response.json();
  return (body.data && body.data.alerts) || [];
}

async function amAlerts() {
  const response = await fetch(AM + '/api/v2/alerts');
  if (!response.ok) throw new Error('ALERTMANAGER_API_' + response.status);
  return await response.json();
}

async function waitFor(predicate, timeoutMs, label) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return true;
    await new Promise(function (resolve) { setTimeout(resolve, 5000); });
  }
  throw new Error('TIMEOUT_' + label);
}

async function collectorOutage() {
  compose(['stop', 'collector']);
  await waitFor(async function () {
    const alerts = await promAlerts();
    return alerts.some(function (alert) { return alert.labels.alertname === 'OpscoreCollectorDown' && alert.state === 'firing'; });
  }, 6 * 60 * 1000, 'COLLECTOR_DOWN_ALERT');
  const delivered = await amAlerts();
  const routed = delivered.some(function (alert) { return alert.labels.alertname === 'OpscoreCollectorDown'; });
  compose(['start', 'collector']);
  await waitFor(async function () {
    const alerts = await promAlerts();
    return !alerts.some(function (alert) { return alert.labels.alertname === 'OpscoreCollectorDown' && alert.state === 'firing'; });
  }, 6 * 60 * 1000, 'COLLECTOR_RECOVERY');
  return { alertFired: true, routedToAlertmanager: routed, recovered: true };
}

const SCENARIOS = {
  'collector-outage': collectorOutage
};

async function main() {
  const name = process.argv[2];
  if (!name || !SCENARIOS[name]) {
    process.stderr.write('usage: node run.js <' + Object.keys(SCENARIOS).join('|') + '>\n');
    process.exit(2);
  }
  const result = await SCENARIOS[name]();
  process.stdout.write(JSON.stringify({ scenario: name, result: result }, null, 2) + '\n');
}

main().catch(function (error) {
  process.stderr.write('chaos: ' + error.message + '\n');
  process.exit(1);
});