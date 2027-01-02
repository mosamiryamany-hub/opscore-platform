#!/usr/bin/env node
'use strict';

// Proves that the provisioned Grafana dashboards actually render (Section 11 item 189).
//
// Structural JSON validation is not rendering: this script authenticates against a running
// Grafana, asks for each provisioned dashboard, renders it to PNG through the image renderer,
// and fails when a dashboard is missing, a datasource is unhealthy, or the image is empty.

const fs = require('node:fs');
const path = require('node:path');
const { assertAllPanels } = require('./panel-assertions');

const GRAFANA = String(process.env.OPSC_GRAFANA_URL || 'http://127.0.0.1:3000').replace(/\/$/, '');
const USER = String(process.env.OPSC_GRAFANA_USER || 'admin');
const PASSWORD = String(process.env.OPSC_GRAFANA_PASSWORD || '');
const OUT_DIR = path.resolve(process.env.OPSC_EVIDENCE_DIR || 'observability/evidence');
const REQUIRED_UIDS = (process.env.OPSC_REQUIRED_DASHBOARD_UIDS || 'opscore-ops-runtime,opscore-security-business').split(',');
const MIN_PNG_BYTES = Number(process.env.OPSC_MIN_RENDER_BYTES || 20000);
const REQUIRED_OUTBOX_STATUSES = ['queued', 'processing', 'delivered', 'failed'];

function authHeader() {
  return 'Basic ' + Buffer.from(USER + ':' + PASSWORD).toString('base64');
}

function log(message) {
  process.stdout.write('grafana-render: ' + message + '\n');
}

