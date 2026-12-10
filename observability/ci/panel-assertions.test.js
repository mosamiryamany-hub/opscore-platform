'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { flattenPanels, countNonEmptyDataPoints, queryPanel, assertAllPanels } = require('./panel-assertions');

test('item189: dashboard JSON contains exactly fourteen query-backed panels', () => {
  const root = path.resolve(__dirname, '..', 'grafana', 'dashboards');
  const dashboards = ['ops-runtime.json', 'security-business.json'].map(name =>
    JSON.parse(fs.readFileSync(path.join(root, name), 'utf8'))
  );
  const panels = dashboards.flatMap(dashboard => flattenPanels(dashboard.panels));
  assert.equal(panels.length, 14);
  assert.ok(panels.every(panel => Array.isArray(panel.targets) && panel.targets.length > 0),
    'every required dashboard panel must define at least one query target');
});

test('item189: null-only frames do not count as populated data', () => {
  assert.equal(countNonEmptyDataPoints({
    schema: { fields: [{ name: 'Time', type: 'time' }, { name: 'Value', type: 'number' }] },
    data: { values: [[1, 2], [null, null]] }
  }), 0);
  assert.equal(countNonEmptyDataPoints({
    schema: { fields: [{ name: 'Time', type: 'time' }, { name: 'Value', type: 'number' }] },
    data: { values: [[1], [0]] }
  }), 1);
});

test('item189: a panel passes only when Grafana returns non-empty data', async () => {
  const panel = { id: 1, title: 'sample', type: 'timeseries', datasource: { type: 'prometheus', uid: 'prom' }, targets: [{ refId: 'A', expr: 'up' }] };
  const goodFetch = async (_url, options) => {
    const request = JSON.parse(options.body);
    assert.equal(request.queries[0].datasource.uid, 'prom');
    return {
      ok: true,
      json: async () => ({
        results: {
          A: {
            frames: [{
              schema: { fields: [{ name: 'Time', type: 'time' }, { name: 'Value', type: 'number' }] },
              data: { values: [[1], [1]] }
            }]
          }
        }
      })
    };
  };
  const emptyFetch = async () => ({
    ok: true,
    json: async () => ({
      results: {
        A: {
          frames: [{
            schema: { fields: [{ name: 'Time', type: 'time' }, { name: 'Value', type: 'number' }] },
            data: { values: [[1], [null]] }
          }]
        }
      }
    })
  });
  const good = await queryPanel('http://grafana', 'Basic test', panel, { from: '1', to: '2' }, [], goodFetch);
  const empty = await queryPanel('http://grafana', 'Basic test', panel, { from: '1', to: '2' }, [], emptyFetch);
  assert.equal(good.ok, true);
  assert.equal(good.points, 1);
  assert.equal(empty.ok, false);
  assert.equal(empty.error, 'EMPTY_RESULT');
});

test('item189: missing query targets and query errors fail closed', async () => {
  const noTargets = await queryPanel('http://grafana', 'x', { id: 2, title: 'empty', targets: [] }, { from: '1', to: '2' }, []);
  assert.equal(noTargets.ok, false);
  assert.equal(noTargets.error, 'NO_QUERY_TARGETS');
  const panel = { id: 3, title: 'broken', targets: [{ refId: 'A', expr: 'up' }], datasource: { type: 'prometheus', uid: 'prom' } };
  const failed = await queryPanel('http://grafana', 'x', panel, { from: '1', to: '2' }, [], async () => ({ ok: false, status: 503 }));
  assert.equal(failed.ok, false);
  assert.equal(failed.error, 'HTTP_503');
});

test('item189: all panels are reported individually', async () => {
  const dashboards = [{
    uid: 'one', title: 'One',
    panels: [
      { id: 1, title: 'A', targets: [{ refId: 'A', expr: 'up' }], datasource: { type: 'prometheus', uid: 'prom' } },
      { id: 2, title: 'B', targets: [] }
    ]
  }];
  const result = await assertAllPanels('http://grafana', 'x', dashboards, { from: '1', to: '2' }, [], async () => ({
    ok: true,
    json: async () => ({ results: { A: { frames: [{ data: { values: [[1]] } }] } } })
  }));
  assert.equal(result.total, 2);
  assert.equal(result.passed, 1);
  assert.equal(result.empty.length, 1);
});
