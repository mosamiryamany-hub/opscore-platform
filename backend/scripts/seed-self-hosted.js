'use strict';
/**
 * Level-B demo seed for the self-hosted (buyer-owned) PostgreSQL database.
 * Loads the full schema + migrations if the ledger is incomplete, then inserts
 * one synthetic organization with four role accounts so a fresh buyer can see
 * the product working immediately. Synthetic data only — never production.
 *
 * Safety gates:
 *   - NODE_ENV must NOT be production
 *   - explicit confirmation: OPSC_SELFHOSTED_SEED_ALLOW=YES_I_CONFIRM_SEED
 *   - connects only through OPSC_BOOTSTRAP_DATABASE_URL (neondb_owner class)
 *
 * Passwords come from env (48+ hex chars each) and are written only to the
 * operator-supplied credentials file (0600), never logged.
 * Idempotent: a complete, matching seed reports ALREADY_SEEDED and changes nothing.
 * Wipe first with: ./install.sh --wipe --yes  (drops volumes) — or point at an empty database.
 */

const fs = require('node:fs');
const path = require('node:path');
const config = require('../src/config');
const { openDatabase } = require('../src/db-open');
const { runWithRequest } = require('../src/pg-database-sync');
const { Store } = require('../src/store');
const { id, now, hashPassword } = require('../src/security');
const { resolveBootstrapConfig, assertBootstrapDatabaseRole } = require('../src/bootstrap-policy');
const { readMigrations } = require('./apply-postgres-migrations');

const ACCOUNT_SPECS = Object.freeze([
  { key: 'ADMIN', email: 'admin@demo.opscore.invalid', role: 'owner', label: 'Workspace owner' },
  { key: 'DISPATCHER', email: 'dispatcher@demo.opscore.invalid', role: 'manager', label: 'Dispatcher' },
  { key: 'TECHNICIAN', email: 'technician@demo.opscore.invalid', role: 'member', label: 'Field technician' },
  { key: 'VIEWER', email: 'viewer@demo.opscore.invalid', role: 'viewer', label: 'Read-only viewer' }
]);

function required(name) {
  const value = String(process.env[name] || '').trim();
  if (!value) throw new Error(name + '_REQUIRED');
  return value;
}

function count(db, table) {
  if (!/^[a-z_]+$/.test(table)) throw new Error('INVALID_TABLE_NAME');
  const row = db.prepare('SELECT COUNT(*) AS count FROM ' + table).get();
  return Number(row && row.count || 0);
}

function writeJson(file, value) {
  if (!file) throw new Error('OUTPUT_FILE_REQUIRED');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
}

function preflight() {
  if (String(process.env.NODE_ENV || '').trim().toLowerCase() === 'production') {
    throw new Error('SELFHOSTED_SEED_FORBIDDEN_IN_PRODUCTION');
  }
  if (process.env.OPSC_SELFHOSTED_SEED_ALLOW !== 'YES_I_CONFIRM_SEED') {
    throw new Error('SELFHOSTED_SEED_EXPLICIT_CONFIRMATION_REQUIRED');
  }
  if (config.databaseEngine !== 'postgres') throw new Error('SELFHOSTED_SEED_POSTGRES_REQUIRED');
}

