'use strict';

function flattenPanels(panels, acc = []) {
  for (const panel of panels || []) {
    if (panel.type === 'row') flattenPanels(panel.panels, acc);
    else acc.push(panel);
  }
  return acc;
}

function panelIdentity(panel) {
  return String(panel.id ?? 'no-id') + ':' + String(panel.title || 'untitled');
}

function countNonEmptyDataPoints(frame) {
  const fields = frame && frame.schema && Array.isArray(frame.schema.fields) ? frame.schema.fields : [];
  const values = frame && frame.data && Array.isArray(frame.data.values) ? frame.data.values : [];
  let count = 0;
  for (let index = 0; index < values.length; index++) {
    const field = fields[index] || {};
    if (field.type === 'time' || /^(time|timestamp)$/i.test(String(field.name || ''))) continue;
    const series = values[index];
    if (!Array.isArray(series)) continue;
    count += series.filter(value => value !== null && value !== undefined && value !== '').length;
  }
  return count;
}

function datasourceFor(panel, target, datasources) {
  const configured = target.datasource || panel.datasource;
  if (configured && configured.uid) return configured;
  const type = target.rawSql || target.rawQuery ? 'postgres' : panel.type === 'logs' ? 'loki' : 'prometheus';
  const found = (datasources || []).find(item => item.type === type);
  return found ? { type: found.type, uid: found.uid } : null;
}

async function queryPanel(grafanaUrl, authorization, panel, range, datasources, fetchImpl = fetch) {
  const identity = panelIdentity(panel);
  const targets = (panel.targets || []).filter(target => target && (target.expr || target.rawSql || target.rawQuery));
  if (!targets.length) return { id: identity, title: panel.title || '', ok: false, points: 0, error: 'NO_QUERY_TARGETS' };

  const queries = [];
  for (let index = 0; index < targets.length; index++) {
    const target = targets[index];
    const datasource = datasourceFor(panel, target, datasources);
    if (!datasource) return { id: identity, title: panel.title || '', ok: false, points: 0, error: 'DATASOURCE_UNRESOLVED' };
    queries.push({
      ...target,
      refId: target.refId || String.fromCharCode(65 + index),
      datasource,
      intervalMs: 60000,
      maxDataPoints: 400
    });
  }

  const response = await fetchImpl(grafanaUrl.replace(/\/$/, '') + '/api/ds/query', {
    method: 'POST',
    headers: { Authorization: authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from: range.from, to: range.to, queries })
  });
  if (!response.ok) return { id: identity, title: panel.title || '', ok: false, points: 0, error: 'HTTP_' + response.status };
  const body = await response.json();
  const results = body.results || {};
  let points = 0;
  const errors = [];
  for (const query of queries) {
    const result = results[query.refId];
    if (!result) {
      errors.push(query.refId + ':MISSING_RESULT');
      continue;
    }
    if (result.error) {
      errors.push(query.refId + ':' + String(result.error));
      continue;
    }
    for (const frame of result.frames || []) points += countNonEmptyDataPoints(frame);
  }
  return {
    id: identity,
    title: panel.title || '',
    ok: points > 0 && errors.length === 0,
    points,
    error: errors.length ? errors.join(';') : (points ? null : 'EMPTY_RESULT')
  };
}

async function assertAllPanels(grafanaUrl, authorization, dashboards, range, datasources, fetchImpl = fetch) {
  const report = [];
  for (const dashboard of dashboards || []) {
    for (const panel of flattenPanels(dashboard.panels)) {
      report.push({
        dashboardUid: dashboard.uid || null,
        dashboardTitle: dashboard.title || null,
        ...(await queryPanel(grafanaUrl, authorization, panel, range, datasources, fetchImpl))
      });
    }
  }
  return {
    total: report.length,
    report,
    empty: report.filter(item => !item.ok),
    passed: report.filter(item => item.ok).length
  };
}

module.exports = { flattenPanels, panelIdentity, countNonEmptyDataPoints, queryPanel, assertAllPanels };
