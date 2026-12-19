'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { openDb } = require('../src/db');
const { Store } = require('../src/store');
const config = require('../src/config');
const { hashPassword } = require('../src/security');
const { tmpDbPath, cleanup } = require('./helpers');
const {
  SCHEMA_VERSION,
  EVALUATION_SCHEMA_VERSION,
  SIMULATION_SCHEMA_VERSION,
  RECOMMENDATION_SCHEMA_VERSION,
  MODEL_VERSION,
  POLICY
} = require('../src/world-model-predictive-phase4');

const AS_OF = '2026-12-15T00:00:00.000Z';
const AS_OF_MS = Date.parse(AS_OF);
const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString();

function seedOrg(db, label, { orgId } = {}) {
  const stamp = new Date(Date.parse('2024-01-01T00:00:00.000Z')).toISOString();
  const id = orgId || `org_pred_${label}`;
  const userId = `usr_pred_${label}`;
  db.prepare('INSERT INTO organizations(id,name,created_at) VALUES(?,?,?)').run(id, `Pred ${label}`, stamp);
  db.prepare('INSERT INTO users(id,email,password_hash,status,created_at) VALUES(?,?,?,?,?)').run(
    userId,
    `pred-${label}@example.test`,
    hashPassword('another-long-secure-password'),
    'active',
    stamp
  );
  db.prepare('INSERT INTO memberships(user_id,organization_id,role,created_at) VALUES(?,?,?,?)').run(
    userId,
    id,
    'owner',
    stamp
  );
  db.prepare('INSERT INTO customers(id,organization_id,name,status,created_at,updated_at) VALUES(?,?,?,?,?,?)').run(
    `cust_${label}`,
    id,
    `Customer ${label}`,
    'active',
    stamp,
    stamp
  );
  db.prepare(
    'INSERT INTO sites(id,organization_id,customer_id,name,latitude,longitude,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)'
  ).run(`site_${label}`, id, `cust_${label}`, `Site ${label}`, 31.2, 30.0, stamp, stamp);
  return { orgId: id, userId, label, ctx: { organizationId: id, userId, role: 'owner' } };
}

function addAsset(db, org, label, { createdAtMs = AS_OF_MS - 400 * DAY, status = 'active' } = {}) {
  const assetId = `asset_${label}`;
  const created = iso(createdAtMs);
  db.prepare(
    'INSERT INTO assets(id,organization_id,name,asset_type,status,site_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)'
  ).run(assetId, org.orgId, `Pump ${label}`, 'pump', status, `site_${org.label}`, created, created);
  return assetId;
}

function addWorkOrder(db, org, label, { assetId, status = 'in_progress', createdAtMs, dueAtMs }) {
  const created = iso(createdAtMs);
  db.prepare(
    'INSERT INTO work_orders(id,organization_id,number,title,description,status,priority,customer_id,site_id,assigned_to,asset_id,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)'
  ).run(
    `wo_${label}`,
    org.orgId,
    `WO-${label}`,
    'Inspect pump',
    '',
    status,
    'high',
    `cust_${org.label}`,
    `site_${org.label}`,
    org.userId,
    assetId,
    org.userId,
    created,
    created
  );
  if (dueAtMs !== undefined) {
    db.prepare('UPDATE work_orders SET due_at=? WHERE id=?').run(iso(dueAtMs), `wo_${label}`);
  }
  return `wo_${label}`;
}

function addEvent(db, org, label, { assetId, eventType, atMs }) {
  db.prepare(
    'INSERT INTO asset_events(id,organization_id,asset_id,event_type,occurred_at,details_json,actor_user_id,created_at) VALUES(?,?,?,?,?,?,?,?)'
  ).run(`evt_${label}`, org.orgId, assetId, eventType, iso(atMs), '{}', org.userId, iso(atMs));
  return `evt_${label}`;
}

function withStore(name, fn) {
  const dbPath = tmpDbPath(`world-model-p4-${name}`);
  let db;
  try {
    db = openDb(dbPath);
    const store = new Store(db, { ...config, sqlitePath: dbPath });
    return fn(store, db);
  } finally {
    try {
      db?.close();
    } catch {
      /* closed */
    }
    cleanup(fs, dbPath);
  }
}

