#!/usr/bin/env node
'use strict';

// Proves that the provisioned Grafana dashboards actually render (Section 11 item 189).
//
// Structural JSON validation is not rendering: this script authenticates against a running
// Grafana, asks for each provisioned dashboard, renders it to PNG through the image renderer,
// and fails when a dashboard is missing, a datasource is unhealthy, or the image is empty.

const fs = require('node:fs');
const path = require('node:path');

const GRAFANA = String(process.env.OPSC_GRAFANA_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const USER = String(process.env.OPSC_GRAFANA_USER || 'admin');
const PASSWORD = String(process.env.OPSC_GRAFANA_PASSWORD || '');
const OUT_DIR = path.resolve(process.env.OPSC_EVIDENCE_DIR || 'observability/evidence');
const REQUIRED_UIDS = (process.env.OPSC_REQUIRED_DASHBOARD_UIDS || 'opscore-ops-runtime,opscore-security-business').split(',');
const MIN_PNG_BYTES = Number(process.env.OPSC_MIN_RENDER_BYTES || 20000);

function authHeader() {
  return 'Basic ' + Buffer.from(USER + ':' + PASSWORD).toString('base64');
}

function log(message) {
  process.stdout.write('grafana-render: ' + message + '\n');
}

async function waitForGrafana() {
  const deadline = Date.now() + 180000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(GRAFANA + '/api/health');
      if (response.ok) {
        const body = await response.json();
        if (String(body.database).toLowerCase() === 'ok') return body;
      }
    } catch (error) {
      // not up yet
    }
    await new Promise(function (resolve) { setTimeout(resolve, 3000); });
  }
  throw new Error('GRAFANA_NOT_READY');
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const health = await waitForGrafana();
  log('grafana healthy, version ' + health.version);

  const searchResponse = await fetch(GRAFANA + '/api/search?type=dash-db', { headers: { Authorization: authHeader() } });
  if (!searchResponse.ok) throw new Error('GRAFANA_SEARCH_' + searchResponse.status);
  const found = await searchResponse.json();
  const foundUids = found.map(function (entry) { return entry.uid; });

  const datasourcesResponse = await fetch(GRAFANA + '/api/datasources', { headers: { Authorization: authHeader() } });
  if (!datasourcesResponse.ok) throw new Error('GRAFANA_DATASOURCES_' + datasourcesResponse.status);
  const datasources = await datasourcesResponse.json();
  const datasourceHealth = [];
  for (const datasource of datasources) {
    const response = await fetch(GRAFANA + '/api/datasources/uid/' + datasource.uid + '/health', { headers: { Authorization: authHeader() } });
    const body = response.ok ? await response.json() : { status: 'HTTP_' + response.status };
    datasourceHealth.push({ uid: datasource.uid, type: datasource.type, status: body.status || 'UNKNOWN', message: body.message || null });
  }

  // Exercise the exact PostgreSQL datasource used by the Security & Business dashboard.
  // The CI database is initialized with deterministic outbox rows; a healthy TCP connection
  // alone is insufficient if the dashboard query cannot read its expected relation.
  const postgres = datasources.find(function (entry) { return entry.uid === 'opscore-postgres'; });
  let postgresQuery = { ok: false, rows: 0, error: 'DATASOURCE_NOT_FOUND' };
  if (postgres) {
    const queryResponse = await fetch(GRAFANA + '/api/ds/query', {
      method: 'POST',
      headers: { Authorization: authHeader(), 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: String(Date.now() - 3600000),
        to: String(Date.now()),
        queries: [{
          refId: 'A',
          datasource: { type: 'postgres', uid: 'opscore-postgres' },
          datasourceId: postgres.id,
          intervalMs: 1000,
          maxDataPoints: 100,
          format: 'table',
          rawQuery: true,
          rawSql: 'SELECT status, count(*) AS deliveries FROM integration_outbox GROUP BY status ORDER BY status'
        }]
      })
    });
    if (queryResponse.ok) {
      const body = await queryResponse.json();
      const frames = body.results && body.results.A && body.results.A.frames || [];
      postgresQuery = { ok: frames.length > 0 && frames.some(function (frame) { return Array.isArray(frame.data && frame.data.values) && frame.data.values.length > 0; }), rows: frames.reduce(function (sum, frame) { return sum + ((frame.data && frame.data.values && frame.data.values[0] && frame.data.values[0].length) || 0); }, 0), error: body.results && body.results.A && body.results.A.error || null };
    } else {
      postgresQuery = { ok: false, rows: 0, error: 'HTTP_' + queryResponse.status };
    }
  }

  const renders = [];
  for (const uid of REQUIRED_UIDS) {
    const trimmed = uid.trim();
    const present = foundUids.indexOf(trimmed) !== -1;
    let bytes = 0;
    let contentType = null;
    let httpStatus = null;
    if (present) {
      const response = await fetch(GRAFANA + '/render/d/' + trimmed + '?width=1400&height=900&kiosk', { headers: { Authorization: authHeader() } });
      httpStatus = response.status;
      contentType = response.headers.get('content-type');
      const buffer = Buffer.from(await response.arrayBuffer());
      bytes = buffer.length;
      if (response.ok && String(contentType).indexOf('image/png') !== -1) {
        fs.writeFileSync(path.join(OUT_DIR, trimmed + '.png'), buffer);
      }
    }
    renders.push({ uid: trimmed, provisioned: present, http_status: httpStatus, content_type: contentType, bytes: bytes, rendered: present && httpStatus === 200 && String(contentType).indexOf('image/png') !== -1 && bytes >= MIN_PNG_BYTES });
  }

  const loki = datasourceHealth.filter(function (entry) { return entry.type === 'loki'; });
  const evidence = {
    schemaVersion: 'opscore.grafana-render-evidence.v1',
    generatedAt: new Date().toISOString(),
    commit: String(process.env.GITHUB_SHA || '').trim() || null,
    grafana: { url: GRAFANA, version: health.version, database: health.database },
    dashboards_found: foundUids,
    datasource_health: datasourceHealth,
    renders: renders,
    loki_datasource_healthy: loki.length > 0 && loki.every(function (entry) { return entry.status === 'OK'; }),\n    postgres_dashboard_query: postgresQuery,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'grafana-render-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');

  const missing = renders.filter(function (entry) { return !entry.provisioned; }).map(function (entry) { return entry.uid; });
  const blank = renders.filter(function (entry) { return entry.provisioned && !entry.rendered; }).map(function (entry) { return entry.uid + '(' + entry.http_status + ',' + entry.bytes + 'B)'; });
  log('dashboards=' + foundUids.length + ' rendered=' + renders.filter(function (entry) { return entry.rendered; }).length + '/' + renders.length);
  if (missing.length) process.stderr.write('grafana-render: not provisioned: ' + missing.join(', ') + '\n');
  if (blank.length) process.stderr.write('grafana-render: did not render: ' + blank.join(', ') + '\n');
  const unhealthyDatasources = datasourceHealth.filter(function (entry) { return entry.status !== 'OK'; });\n  if (unhealthyDatasources.length) process.stderr.write('grafana-render: unhealthy datasources: ' + unhealthyDatasources.map(function (entry) { return entry.uid + '=' + entry.status; }).join(', ') + '\\n');\n  if (!postgresQuery.ok) process.stderr.write('grafana-render: PostgreSQL dashboard query returned no rows: ' + String(postgresQuery.error) + '\\n');\n  if (missing.length || blank.length || unhealthyDatasources.length || !postgresQuery.ok) process.exitCode = 1;
}

main().catch(function (error) {
  process.stderr.write('grafana-render: ' + String(error.message).slice(0, 300) + '\n');
  process.exitCode = 1;
});
