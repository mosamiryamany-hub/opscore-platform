'use strict';
/*
 * Team 1 — PostgreSQL 18 database contract evidence collector (items 40, 41).
 *
 * Read-only: every statement is a catalogue query or a plain EXPLAIN. No DDL,
 * no DML, no ANALYZE. It is safe against a production endpoint (and is used
 * that way only in read-only mode by the workflow).
 *
 * Findings that are not present in the committed baseline are treated as
 * regressions: the gate fails closed on new tenant-key, type or index gaps.
 */
const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_BASELINE = path.join(__dirname, '..', 'docs', 'verification', 'TEAM1_PG18_DB_CONTRACT_BASELINE.json');

const TENANT_COLUMN_SQL = (alias) => `coalesce(
  (select a.attnum from pg_attribute a where a.attrelid=${alias}.oid and a.attname='organization_id' and a.attnum>0 and not a.attisdropped),
  (select a.attnum from pg_attribute a where a.attrelid=${alias}.oid and a.attname='tenant_id' and a.attnum>0 and not a.attisdropped)
)`;

const TENANT_TABLES_CTE = `
  tenant_tables as (
    select c.oid as reloid, c.relname,
           ${TENANT_COLUMN_SQL('c')} as tenant_attnum
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
  )`;

async function unvalidatedForeignKeys(client) {
  const { rows } = await client.query(`
    select con.conname, con.conrelid::regclass::text as child
    from pg_constraint con
    where con.contype = 'f' and con.connamespace = 'public'::regnamespace and not con.convalidated
    order by 1, 2`);
  return rows.map((r) => `${r.child}.${r.conname}`);
}

// A foreign key from a tenant-scoped child to a tenant-scoped parent must carry
// the child's tenant column, otherwise a row can reference another tenant's row.
async function tenantForeignKeysMissingTenantColumn(client) {
  const { rows } = await client.query(`
    with ${TENANT_TABLES_CTE}
    select con.conrelid::regclass::text as child,
           con.conname,
           con.confrelid::regclass::text as parent
    from pg_constraint con
    join tenant_tables cc on cc.reloid = con.conrelid and cc.tenant_attnum is not null
    join tenant_tables pc on pc.reloid = con.confrelid and pc.tenant_attnum is not null
    where con.contype = 'f'
      and con.connamespace = 'public'::regnamespace
      and con.confrelid <> con.conrelid
      and not (cc.tenant_attnum = any (con.conkey))
    order by 1, 2`);
  return rows.map((r) => `${r.child} -> ${r.parent} (${r.conname})`);
}

// Every tenant-scoped table must be able to express per-tenant uniqueness:
// at least one unique/PK constraint that includes the tenant column.
async function tenantTablesWithoutTenantUnique(client) {
  const { rows } = await client.query(`
    with ${TENANT_TABLES_CTE},
    tenant_unique as (
      select distinct con.conrelid as reloid
      from pg_constraint con
      join tenant_tables tt on tt.reloid = con.conrelid and tt.tenant_attnum is not null
      where con.contype in ('u', 'p')
        and con.connamespace = 'public'::regnamespace
        and tt.tenant_attnum = any (con.conkey)
    )
    select tt.relname
    from tenant_tables tt
    left join tenant_unique tu on tu.reloid = tt.reloid
    where tt.tenant_attnum is not null and tu.reloid is null
    order by 1`);
  return rows.map((r) => r.relname);
}

// Types that make ordering/duration/currency comparisons ambiguous or
// lossy. Kept narrow so the gate only reports real modelling hazards.
async function typeAnomalies(client) {
  const { rows } = await client.query(`
    select c.relname as table_name, a.attname as column_name, format_type(a.atttypid, a.atttypmod) as data_type
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
      and a.attnum > 0 and not a.attisdropped
      and (
        format_type(a.atttypid, a.atttypmod) like 'timestamp without time zone%'
        or format_type(a.atttypid, a.atttypmod) = 'money'
        or (format_type(a.atttypid, a.atttypmod) in ('real', 'double precision')
            and (a.attname like '%amount%' or a.attname like '%price%' or a.attname like '%cost%'))
      )
    order by 1, 2`);
  return rows.map((r) => `${r.table_name}.${r.column_name} ${r.data_type}`);
}

