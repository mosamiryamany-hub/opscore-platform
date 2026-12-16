'use strict';

// Chaos scenarios for the OpsCore observability stack.
// Each scenario breaks one dependency, then asserts the expected alert fires and clears
// through the Prometheus and Alertmanager HTTP APIs. Nothing is simulated: the script
// drives real containers and reads the real alert state.

const { execFileSync } = require('node:child_process');
const proc = require('node:process');
const fs = require('node:fs');
const path = require('node:path');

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

function composePs() {
  try {
    return compose(['ps', '--format', 'json', 'collector']).replace(/\s+/g, ' ').trim().slice(0, 400);
  } catch (error) { return 'PS_FAILED:' + String(error.message).slice(0, 120); }
}

function collectorLogs() {
  try {
    return compose(['logs', '--tail', '40', 'collector']).replace(/\s+/g, ' ').trim().slice(-900);
  } catch (error) { return 'LOGS_FAILED:' + String(error.message).slice(0, 120); }
}

async function collectorTarget() {
  try {
    const response = await fetch(PROM + '/api/v1/targets?state=any');
    if (!response.ok) return null;
    const body = await response.json();
    const active = (body.data && body.data.activeTargets) || [];
    const match = active.find(function (t) { return t.labels && t.labels.job === 'opscore-collector'; });
    if (!match) return null;
    return { health: match.health, lastScrapeMs: Date.parse(match.lastScrape || '') || 0, lastError: String(match.lastError || '').slice(0, 200) };
  } catch (error) { return null; }
}

async function collectorOutage() {
  // A ready HTTP API does not imply the collector has ever been scraped.
  // Establish the actual time-series baseline before injecting the outage.
  await waitFor(async function () {
    const target = await collectorTarget();
    return Boolean(target && target.health === 'up' && target.lastScrapeMs > 0);
  }, 180 * 1000, 'COLLECTOR_INITIAL_SCRAPE');
  const stoppedAt = Date.now();
  compose(['stop', 'collector']);
  await waitFor(async function () {
    const target = await collectorTarget();
    return Boolean(target && target.health === 'down' && target.lastScrapeMs >= stoppedAt);
  }, 120 * 1000, 'COLLECTOR_DOWN_SCRAPE');
  await waitFor(async function () {
    const alerts = await promAlerts();
    return alerts.some(function (alert) { return alert.labels.alertname === 'OpscoreCollectorDown' && alert.state === 'firing'; });
  }, 8 * 60 * 1000, 'COLLECTOR_DOWN_ALERT');
  // The production rule still requires five minutes. Allow scrape/evaluation
  // alignment, then require actual Alertmanager delivery rather than recording
  // routed=false inside a supposedly successful report.
  await waitFor(async function () {
    const delivered = await amAlerts();
    return delivered.some(function (alert) { return alert.labels.alertname === 'OpscoreCollectorDown'; });
  }, 120 * 1000, 'COLLECTOR_ALERTMANAGER_DELIVERY');
  const routed = true;
  compose(['start', 'collector']);
  // A health value recorded before the outage is not proof of recovery: the target must have been
  // scraped successfully *after* the restart instant. Waiting only on the alert hid whether the
  // container failed to start or Prometheus simply could not scrape it.
  const restartedAt = Date.now();
  try {
    await waitFor(async function () {
      const target = await collectorTarget();
      return Boolean(target && target.health === 'up' && target.lastScrapeMs >= restartedAt);
    }, 180 * 1000, 'COLLECTOR_SCRAPE_AFTER_RESTART');
  } catch (error) {
    const target = await collectorTarget();
    throw new Error(error.message + ' target=' + JSON.stringify(target) + ' ps=' + composePs() + ' logs=' + collectorLogs());
  }
  const recoveryStartedAt = Date.now();
  try {
    await waitFor(async function () {
      const alerts = await promAlerts();
      return !alerts.some(function (alert) { return alert.labels.alertname === 'OpscoreCollectorDown' && alert.state === 'firing'; });
    }, 6 * 60 * 1000, 'COLLECTOR_RECOVERY');
  } catch (error) {
    const target = await collectorTarget();
    throw new Error(error.message + ' target=' + JSON.stringify(target) + ' ps=' + composePs() + ' logs=' + collectorLogs());
  }
  return { alertFired: true, routedToAlertmanager: routed, recovered: true, recoverySeconds: Math.round((Date.now() - recoveryStartedAt) / 1000) };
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
  const evidenceFile = path.resolve(process.env.OPSC_EVIDENCE_DIR || 'observability/evidence', 'chaos-' + name + '.json');
  const base = { scenario: name, commit: String(process.env.GITHUB_SHA || '').trim() || null, generatedAt: new Date().toISOString() };
  try {
    const result = await SCENARIOS[name]();
    const payload = Object.assign({}, base, { status: 'PASS', result: result });
    fs.mkdirSync(path.dirname(evidenceFile), { recursive: true });
    fs.writeFileSync(evidenceFile, JSON.stringify(payload, null, 2) + '\n');
    process.stdout.write(JSON.stringify(payload, null, 2) + '\n');
  } catch (error) {
    const payload = Object.assign({}, base, { status: 'FAIL', error: String(error.message).slice(0, 2000) });
    fs.mkdirSync(path.dirname(evidenceFile), { recursive: true });
    fs.writeFileSync(evidenceFile, JSON.stringify(payload, null, 2) + '\n');
    throw error;
  }
}

main().catch(function (error) {
  process.stderr.write('chaos: ' + error.message + '\n');
  process.exit(1);
});