'use strict';

// Structural validation of the log pipeline and the host exposure boundary.
// Redaction and loopback-only published ports are fail-closed release contracts.

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const LOKI = path.join(ROOT, 'loki', 'loki-config.yml');
const PROMTAIL = path.join(ROOT, 'promtail', 'promtail-config.yml');
const DATASOURCES = path.join(ROOT, 'grafana', 'provisioning', 'datasources', 'datasources.yml');
const COMPOSE = path.join(ROOT, 'docker-compose.observability.yml');

const REDACTIONS = [
  { label: 'bearer token', marker: 'REDACTED_BEARER' },
  { label: 'jwt', marker: 'REDACTED_JWT' },
  { label: 'email address', marker: 'REDACTED_EMAIL' },
  { label: 'phone number', marker: 'REDACTED_PHONE' },
];

function fail(message) {
  process.stderr.write('log pipeline validation: ' + message + '\n');
  process.exitCode = 1;
}

function main() {
  for (const file of [LOKI, PROMTAIL, DATASOURCES, COMPOSE]) {
    if (!fs.existsSync(file)) {
      fail('missing ' + path.relative(ROOT, file));
      return;
    }
  }
  const loki = fs.readFileSync(LOKI, 'utf8');
  if (!/retention_period:\s*720h/.test(loki)) fail('loki retention is not the 30-day SLO window');
  if (!/filesystem:/.test(loki)) fail('loki has no filesystem object store');
  if (!/retention_enabled:\s*true/.test(loki)) fail('loki compactor retention is not enabled');

  const promtail = fs.readFileSync(PROMTAIL, 'utf8');
  if (!/loki\/api\/v1\/push/.test(promtail)) fail('promtail has no Loki push client');
  for (const redaction of REDACTIONS) {
    if (promtail.indexOf(redaction.marker) === -1) fail('promtail is missing the ' + redaction.label + ' redaction stage');
  }
  const replaceStages = (promtail.match(/^\s*- replace:/gm) || []).length;
  if (replaceStages < REDACTIONS.length) fail('promtail has ' + replaceStages + ' replace stage(s) for ' + REDACTIONS.length + ' required redactions');

  const datasources = fs.readFileSync(DATASOURCES, 'utf8');
  if (datasources.indexOf('uid: opscore-loki') === -1) fail('grafana has no opscore-loki datasource');
  if (!/type:\s*loki/.test(datasources)) fail('the opscore-loki datasource is not of type loki');

  const compose = fs.readFileSync(COMPOSE, 'utf8');
  if (!compose.includes('--config.expand-env')) fail('Prometheus must expand environment-backed targets and labels');
  const prometheus = fs.readFileSync(path.join(ROOT, 'prometheus', 'prometheus.yml'), 'utf8');
  if (!/OPSC_RUNTIME_METRICS_TARGET/.test(compose) || !/\$\{OPSC_RUNTIME_METRICS_TARGET:-backend:8080\}/.test(prometheus)) {
    fail('direct runtime scrape target must be explicitly configurable');
  }
  const publishedPorts = compose.split(/\r?\n/).filter(line => /^\s*-\s*"/.test(line) && /:\d+:\d+"\s*$/.test(line));
  if (publishedPorts.length < 8) fail('expected all eight observability host ports to be published explicitly');
  for (const line of publishedPorts) {
    if (!line.includes('${OPSC_OBSERVABILITY_BIND_ADDRESS:-127.0.0.1}:')) {
      fail('observability host port is not loopback-bound by default: ' + line.trim());
    }
  }

  if (!process.exitCode) process.stdout.write('log pipeline validation: loki + promtail + datasource valid (' + REDACTIONS.length + ' redactions); ' + publishedPorts.length + ' host ports loopback-bound by default\n');
}

if (require.main === module) main();

module.exports = { main };