async function seedInsideRequest() {
  preflight();
  const ownerUrl = required('OPSC_BOOTSTRAP_DATABASE_URL');
  const bootstrapConfig = resolveBootstrapConfig(config, process.env);
  if (ownerUrl !== bootstrapConfig.databaseUrl) throw new Error('SELFHOSTED_SEED_URL_MISMATCH');

  const passwords = Object.fromEntries(ACCOUNT_SPECS.map(spec => {
    const value = required('OPSC_DEMO_PASSWORD_' + spec.key);
    if (!/^[a-f0-9]{48,}$/.test(value)) throw new Error('DEMO_PASSWORD_ENTROPY_FORMAT_INVALID:' + spec.key);
    return [spec.key, value];
  }));

  const credentialsFile = required('OPSC_SEED_CREDENTIALS_FILE');
  const resultFile = required('OPSC_SEED_RESULT_FILE');

  const opened = openDatabase(bootstrapConfig);
  const db = opened.db;
  if (opened.engine !== 'postgres' || !opened.postgresRuntimeWired) throw new Error('SELFHOSTED_POSTGRES_ADAPTER_NOT_WIRED');
  assertBootstrapDatabaseRole(db, opened.engine);

  const expectedMigrationCount = readMigrations().length;
  let migrations = count(db, 'schema_migrations');
  if (migrations !== expectedMigrationCount) {
    console.error('SELFHOSTED_SEED_MIGRATION_LEDGER_INCOMPLETE:' + migrations + '/' + expectedMigrationCount +
      ' — apply migrations first (docker compose migrate service or scripts/apply-postgres-migrations.js --apply)');
    process.exit(1);
  }

  const existingState = (() => {
    const counts = {
      organizations: count(db, 'organizations'),
      users: count(db, 'users'),
      memberships: count(db, 'memberships'),
      customers: count(db, 'customers'),
      sites: count(db, 'sites'),
      assets: count(db, 'assets'),
      workOrders: count(db, 'work_orders')
    };
    if (Object.values(counts).every(value => value === 0)) return { state: 'FRESH', counts };
    if (counts.organizations === 1 && counts.users === 4 && counts.memberships === 4 &&
        counts.customers === 1 && counts.sites === 1 && counts.assets === 1 && counts.workOrders === 1) {
      return { state: 'ALREADY_SEEDED', counts };
    }
    throw new Error('SELFHOSTED_SEED_UNEXPECTED_DATABASE_STATE:' + JSON.stringify(counts));
  })();

  if (existingState.state === 'ALREADY_SEEDED') {
    writeJson(resultFile, { status: 'ALREADY_SEEDED_VERIFIED', counts: existingState.counts });
    console.log('SELFHOSTED_SEED_STATUS=ALREADY_SEEDED_VERIFIED');
    return;
  }

  const store = new Store(db, bootstrapConfig);
  const { orgId, userId: adminId } = store.bootstrap({
    orgName: 'OpsCore Self-Hosted Demo (synthetic)',
    email: ACCOUNT_SPECS[0].email,
    password: passwords.ADMIN
  });

  db.exec('BEGIN');
  try {
    // Column lists follow the migrated schema on main: memberships is keyed by
    // (user_id, organization_id), and customers/sites/assets/work_orders all
    // carry updated_at while work_orders requires number and created_by.
    const adminRow = db.prepare('SELECT id FROM users WHERE email=?').get(ACCOUNT_SPECS[0].email);
    const adminUserId = adminRow && adminRow.id;
    if (!adminUserId) throw new Error('SELFHOSTED_SEED_ADMIN_USER_MISSING');
    for (const spec of ACCOUNT_SPECS.slice(1)) {
      const userId = id();
      db.prepare('INSERT INTO users (id,email,password_hash,status,created_at) VALUES (?,?,?,?,?)')
        .run(userId, spec.email, hashPassword(passwords[spec.key]), 'active', now());
      db.prepare('INSERT INTO memberships (user_id,organization_id,role,created_at) VALUES (?,?,?,?)')
        .run(userId, orgId, spec.role, now());
    }
    const customerId = id();
    db.prepare('INSERT INTO customers (id,organization_id,name,external_ref,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
      .run(customerId, orgId, 'Demo Customer (synthetic)', 'DEMO-CUST-001', 'active', now(), now());
    const siteId = id();
    db.prepare('INSERT INTO sites (id,organization_id,customer_id,name,external_ref,created_at,updated_at) VALUES (?,?,?,?,?,?,?)')
      .run(siteId, orgId, customerId, 'Demo Site (synthetic)', 'DEMO-SITE-001', now(), now());
    const assetId = id();
    db.prepare('INSERT INTO assets (id,organization_id,site_id,name,asset_type,external_ref,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)')
      .run(assetId, orgId, siteId, 'Demo Asset (synthetic)', 'network_node', 'DEMO-ASSET-001', 'active', now(), now());
    const workOrderId = id();
    db.prepare('INSERT INTO work_orders (id,organization_id,number,title,status,customer_id,site_id,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(workOrderId, orgId, 'DEMO-WO-001', 'Inspect the synthetic demo network node', 'open', customerId, siteId, adminUserId, now(), now());
    db.exec('COMMIT');
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch (_) {}
    throw error;
  }

  const counts = {
    organizations: count(db, 'organizations'),
    users: count(db, 'users'),
    memberships: count(db, 'memberships'),
    customers: count(db, 'customers'),
    sites: count(db, 'sites'),
    assets: count(db, 'assets'),
    workOrders: count(db, 'work_orders')
  };

  writeJson(credentialsFile, {
    classification: 'SYNTHETIC_DEMO_ONLY',
    warning: 'These accounts access a self-hosted synthetic demo organization. Never use real customer data or reuse these passwords.',
    organizationId: orgId,
    adminUserId: adminId,
    accounts: ACCOUNT_SPECS.map(spec => ({
      role: spec.role,
      label: spec.label,
      email: spec.email,
      password: passwords[spec.key]
    }))
  });
  writeJson(resultFile, { status: 'SEEDED_AND_VERIFIED', counts, organizationId: orgId });
  console.log('SELFHOSTED_SEED_STATUS=SEEDED_AND_VERIFIED');
}

// The signed RLS session context is transaction-scoped and only exists inside an
// explicit request scope; bootstrap binds a per-organisation context before it
// inserts. Without this wrapper a PostgreSQL seed fails with
// DATABASE_SECURITY_CONTEXT_FAILED before writing anything.
async function main() {
  return runWithRequest(() => seedInsideRequest());
}

main().catch(error => {
  console.error('SELFHOSTED_SEED_FAILED:' + (error && error.message || error));
  process.exit(1);
});