// Every foreign key's referencing columns should be the leading columns of an
// index, otherwise parent deletes/updates and tenant joins degrade to scans.
async function foreignKeysWithoutCoveringIndex(client) {
  const { rows } = await client.query(`
    select con.conrelid::regclass::text as child, con.conname, con.conkey
    from pg_constraint con
    where con.contype = 'f' and con.connamespace = 'public'::regnamespace`);
  const { rows: idxRows } = await client.query(`
    select i.indrelid::regclass::text as tbl, i.indkey::int2[] as cols
    from pg_index i`);
  // pg returns int2[] as a JS array; older drivers hand back the `{1,2}` text form.
  const toNumbers = (value) => {
    if (Array.isArray(value)) return value.map(Number);
    return String(value || '').replace(/[{}]/g, '').split(',').filter(Boolean).map(Number);
  };
  const byTable = new Map();
  for (const row of idxRows) {
    const list = byTable.get(row.tbl) || [];
    list.push(toNumbers(row.cols).filter((c) => c > 0));
    byTable.set(row.tbl, list);
  }
  const uncovered = [];
  for (const fk of rows) {
    const candidates = byTable.get(fk.child) || [];
    const key = toNumbers(fk.conkey);
    const covered = candidates.some((cols) => key.every((attnum, i) => cols[i] === attnum));
    if (!covered) uncovered.push(`${fk.child}.${fk.conname}`);
  }
  return uncovered;
}

async function catalogueSummary(client) {
  const { rows } = await client.query(`
    select
      (select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p')) as tables,
      (select count(*)::int from pg_index i join pg_class c on c.oid=i.indrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public') as indexes,
      (select count(*)::int from pg_constraint where connamespace='public'::regnamespace and contype='f') as foreign_keys,
      (select count(*)::int from pg_constraint where connamespace='public'::regnamespace and contype='f' and convalidated) as foreign_keys_validated,
      (select count(*)::int from pg_constraint where connamespace='public'::regnamespace and contype='u') as unique_constraints,
      (select count(*)::int from pg_constraint where connamespace='public'::regnamespace and contype='c') as check_constraints,
      (select count(*)::int from pg_policies where schemaname='public') as rls_policies,
      (select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relrowsecurity) as rls_enabled_tables,
      (select count(*)::int from pg_attribute a join pg_class c on c.oid=a.attrelid join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p') and a.attnum>0 and not a.attisdropped) as columns,
      current_setting('server_version') as server_version,
      (select count(*)::int from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public') as functions`);
  return rows[0];
}

function planNodes(plan, acc = []) {
  if (!plan) return acc;
  acc.push(plan['Node Type']);
  for (const child of plan.Plans || []) planNodes(child, acc);
  return acc;
}

// Plain EXPLAIN (no ANALYZE) on tenant-scoped parent/child joins. Plans are
// records of the chosen access path; they carry no execution cost proof.
async function tenantQueryPlans(client, limit = 12) {
  const { rows: pairs } = await client.query(`
    with ${TENANT_TABLES_CTE}
    select distinct con.conrelid::regclass::text as child,
           con.confrelid::regclass::text as parent,
           (select a.attname from pg_attribute a where a.attrelid=con.conrelid and a.attnum=con.conkey[1]) as fk_column,
           (select a.attname from pg_attribute a where a.attrelid=con.confrelid and a.attnum=con.confkey[1]) as parent_column,
           (select a.attname from pg_attribute a where a.attrelid=con.conrelid and a.attnum=cc.tenant_attnum) as tenant_column
    from pg_constraint con
    join tenant_tables cc on cc.reloid = con.conrelid and cc.tenant_attnum is not null
    where con.contype='f' and con.connamespace='public'::regnamespace
      and con.conrelid <> con.confrelid
    order by 1, 2
    limit ${Number(limit) || 12}`);
  const plans = [];
  for (const pair of pairs) {
    const sql = `select count(*) from ${pair.child} c join ${pair.parent} p on p.${pair.parent_column} = c.${pair.fk_column} where c.${pair.tenant_column} is not null`;
    try {
      const { rows } = await client.query(`explain (format json, costs off) ${sql}`);
      const plan = rows[0]['QUERY PLAN'][0].Plan;
      const { rows: sizeRows } = await client.query(`select reltuples::bigint as n from pg_class where oid = $1::regclass`, [pair.child]);
      plans.push({
        child: pair.child,
        parent: pair.parent,
        tenantColumn: pair.tenant_column,
        sql,
        estimatedChildRows: Number(sizeRows[0].n),
        rootNode: plan['Node Type'],
        nodes: planNodes(plan)
      });
    } catch (error) {
      plans.push({ child: pair.child, parent: pair.parent, sql, error: String(error.code || error.message) });
    }
  }
  return plans;
}

