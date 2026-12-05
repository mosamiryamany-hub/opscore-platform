'use strict';
// GIS spatial concurrency gate: proves tenant-isolated concurrent map reads and writes
// against PostgreSQL + PostGIS with RLS enforced on a non-superuser role.
const crypto = require('node:crypto');
const { Pool } = require('pg');

function requiredUrl() {
  const raw = String(process.env.OPSC_PG_TEST_URL || '').trim();
  if (!raw) throw new Error('OPSC_PG_TEST_URL_REQUIRED');
  const url = new URL(raw);
  if (!/^postgres(ql)?:$/.test(url.protocol)) throw new Error('OPSC_PG_TEST_URL_INVALID');
  const db = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  if (!/test|testing|ci|disposable|scratch|acceptance/i.test(db)) throw new Error('DATABASE_NAME_NOT_MARKED_AS_DISPOSABLE');
  return raw;
}

function pct(list, p) {
  if (!list.length) return null;
  const s = [...list].sort((a, b) => a - b);
  return Number(s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))].toFixed(3));
}

async function main() {
  const pool = new Pool({ connectionString: requiredUrl(), max: 14, connectionTimeoutMillis: 8000,
    statement_timeout: 30000, idle_in_transaction_session_timeout: 15000,
    application_name: 'opscore-gis-spatial-concurrency-gate' });
  const schema = 'opscore_gis_conc_' + crypto.randomBytes(6).toString('hex');
  const q = '"' + schema + '"';
  const role = 'opscore_gis_conc_role';
  const evidence = { schemaVersion: 'opscore.gis-spatial-concurrency-gate.v1',
    productionCertification: false, tenantIsolation: 'RLS', checks: [], latenciesMs: {}, failures: [] };
  let created = false;
  try {
    const admin = await pool.connect();
    try {
      const info = (await admin.query("SELECT current_database() d, current_setting('server_version') v")).rows[0];
      evidence.database = info.d; evidence.serverVersion = info.v;
      const ext = await admin.query("SELECT extversion FROM pg_extension WHERE extname='postgis'");
      if (!ext.rowCount) throw new Error('POSTGIS_EXTENSION_NOT_INSTALLED');
      evidence.postgisVersion = ext.rows[0].extversion;
      await admin.query('CREATE SCHEMA ' + q); created = true;
      await admin.query('CREATE TABLE ' + q + '.map_features (id bigserial PRIMARY KEY, organization_id text NOT NULL, label text NOT NULL, geom geometry(Point,4326) NOT NULL)');
      await admin.query('CREATE INDEX map_features_geom_gist ON ' + q + '.map_features USING GIST (geom)');
      await admin.query('CREATE INDEX map_features_org ON ' + q + '.map_features (organization_id)');
      await admin.query('DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = ' + "'" + role + "'" + ') THEN CREATE ROLE ' + role + ' NOLOGIN; END IF; END $$;');
      await admin.query('GRANT USAGE ON SCHEMA ' + q + ' TO ' + role);
      await admin.query('GRANT SELECT, INSERT, UPDATE ON ' + q + '.map_features TO ' + role);
      await admin.query('GRANT USAGE, SELECT ON SEQUENCE ' + q + '.map_features_id_seq TO ' + role);
      await admin.query('ALTER TABLE ' + q + '.map_features ENABLE ROW LEVEL SECURITY');
      await admin.query('ALTER TABLE ' + q + '.map_features FORCE ROW LEVEL SECURITY');
      await admin.query('CREATE POLICY tenant_isolation ON ' + q + '.map_features USING (organization_id = current_setting(' + "'opscore.org'" + ', true)) WITH CHECK (organization_id = current_setting(' + "'opscore.org'" + ', true))');
      await admin.query('INSERT INTO ' + q + '.map_features (organization_id, label, geom) SELECT ' + "'tenant-a'" + ", 'a-'||g, ST_SetSRID(ST_MakePoint(31.20 + (g % 1000) * 0.0001, 30.02 + (g / 1000) * 0.0001),4326) FROM generate_series(1,20000) g");
      await admin.query('INSERT INTO ' + q + '.map_features (organization_id, label, geom) SELECT ' + "'tenant-b'" + ", 'b-'||g, ST_SetSRID(ST_MakePoint(30.00 + (g % 1000) * 0.0001, 29.90 + (g / 1000) * 0.0001),4326) FROM generate_series(1,20000) g");
      await admin.query('ANALYZE ' + q + '.map_features');
      evidence.checks.push({ id: 'postgis-and-rls-provisioned', status: 'PASS', postgis: evidence.postgisVersion, tenants: 2, rowsPerTenant: 20000 });
    } finally { admin.release(); }

    const plan = await pool.connect();
    try {
      await plan.query('SET enable_seqscan = off');
      const p = await plan.query('EXPLAIN (FORMAT JSON) SELECT id FROM ' + q + '.map_features WHERE geom && ST_MakeEnvelope(31.20,30.02,31.21,30.03,4326)');
      const txt = JSON.stringify(p.rows[0]['QUERY PLAN']);
      evidence.checks.push({ id: 'gist-index-used', status: /GiST|map_features_geom_gist/i.test(txt) ? 'PASS' : 'FAIL' });
    } finally { plan.release(); }

    const WORKERS = 8, ITER = 30;
    const readMs = [], writeMs = [];
    const failures = evidence.failures;
    const seen = { a: 0, b: 0 };

    async function worker(w) {
      const org = w % 2 === 0 ? 'tenant-a' : 'tenant-b';
      const env = org === 'tenant-a' ? 'ST_MakeEnvelope(31.20,30.02,31.30,30.12,4326)' : 'ST_MakeEnvelope(30.00,29.90,30.10,30.00,4326)';
      const foreign = org === 'tenant-a' ? 'ST_MakeEnvelope(30.00,29.90,30.10,30.00,4326)' : 'ST_MakeEnvelope(31.20,30.02,31.30,30.12,4326)';
      for (let i = 0; i < ITER; i += 1) {
        const c = await pool.connect();
        try {
          await c.query('BEGIN');
          await c.query('SET LOCAL ROLE ' + role);
          await c.query("SELECT set_config('opscore.org', $1, true)", [org]);
          const t0 = process.hrtime.bigint();
          const r = await c.query('SELECT count(*)::int n FROM ' + q + '.map_features WHERE geom && ' + env + ' AND ST_Intersects(geom, ' + env + ')');
          const t1 = process.hrtime.bigint();
          readMs.push(Number(t1 - t0) / 1e6);
          if (r.rows[0].n <= 0) failures.push({ kind: 'EMPTY_READ', worker: w, iteration: i, org });
          if (org === 'tenant-a') seen.a = Math.max(seen.a, r.rows[0].n); else seen.b = Math.max(seen.b, r.rows[0].n);
          const leak = await c.query('SELECT count(*)::int n FROM ' + q + '.map_features WHERE geom && ' + foreign);
          if (leak.rows[0].n !== 0) failures.push({ kind: 'CROSS_TENANT_LEAK', worker: w, iteration: i, org, rows: leak.rows[0].n });
          const t2 = process.hrtime.bigint();
          await c.query('INSERT INTO ' + q + '.map_features (organization_id, label, geom) VALUES ($1,$2,ST_SetSRID(ST_MakePoint($3,$4),4326))',
            [org, 'w' + w + '-' + i, org === 'tenant-a' ? 31.20 + (i % 50) * 0.0001 : 30.00 + (i % 50) * 0.0001, org === 'tenant-a' ? 30.02 + (w % 7) * 0.0001 : 29.90 + (w % 7) * 0.0001]);
          const t3 = process.hrtime.bigint();
          writeMs.push(Number(t3 - t2) / 1e6);
          await c.query('COMMIT');
        } catch (e) {
          await c.query('ROLLBACK').catch(() => {});
          failures.push({ kind: e.code === '40P01' ? 'DEADLOCK' : 'ERROR', worker: w, iteration: i, code: e.code || null, message: String(e.message).slice(0, 120) });
        } finally { c.release(); }
      }
    }

    const started = Date.now();
    await Promise.all(Array.from({ length: WORKERS }, (_, w) => worker(w)));
    evidence.durationMs = Date.now() - started;
    evidence.concurrency = { workers: WORKERS, iterationsPerWorker: ITER, totalOps: WORKERS * ITER * 2 };
    evidence.latenciesMs = { read: { p50: pct(readMs, 50), p95: pct(readMs, 95), p99: pct(readMs, 99), samples: readMs.length },
      write: { p50: pct(writeMs, 50), p95: pct(writeMs, 95), p99: pct(writeMs, 99), samples: writeMs.length } };
    evidence.maxRowsPerTenantRead = seen;
    evidence.failures = failures.slice(0, 20);
    evidence.failureCount = failures.length;
    evidence.checks.push({ id: 'no-cross-tenant-leak', status: failures.some(f => f.kind === 'CROSS_TENANT_LEAK') ? 'FAIL' : 'PASS' });
    evidence.checks.push({ id: 'no-deadlock', status: failures.some(f => f.kind === 'DEADLOCK') ? 'FAIL' : 'PASS' });
    evidence.checks.push({ id: 'all-writes-committed', status: failures.some(f => f.kind === 'ERROR') ? 'FAIL' : 'PASS' });
    evidence.checks.push({ id: 'p95-read-under-2000ms', status: (evidence.latenciesMs.read.p95 || 0) < 2000 ? 'PASS' : 'FAIL' });
  } finally {
    try {
      const c = await pool.connect();
      if (created) await c.query('DROP SCHEMA IF EXISTS ' + q + ' CASCADE');
      await c.query('DROP ROLE IF EXISTS ' + role);
      c.release();
    } catch (e) { evidence.cleanupError = String(e.message).slice(0, 120); }
    await pool.end();
  }
  const failed = evidence.checks.filter(c => c.status !== 'PASS');
  evidence.verdict = failed.length ? 'FAIL' : 'PASS';
  console.log(JSON.stringify(evidence, null, 2));
  if (failed.length) { console.error('GIS_SPATIAL_CONCURRENCY_GATE_FAILED ' + failed.map(f => f.id).join(',')); process.exit(1); }
}

main().catch(e => { console.error(JSON.stringify({ verdict: 'FAIL', error: String(e.message || e) })); process.exit(1); });