test('predictive policy is ADVISORY_ONLY with no execution surface', () => {
  withStore('policy', (store) => {
    const policy = store.worldModelPredictivePolicy();
    assert.equal(policy.schemaVersion, SCHEMA_VERSION);
    assert.equal(policy.modelVersion, MODEL_VERSION);
    assert.equal(policy.policy.mode, 'ADVISORY_ONLY');
    assert.equal(policy.policy.autoExecute, false);
    assert.equal(policy.policy.executesActions, false);
    assert.equal(policy.policy.writesToDatabase, false);
    assert.equal(policy.policy.requiresHumanApproval, true);
    assert.deepEqual(policy.policy.mutationEndpoints, []);
    assert.equal(POLICY.mode, 'ADVISORY_ONLY');
    const methods = Object.getOwnPropertyNames(Store.prototype).filter((m) => /Predictive/.test(m)).sort();
    assert.deepEqual(methods, [
      'worldModelPredictiveEvaluate',
      'worldModelPredictiveForecast',
      'worldModelPredictivePolicy',
      'worldModelPredictiveRecommendations',
      'worldModelPredictiveSimulate'
    ]);
  });
});

test('forecast is deterministic, bounded, traced and excludes events after asOf', () => {
  withStore('forecast', (store, db) => {
    const org = seedOrg(db, 'a');
    const assetId = addAsset(db, org, 'a');
    addEvent(db, org, 'a1', { assetId, eventType: 'failure', atMs: AS_OF_MS - 20 * DAY });
    addEvent(db, org, 'a2', { assetId, eventType: 'failure', atMs: AS_OF_MS - 40 * DAY });
    addEvent(db, org, 'a3', { assetId, eventType: 'service', atMs: AS_OF_MS - 10 * DAY });
    addWorkOrder(db, org, 'a1', { assetId, status: 'in_progress', createdAtMs: AS_OF_MS - 5 * DAY, dueAtMs: AS_OF_MS - DAY });
    // Future row relative to asOf: must never influence the forecast.
    addEvent(db, org, 'a_future', { assetId, eventType: 'failure', atMs: AS_OF_MS + 3 * DAY });

    const first = store.worldModelPredictiveForecast(org.ctx, { asOf: AS_OF, horizonDays: 30 });
    const second = store.worldModelPredictiveForecast(org.ctx, { asOf: AS_OF, horizonDays: 30 });

    assert.equal(first.schemaVersion, SCHEMA_VERSION);
    assert.equal(first.policy.mode, 'ADVISORY_ONLY');
    assert.equal(first.advisoryOnly, true);
    assert.equal(first.noFutureLeakage.cutoffApplied, true);
    assert.equal(first.noFutureLeakage.eventsAfterAsOfExcluded, 1);
    assert.equal(first.traceHash, second.traceHash);
    assert.match(first.traceHash, /^[a-f0-9]{64}$/);

    const f = first.forecasts.find((x) => x.assetId === assetId);
    assert.ok(f);
    assert.equal(f.features.failures90, 2);
    assert.equal(f.features.services90, 1);
    assert.equal(f.features.openWorkOrders, 1);
    assert.equal(f.features.overdueWorkOrders, 1);
    assert.ok(f.probability > 0 && f.probability < 1);
    assert.ok(['HIGH', 'ELEVATED', 'LOW'].includes(f.band));
    assert.equal(f.advisoryOnly, true);
    assert.equal(first.counts.assets, 1);
    assert.equal(first.counts.forecasted, 1);

    // Removing the future row changes nothing in the forecast trace.
    db.prepare('DELETE FROM asset_events WHERE id=?').run('evt_a_future');
    const third = store.worldModelPredictiveForecast(org.ctx, { asOf: AS_OF, horizonDays: 30 });
    assert.equal(third.traceHash, first.traceHash);
    assert.equal(third.noFutureLeakage.eventsAfterAsOfExcluded, 0);
  });
});