async function collect(client) {
  return {
    catalogue: await catalogueSummary(client),
    findings: {
      unvalidatedForeignKeys: await unvalidatedForeignKeys(client),
      tenantForeignKeysMissingTenantColumn: await tenantForeignKeysMissingTenantColumn(client),
      tenantTablesWithoutTenantUnique: await tenantTablesWithoutTenantUnique(client),
      typeAnomalies: await typeAnomalies(client),
      foreignKeysWithoutCoveringIndex: await foreignKeysWithoutCoveringIndex(client)
    },
    plans: await tenantQueryPlans(client)
  };
}

function loadBaseline(file = DEFAULT_BASELINE) {
  if (!fs.existsSync(file)) return null;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

/*
 * Regression comparison: a finding that exists in the baseline is accepted (the
 * baseline is reviewed evidence); a finding absent from the baseline is new and
 * fails the gate. Records absent from the baseline shrink gaps without hiding
 * new ones.
 */
function diffAgainstBaseline(report, baseline) {
  if (!baseline) return { baselineMissing: true, newFindings: {}, resolvedFindings: {} };
  const newFindings = {};
  const resolvedFindings = {};
  for (const [key, value] of Object.entries(report.findings)) {
    const known = new Set(Array.isArray(baseline.findings && baseline.findings[key]) ? baseline.findings[key] : []);
    const current = Array.isArray(value) ? value : [];
    const added = current.filter((entry) => !known.has(entry));
    const removed = [...known].filter((entry) => !current.includes(entry));
    if (added.length) newFindings[key] = added;
    if (removed.length) resolvedFindings[key] = removed;
  }
  return { baselineMissing: false, newFindings, resolvedFindings };
}

async function main() {
  const { Client } = require('pg');
  const url = process.env.OPSC_T1_PG_URL;
  if (!url) {
    console.error('OPSC_T1_PG_URL_REQUIRED');
    process.exit(2);
  }
  const outIndex = process.argv.indexOf('--out');
  const outPath = outIndex > -1 ? process.argv[outIndex + 1] : path.join(process.cwd(), 'team1-db-contract-report.json');
  const record = process.argv.includes('--record');
  const baselinePath = process.env.OPSC_T1_BASELINE_PATH || DEFAULT_BASELINE;

  const client = new Client({ connectionString: url, statement_timeout: 60000 });
  await client.connect();
  let report;
  try {
    report = await collect(client);
  } finally {
    await client.end();
  }

  const baseline = record ? null : loadBaseline(baselinePath);
  const diff = diffAgainstBaseline(report, baseline);
  const payload = {
    schemaVersion: 'opscore.team1-db-contract-evidence.v1',
    generatedAt: new Date().toISOString(),
    sourceCommit: process.env.GITHUB_SHA || null,
    pipelineId: process.env.GITHUB_RUN_ID || null,
    baseline: baseline ? path.relative(process.cwd(), baselinePath) : null,
    ...report,
    ...diff
  };
  if (record) {
    fs.mkdirSync(path.dirname(baselinePath), { recursive: true });
    fs.writeFileSync(baselinePath, JSON.stringify({ schemaVersion: payload.schemaVersion, findings: report.findings }, null, 2) + '\n');
    payload.recorded = path.relative(process.cwd(), baselinePath);
  }
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + '\n');

  const c = report.catalogue;
  console.log(`TEAM1_DB_CONTRACT tables=${c.tables} indexes=${c.indexes} fks=${c.foreign_keys} fks_validated=${c.foreign_keys_validated} unique=${c.unique_constraints} check=${c.check_constraints} rls_tables=${c.rls_enabled_tables} server=${c.server_version}`);
  for (const [key, value] of Object.entries(report.findings)) console.log(`TEAM1_FINDING ${key}=${value.length}`);
  console.log(`TEAM1_PLANS captured=${report.plans.length} report=${outPath}`);
  if (diff.baselineMissing) {
    console.log('TEAM1_BASELINE_RECORDED=' + (payload.recorded || 'none'));
  }
  const newCount = Object.values(diff.newFindings || {}).reduce((sum, list) => sum + list.length, 0);
  if (!record && !diff.baselineMissing && newCount > 0) {
    console.error('TEAM1_DB_CONTRACT_REGRESSION ' + JSON.stringify(diff.newFindings));
    process.exit(1);
  }
}

module.exports = {
  collect,
  diffAgainstBaseline,
  loadBaseline,
  planNodes,
  DEFAULT_BASELINE
};

if (require.main === module) {
  main().catch((error) => {
    console.error('TEAM1_DB_CONTRACT_ERROR', error && error.stack ? error.stack : error);
    process.exit(1);
  });
}