function assertCanonicalOutboxSchema() {
  const schemaPath = path.resolve(__dirname, '../../backend/db/postgresql_schema.sql');
  const source = fs.readFileSync(schemaPath, 'utf8');
  const match = source.match(/CREATE TABLE IF NOT EXISTS integration_outbox\s*\(([\s\S]*?)\);/i);
  if (!match) throw new Error('CANONICAL_INTEGRATION_OUTBOX_DDL_NOT_FOUND');

  const ddl = match[1];
  const requiredFields = [
    'id', 'organization_id', 'event_key', 'event_type', 'aggregate_type',
    'aggregate_id', 'actor_user_id', 'payload_json', 'status', 'attempts',
    'last_error', 'created_at', 'updated_at', 'delivered_at'
  ];
  const missingFields = requiredFields.filter(function (field) {
    return !new RegExp('\\b' + field + '\\b', 'i').test(ddl);
  });
  const statusConstraint = /CHECK\s*\(\s*status\s+IN\s*\(\s*'queued'\s*,\s*'processing'\s*,\s*'delivered'\s*,\s*'failed'\s*\)\s*\)/i.test(ddl);
  if (missingFields.length || !statusConstraint) {
    throw new Error('CANONICAL_INTEGRATION_OUTBOX_SCHEMA_CONTRACT_MISMATCH:' +
      JSON.stringify({ missingFields: missingFields, statusConstraint: statusConstraint }));
  }
  return { source: 'backend/db/postgresql_schema.sql', requiredFields: requiredFields, statuses: REQUIRED_OUTBOX_STATUSES };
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

  // Prometheus must accept queries before datasource health is judged.
  // Grafana reports HTTP_400 for opscore-prometheus when the backend is still
  // loading rules or has not finished the first scrape cycle.
  const prometheusBase = String(process.env.OPSC_PROMETHEUS_URL || 'http://127.0.0.1:9090').replace(/\/$/, '');
  let prometheusReady = false;
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      const ready = await fetch(prometheusBase + '/-/ready');
      const query = await fetch(prometheusBase + '/api/v1/query?query=' + encodeURIComponent('up'));
      if (ready.ok && query.ok) {
        const body = await query.json();
        if (body && body.status === 'success') {
          prometheusReady = true;
          break;
        }
      }
    } catch (error) {
      // still starting
    }
    await new Promise(function (resolve) { setTimeout(resolve, 3000); });
  }
  if (!prometheusReady) throw new Error('PROMETHEUS_NOT_READY');
  log('prometheus ready for queries');

  const postgresSchemaContract = assertCanonicalOutboxSchema();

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
          rawSql: 'SELECT status, count(*) AS deliveries, min(created_at) AS oldest FROM integration_outbox GROUP BY status ORDER BY deliveries DESC'
        }]
      })
    });
    if (queryResponse.ok) {
      const body = await queryResponse.json();
      const result = body.results && body.results.A || {};
      const frames = result.frames || [];
      const rows = frames.reduce(function (sum, frame) {
        const values = frame.data && frame.data.values;
        return sum + (Array.isArray(values) && Array.isArray(values[0]) ? values[0].length : 0);
      }, 0);
      const statusValues = frames.flatMap(function (frame) {
        const fields = frame.schema && frame.schema.fields || [];
        const statusIndex = fields.findIndex(function (field) { return field.name === 'status'; });
        const values = frame.data && frame.data.values;
        return statusIndex >= 0 && Array.isArray(values) && Array.isArray(values[statusIndex])
          ? values[statusIndex].map(String)
          : [];
      });
      const statuses = Array.from(new Set(statusValues)).sort();
      const missingStatuses = REQUIRED_OUTBOX_STATUSES.filter(function (status) { return statuses.indexOf(status) === -1; });
      const statusFieldPresent = frames.some(function (frame) {
        return (frame.schema && frame.schema.fields || []).some(function (field) { return field.name === 'status'; });
      });
      postgresQuery = {
        ok: rows >= REQUIRED_OUTBOX_STATUSES.length && statusFieldPresent && missingStatuses.length === 0 && !result.error,
        rows: rows,
        statuses: statuses,
        missingStatuses: missingStatuses,
        error: result.error || (!statusFieldPresent ? 'STATUS_FIELD_MISSING' : (missingStatuses.length ? 'MISSING_STATUS_CATEGORIES' : null))
      };
    } else {
      postgresQuery = { ok: false, rows: 0, statuses: [], missingStatuses: REQUIRED_OUTBOX_STATUSES, error: 'HTTP_' + queryResponse.status };
    }
  }

  const dashboardPayloads = [];
  for (const uid of REQUIRED_UIDS) {
    const response = await fetch(GRAFANA + '/api/dashboards/uid/' + uid.trim(), { headers: { Authorization: authHeader() } });
    if (!response.ok) throw new Error('DASHBOARD_FETCH_' + response.status + '_' + uid.trim());
    const payload = await response.json();
    if (!payload.dashboard) throw new Error('DASHBOARD_BODY_MISSING_' + uid.trim());
    dashboardPayloads.push(payload.dashboard);
  }
  const panelRange = { from: String(Date.now() - 6 * 3600000), to: String(Date.now()) };
  const panelAcceptance = await assertAllPanels(GRAFANA, authHeader(), dashboardPayloads, panelRange, datasources);
  const expectedPanelCount = Number(process.env.OPSC_REQUIRED_PANEL_COUNT || 14);
  fs.writeFileSync(path.join(OUT_DIR, 'panel-acceptance.json'), JSON.stringify(panelAcceptance, null, 2) + '\\n');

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
    loki_datasource_healthy: loki.length > 0 && loki.every(function (entry) { return entry.status === 'OK'; }),
    postgres_schema_contract: postgresSchemaContract,
    postgres_dashboard_query: postgresQuery,
    panel_acceptance: panelAcceptance,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'grafana-render-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');

  const missing = renders.filter(function (entry) { return !entry.provisioned; }).map(function (entry) { return entry.uid; });
  const blank = renders.filter(function (entry) { return entry.provisioned && !entry.rendered; }).map(function (entry) { return entry.uid + '(' + entry.http_status + ',' + entry.bytes + 'B)'; });
  log('dashboards=' + foundUids.length + ' rendered=' + renders.filter(function (entry) { return entry.rendered; }).length + '/' + renders.length);
  log('postgres-dashboard-query=' + (postgresQuery.ok ? 'PASS' : 'FAIL') + ' rows=' + postgresQuery.rows + ' statuses=' + (postgresQuery.statuses || []).join(','));
  log('per-panel acceptance=' + panelAcceptance.passed + '/' + panelAcceptance.total + ' expected=' + expectedPanelCount);
  if (panelAcceptance.empty.length) process.stderr.write('grafana-render: empty or failed panels: ' + panelAcceptance.empty.map(p => p.dashboardUid + '/' + p.id + '(' + p.error + ')').join(', ') + '\\n');
  if (missing.length) process.stderr.write('grafana-render: not provisioned: ' + missing.join(', ') + '\n');
  if (blank.length) process.stderr.write('grafana-render: did not render: ' + blank.join(', ') + '\n');
  const unhealthyDatasources = datasourceHealth.filter(function (entry) { return entry.status !== 'OK'; });
  if (unhealthyDatasources.length) process.stderr.write('grafana-render: unhealthy datasources: ' + unhealthyDatasources.map(function (entry) { return entry.uid + '=' + entry.status; }).join(', ') + '\n');
  if (!postgresQuery.ok) process.stderr.write('grafana-render: PostgreSQL dashboard query returned no rows: ' + String(postgresQuery.error) + '\n');
  if (missing.length || blank.length || unhealthyDatasources.length || !postgresQuery.ok || panelAcceptance.total !== expectedPanelCount || panelAcceptance.empty.length) process.exitCode = 1;
}

main().catch(function (error) {
  process.stderr.write('grafana-render: ' + String(error.message).slice(0, 300) + '\n');
  process.exitCode = 1;
});