test('assets without usable evidence are reported as UNKNOWN/NOT_APPLICABLE and never score', () => {
  withStore('unknown', (store, db) => {
    const org = seedOrg(db, 'u');
    const noEvidence = addAsset(db, org, 'noev');
    const retired = addAsset(db, org, 'ret', { status: 'retired' });
    addEvent(db, org, 'ret1', { assetId: retired, eventType: 'failure', atMs: AS_OF_MS - 5 * DAY });

    const out = store.worldModelPredictiveForecast(org.ctx, { asOf: AS_OF });
    const a = out.forecasts.find((x) => x.assetId === noEvidence);
    const r = out.forecasts.find((x) => x.assetId === retired);
    assert.equal(a.band, 'UNKNOWN');
    assert.equal(a.evidenceStatus, 'NO_ASSET_EVIDENCE');
    assert.equal(a.probability, null);
    assert.equal(r.band, 'NOT_APPLICABLE');
    assert.equal(r.evidenceStatus, 'ASSET_RETIRED');
    assert.equal(r.probability, null);
    assert.equal(out.counts.unknown, 1);
    assert.equal(out.counts.notApplicable, 1);
    assert.equal(out.counts.forecasted, 0);
  });
});

test('tenant isolation: forecasts never include another organization and tenant context is required', () => {
  withStore('tenant', (store, db) => {
    const a = seedOrg(db, 'a');
    const b = seedOrg(db, 'b');
    const assetA = addAsset(db, a, 'a');
    addEvent(db, a, 'a1', { assetId: assetA, eventType: 'failure', atMs: AS_OF_MS - 5 * DAY });
    const assetB = addAsset(db, b, 'b');
    addEvent(db, b, 'b1', { assetId: assetB, eventType: 'failure', atMs: AS_OF_MS - 5 * DAY });

    const outA = store.worldModelPredictiveForecast(a.ctx, { asOf: AS_OF });
    const outB = store.worldModelPredictiveForecast(b.ctx, { asOf: AS_OF });
    assert.deepEqual(outA.forecasts.map((f) => f.assetId), [assetA]);
    assert.deepEqual(outB.forecasts.map((f) => f.assetId), [assetB]);
    assert.equal(outA.sourceRowsLoaded.events, 1);
    assert.equal(outB.sourceRowsLoaded.events, 1);

    const recA = store.worldModelPredictiveRecommendations(a.ctx, { asOf: AS_OF });
    assert.equal(recA.recommendations.every((r) => r.assetId !== assetB), true);

    assert.throws(() => store.worldModelPredictiveForecast({ role: 'owner' }, { asOf: AS_OF }), /TENANT_CONTEXT_REQUIRED/);
  });
});

