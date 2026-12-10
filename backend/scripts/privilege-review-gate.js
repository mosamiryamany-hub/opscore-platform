#!/usr/bin/env node
'use strict';
/* Item 26 — EXECUTE / PUBLIC / CREATE privilege review, machine-enforced.
   Reads pg_proc / pg_namespace / pg_default_acl from the live catalog instead of
   trusting the migration text. Produces a review report and fails on:
     - any application-owned function executable by PUBLIC
     - any non-system schema where the app roles may CREATE
     - any default privilege granting EXECUTE/CREATE to PUBLIC */
const ROLES = ['opscore_app', 'opscore_worker', 'opscore_migrator', 'opscore_runtime', 'opscore_auth_definer'];

const SQL = {
  funcsTotal: `SELECT count(*)::int AS n FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace JOIN pg_roles r ON r.oid=p.proowner WHERE n.nspname IN ('public','opscore_security') AND r.rolname='neondb_owner'`,
  publicExec: `
    SELECT p.oid::regprocedure::text AS fn, pg_get_userbyid(p.proowner) AS owner
    FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
    JOIN pg_roles r ON r.oid=p.proowner
    WHERE n.nspname IN ('public','opscore_security') AND r.rolname='neondb_owner'
      AND EXISTS (SELECT 1 FROM aclexplode(COALESCE(p.proacl, acldefault('f', p.proowner))) acl WHERE acl.grantee = 0 AND acl.privilege_type = 'EXECUTE')`,
  schemaCreate: (schemas) => `
    SELECT n.nspname AS schema, has_schema_privilege(r.rolname, n.oid, 'CREATE') AS can_create
    FROM pg_namespace n CROSS JOIN pg_roles r
    WHERE r.rolname = ANY(ARRAY[${schemas.map((s) => `'${s}'`).join(',')}])
      AND n.nspname NOT IN ('pg_catalog','information_schema','pg_toast')
    ORDER BY 1,2`,
  defaultAclPublic: `
    SELECT count(*)::int AS n FROM pg_default_acl da
    JOIN pg_roles r ON r.oid=da.defaclrole
    CROSS JOIN LATERAL aclexplode(da.defaclacl) acl
    WHERE r.rolname IN ('neondb_owner','opscore_auth_definer')
      AND acl.grantee = 0 AND acl.privilege_type IN ('EXECUTE','CREATE')`,
};

async function review(connectionString = process.env.DATABASE_URL, roles = ROLES) {
  const pg = require('pg');
  if (!connectionString) throw new Error('DATABASE_URL_REQUIRED');
  const client = new pg.Client({ connectionString, ssl: false });
  await client.connect();
  try {
    const [total, publicExec, schemaRows, defaultAcl] = await Promise.all([
      client.query(SQL.funcsTotal),
      client.query(SQL.publicExec),
      client.query(SQL.schemaCreate(roles)),
      client.query(SQL.defaultAclPublic),
    ]);
    const writable = schemaRows.rows.filter((r) => r.can_create === true);
    return {
      functionsTotal: total.rows[0].n,
      publicExecutable: publicExec.rows,
      schemasWritableByAppRoles: writable,
      defaultAclPublicGrants: defaultAcl.rows[0].n,
      ok: publicExec.rows.length === 0 && writable.length === 0 && defaultAcl.rows[0].n === 0,
    };
  } finally {
    await client.end();
  }
}

function report(r) {
  const L = [];
  L.push('# Item 26 — EXECUTE / PUBLIC / CREATE privilege review');
  L.push('');
  L.push(`Generated ${new Date().toISOString()} from the live catalog (not from migration text).`);
  L.push('');
  L.push('| Check | Measured | Verdict |');
  L.push('|---|---:|---|');
  L.push(`| Functions in \`public\` | ${r.functionsTotal} | — |`);
  L.push(`| Executable by \`PUBLIC\` | ${r.publicExecutable.length} | ${r.publicExecutable.length === 0 ? 'PASS' : 'FAIL'} |`);
  L.push(`| Schemas where app roles hold CREATE | ${r.schemasWritableByAppRoles.length} | ${r.schemasWritableByAppRoles.length === 0 ? 'PASS' : 'FAIL'} |`);
  L.push(`| Default ACL grants to PUBLIC | ${r.defaultAclPublicGrants} | ${r.defaultAclPublicGrants === 0 ? 'PASS' : 'FAIL'} |`);
  if (r.publicExecutable.length) {
    L.push('');
    L.push('## Functions executable by PUBLIC');
    for (const f of r.publicExecutable) L.push(`- \`${f.fn}\` (owner \`${f.owner}\`)`);
  }
  if (r.schemasWritableByAppRoles.length) {
    L.push('');
    L.push('## Schemas writable by an application role');
    for (const s of r.schemasWritableByAppRoles) L.push(`- \`${s.schema}\``);
  }
  return L.join('\n') + '\n';
}

async function main(argv) {
  const r = await review();
  const outI = argv.indexOf('--out');
  if (outI !== -1 && argv[outI + 1]) require('node:fs').writeFileSync(argv[outI + 1], report(r));
  console.log(`functions=${r.functionsTotal} public_exec=${r.publicExecutable.length} app_writable_schemas=${r.schemasWritableByAppRoles.length} default_acl_public=${r.defaultAclPublicGrants} ok=${r.ok}`);
  for (const f of r.publicExecutable.slice(0, 10)) console.log('  PUBLIC_EXEC', f.fn);
  for (const s of r.schemasWritableByAppRoles.slice(0, 10)) console.log('  APP_CAN_CREATE', s.schema);
  return r.ok ? 0 : 1;
}

if (require.main === module) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }).catch((e) => { console.error('PRIVILEGE_REVIEW_GATE_FAILED:', e.message); process.exitCode = 2; });
}
module.exports = { review, report, SQL, ROLES };
