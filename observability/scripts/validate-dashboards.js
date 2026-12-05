'use strict';

// Structural validation for the provisioned Grafana dashboards.
// Fails the gate when a dashboard references an unknown datasource, has no panels,
// or contains a query that cannot be executed by Grafana.

const fs = require('node:fs');
const path = require('node:path');

const DASHBOARD_DIR = path.join(__dirname, '..', 'grafana', 'dashboards');
const KNOWN_DATASOURCES = { 'opscore-prometheus': 'prometheus', 'opscore-postgres': 'postgres', 'opscore-loki': 'loki' };

function fail(message) {
  process.stderr.write('dashboard validation: ' + message + '\n');
  process.exitCode = 1;
}

function validateDashboard(file) {
  const raw = fs.readFileSync(file, 'utf8');
  let dashboard;
  try {
    dashboard = JSON.parse(raw);
  } catch (error) {
    fail(path.basename(file) + ' is not valid JSON: ' + error.message);
    return;
  }
  const name = path.basename(file);
  if (!dashboard.uid) fail(name + ' has no uid');
  if (!dashboard.title) fail(name + ' has no title');
  if (!Array.isArray(dashboard.panels) || dashboard.panels.length === 0) {
    fail(name + ' has no panels');
    return;
  }
  for (const panel of dashboard.panels) {
    if (!panel.type) fail(name + ' panel ' + panel.id + ' has no type');
    if (!Array.isArray(panel.targets) || panel.targets.length === 0) {
      fail(name + ' panel ' + panel.id + ' has no targets');
      continue;
    }
    const uid = panel.datasource && panel.datasource.uid;
    if (!uid || !KNOWN_DATASOURCES[uid]) {
      fail(name + ' panel ' + panel.id + ' references unknown datasource ' + String(uid));
      continue;
    }
    if (panel.datasource.type !== KNOWN_DATASOURCES[uid]) {
      fail(name + ' panel ' + panel.id + ' datasource type does not match uid ' + uid);
    }
    for (const target of panel.targets) {
      if (KNOWN_DATASOURCES[uid] === 'prometheus' && !target.expr) {
        fail(name + ' panel ' + panel.id + ' has a Prometheus target without expr');
      }
      if (KNOWN_DATASOURCES[uid] === 'postgres' && !target.rawSql) {
        fail(name + ' panel ' + panel.id + ' has a Postgres target without rawSql');
      }
      if (KNOWN_DATASOURCES[uid] === 'loki' && !target.expr) {
        fail(name + ' panel ' + panel.id + ' has a Loki target without expr');
      }
    }
  }
}

function main() {
  const files = fs.readdirSync(DASHBOARD_DIR).filter(function (entry) { return entry.endsWith('.json'); });
  if (!files.length) {
    fail('no dashboards found in ' + DASHBOARD_DIR);
    return;
  }
  for (const file of files) validateDashboard(path.join(DASHBOARD_DIR, file));
  if (!process.exitCode) process.stdout.write('dashboard validation: ' + files.length + ' dashboard(s) valid\n');
}

if (require.main === module) main();

module.exports = { validateDashboard: validateDashboard };