test('recommendations and simulation are advisory-only and write nothing to the database', () => {
  withStore('advisory', (store, db) => {
    const org = seedOrg(db, 'adv');
    const assetId = addAsset(db, org, 'adv');
    for (let i = 0; i < 4; i += 1) {
      addEvent(db, org, `adv_f${i}`, { assetId, eventType: 'failure', atMs: AS_OF_MS - (10 + i) * DAY });
    }
    addWorkOrder(db, org, 'adv', {
      assetId,
      status: 'in_progress',
      createdAtMs: AS_OF_MS - 3 * DAY,
      dueAtMs: AS_OF_MS - 2 * DAY
    });

    const count = (table) => db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n;
    const before = {
      assets: count('assets'),
      asset_events: count('asset_events'),
      work_orders: count('work_orders'),
      activity_log: count('activity_log')
    };

    const rec = store.worldModelPredictiveRecommendations(org.ctx, { asOf: AS_OF, horizonDays: 30 });
    assert.equal(rec.schemaVersion, RECOMMENDATION_SCHEMA_VERSION);
    assert.equal(rec.policy.mode, 'ADVISORY_ONLY');
    assert.ok(rec.recommendations.length >= 1, 'seeded high-risk asset must yield a recommendation');
    for (const item of rec.recommendations) {
      assert.equal(item.policy, 'ADVISORY_ONLY');
      assert.equal(item.autoExecute, false);
      assert.equal(item.executed, false);
      assert.equal(item.requiresHumanApproval, true);
      assert.equal(item.forecastTraceHash, rec.forecastTraceHash);
    }
    assert.equal(rec.recommendations[0].assetId, assetId);
    assert.equal(rec.recommendations[0].priority, 'P1');

    const sim = store.worldModelPredictiveSimulate(org.ctx, { asOf: AS_OF, horizonDays: 30, complianceRate: 1 });
    assert.equal(sim.schemaVersion, SIMULATION_SCHEMA_VERSION);
    assert.ok(sim.baselineExpectedFailures > 0);
    assert.ok(sim.projectedExpectedFailures <= sim.baselineExpectedFailures);
    assert.ok(Math.abs(sim.baselineExpectedFailures - sim.projectedExpectedFailures - sim.projectedAvoidedFailures) < 0.0002);
    assert.ok(sim.projectedAvoidedFailures > 0);

    const zero = store.worldModelPredictiveSimulate(org.ctx, { asOf: AS_OF, horizonDays: 30, complianceRate: 0 });
    assert.equal(zero.projectedAvoidedFailures, 0);

    store.worldModelPredictiveForecast(org.ctx, { asOf: AS_OF });
    store.worldModelPredictiveEvaluate(org.ctx, { asOf: AS_OF, horizonDays: 30, cutoffs: [iso(AS_OF_MS - 60 * DAY)] });

    const after = {
      assets: count('assets'),
      asset_events: count('asset_events'),
      work_orders: count('work_orders'),
      activity_log: count('activity_log')
    };
    assert.deepEqual(after, before, 'advisory surface must not mutate any table');
  });
});

test('evaluation measures precision/recall over historical cutoffs and labels the window outcomes', () => {
  withStore('evaluate', (store, db) => {
    const org = seedOrg(db, 'ev');
    const assetId = addAsset(db, org, 'ev');
    addEvent(db, org, 'ev_insp', { assetId, eventType: 'inspection', atMs: AS_OF_MS - 200 * DAY });
    addEvent(db, org, 'ev_svc', { assetId, eventType: 'service', atMs: AS_OF_MS - 60 * DAY });
    addEvent(db, org, 'ev_fail', { assetId, eventType: 'failure', atMs: AS_OF_MS - 30 * DAY });
    // Outside every evaluation window (after asOf): must not become a labelled outcome.
    addEvent(db, org, 'ev_after', { assetId, eventType: 'failure', atMs: AS_OF_MS + 90 * DAY });

    const cutoffA = iso(AS_OF_MS - 90 * DAY);
    const cutoffB = iso(AS_OF_MS - 60 * DAY);
    const out = store.worldModelPredictiveEvaluate(org.ctx, {
      asOf: AS_OF,
      horizonDays: 30,
      threshold: 0.5,
      cutoffs: [cutoffB, cutoffA]
    });

    assert.equal(out.schemaVersion, EVALUATION_SCHEMA_VERSION);
    assert.equal(out.status, 'MEASURED');
    assert.deepEqual(out.cutoffs, [cutoffA, cutoffB]);
    assert.equal(out.observationCount, 2);
    assert.equal(out.counts.TP + out.counts.FP + out.counts.FN + out.counts.TN, out.observationCount);
    assert.equal(out.counts.TN, 1, 'cutoff -90d window (-90d,-60d] has no failure');
    assert.equal(out.counts.FN, 1, 'cutoff -60d window (-60d,-30d] contains the -30d failure');
    assert.equal(out.counts.TP, 0);
    assert.equal(out.counts.FP, 0);
    assert.equal(out.recall, 0);
    assert.equal(out.recallDefined, true);
    assert.equal(out.precisionDefined, false);
    assert.equal(out.precision, null);
    assert.equal(out.f1, null);
    assert.equal(out.leakageGuard.startsWith('For every cutoff'), true);
    assert.equal(out.observations.every((o) => Date.parse(o.cutoff) < AS_OF_MS), true);
    assert.equal(out.observations.some((o) => o.cutoff === iso(AS_OF_MS + 90 * DAY)), false);
    assert.match(out.traceHash, /^[a-f0-9]{64}$/);

    // With no evidence at all, the evaluator reports honestly instead of inventing metrics.
    const empty = seedOrg(db, 'empty');
    const none = store.worldModelPredictiveEvaluate(empty.ctx, { asOf: AS_OF, horizonDays: 30, cutoffs: [cutoffA] });
    assert.equal(none.status, 'INSUFFICIENT_OBSERVATIONS');
    assert.equal(none.observationCount, 0);
    assert.equal(none.precision, null);
    assert.equal(none.recall, null);
  });
});

test('predictive fields are exposed over authenticated HTTP include and have no mutating route', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-predictive-http-'));
  const dbPath = path.join(dir, 'predictive.sqlite');
  const db = openDb(dbPath);
  const store = new Store(db, { ...config, sqlitePath: dbPath });
  const boot = store.bootstrap({
    orgName: 'Predictive HTTP',
    email: 'owner@predictive-http.test',
    password: 'Owner-strong-pass-2026'
  });
  db.close();

  const port = 44000 + Math.floor(Math.random() * 900);
  const child = spawn(process.execPath, ['src/server.js'], {
    cwd: path.resolve(__dirname, '..'),
    env: {
      ...process.env,
      NODE_ENV: 'test',
      HOST: '127.0.0.1',
      PORT: String(port),
      SQLITE_PATH: dbPath
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  await new Promise((resolve, reject) => {
    let out = '';
    const on = (chunk) => {
      out += chunk.toString();
      if (out.includes(`OpsCore Starter: http://127.0.0.1:${port}`)) {
        child.stdout.off('data', on);
        resolve();
      }
    };
    child.stdout.on('data', on);
    child.once('exit', (code) => reject(new Error(`PREDICTIVE_HTTP_SERVER_EXITED:${code}`)));
    setTimeout(() => reject(new Error('PREDICTIVE_HTTP_SERVER_TIMEOUT')), 20000).unref?.();
  });
  const base = `http://127.0.0.1:${port}`;
  try {
    const json = (r) => r.json().catch(() => null);
    // Unauthenticated include is rejected.
    const anon = await fetch(`${base}/api/v1/platform/twin?include=world-model-predictive`, {
      headers: { origin: base }
    });
    assert.equal(anon.status, 401);

    const login = await fetch(`${base}/api/v1/auth/login`, {
      method: 'POST',
      headers: { origin: base, 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'owner@predictive-http.test', password: 'Owner-strong-pass-2026' })
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get('set-cookie').split(';')[0];

    const res = await fetch(
      `${base}/api/v1/platform/twin?include=world-model-predictive&asOf=2026-12-15T00%3A00%3A00.000Z&horizonDays=30`,
      { headers: { origin: base, cookie } }
    );
    assert.equal(res.status, 200);
    const body = await json(res);
    assert.equal(body.worldModelPredictive.schemaVersion, SCHEMA_VERSION);
    assert.equal(body.worldModelPredictive.policy.mode, 'ADVISORY_ONLY');
    assert.equal(body.worldModelPredictive.organizationId, boot.orgId);

    const recRes = await fetch(
      `${base}/api/v1/platform/twin?include=world-model-predictive-recommendations&asOf=2026-12-15T00%3A00%3A00.000Z`,
      { headers: { origin: base, cookie } }
    );
    assert.equal(recRes.status, 200);
    const recBody = await json(recRes);
    assert.equal(recBody.worldModelPredictiveRecommendations.schemaVersion, RECOMMENDATION_SCHEMA_VERSION);

    // No mutating predictive route exists.
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      const mut = await fetch(`${base}/api/v1/platform/twin`, {
        method,
        headers: { origin: base, cookie, 'content-type': 'application/json' },
        body: '{}'
      });
      assert.ok(mut.status === 404 || mut.status === 405, `twin must not accept ${method}: got ${mut.status}`);
    }
  } finally {
    child.kill('SIGTERM');
    await new Promise((r) => {
      if (child.exitCode !== null) return r();
      child.once('exit', r);
    });
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
