'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {openDb}=require('../src/db');
const root=path.resolve(__dirname,'..');
const read=relative=>fs.readFileSync(path.join(root,relative),'utf8');

test('WMS cycle count migrations preserve tenant isolation and FK index coverage',()=>{
 const pg=read('sql/postgres/105_wms_cycle_counts.sql');
 const sqlite=read('sql/sqlite/101_wms_cycle_counts.sql');
 for(const table of ['sc_cycle_counts','sc_cycle_count_lines']){
  assert.match(pg,new RegExp('CREATE TABLE IF NOT EXISTS public\\.'+table));
  assert.match(pg,new RegExp('ALTER TABLE public\\.%I ENABLE ROW LEVEL SECURITY'));
  assert.match(pg,new RegExp('ALTER TABLE public\\.%I FORCE ROW LEVEL SECURITY'));
  assert.match(pg,/opscore_current_tenant\(\)/);
  assert.match(sqlite,new RegExp('CREATE TABLE IF NOT EXISTS '+table));
 }
 for(const index of ['idx_fk_sc_cycle_counts_item_id','idx_fk_sc_cycle_count_lines_item_id','idx_fk_sc_cycle_count_lines_bin_id'])assert.ok(pg.includes(index));
});

test('cycle-count lot/serial migration binds each line to the same tenant and item',()=>{
 const pg=read('sql/postgres/114_cycle_count_lot_serial_detail.sql');
 const sqlite=read('sql/sqlite/110_cycle_count_lot_serial_detail.sql');
 assert.match(pg,/ADD COLUMN IF NOT EXISTS lot_id text/);
 assert.match(pg,/FOREIGN KEY \(organization_id,lot_id\)/);
 assert.ok(pg.includes('sc_cycle_count_lines_lot_fk'));
 assert.ok(pg.includes('SC_CYCLE_COUNT_LINE_LOT_ITEM_MISMATCH'));
 assert.ok(pg.includes('idx_fk_sc_cycle_count_lines_lot_id'));
 assert.ok(sqlite.includes('ALTER TABLE sc_cycle_count_lines ADD COLUMN lot_id TEXT'));
 assert.ok(sqlite.includes('trg_sc_cycle_count_line_parent_insert'));
 assert.ok(sqlite.includes('trg_sc_cycle_count_line_bin_insert'));
 assert.ok(sqlite.includes('trg_sc_cycle_count_line_lot_insert'));
 assert.ok(sqlite.includes('trg_sc_cycle_count_line_lot_update'));
 assert.ok(sqlite.includes('uq_sc_cycle_count_lines_bin_lot'));
});

test('customer support case migrations provide tenant RLS, durable message idempotency and scoped relations',()=>{
 const pg=read('sql/postgres/106_customer_support_cases.sql');
 const sqlite=read('sql/sqlite/102_customer_support_cases.sql');
 for(const table of ['sc_customer_cases','sc_customer_case_messages']){
  assert.ok(pg.includes('CREATE TABLE IF NOT EXISTS public.'+table));
  assert.ok(sqlite.includes('CREATE TABLE IF NOT EXISTS '+table));
 }
 assert.match(pg,/ENABLE ROW LEVEL SECURITY/);
 assert.match(pg,/FORCE ROW LEVEL SECURITY/);
 assert.match(pg,/opscore_current_tenant\(\)/);
 assert.ok(pg.includes('uq_customers_org_id'));
 assert.ok(pg.includes('uq_sites_org_id'));
 assert.ok(pg.includes('uq_work_orders_org_id'));
 assert.ok(pg.includes('uq_sc_customer_case_messages_customer_idem'));
 assert.ok(sqlite.includes('uq_sc_customer_case_messages_customer_idem'));
 assert.ok(pg.includes('UNIQUE(organization_id,id,customer_id)'));
 assert.ok(sqlite.includes('UNIQUE(organization_id,id,customer_id)'));
});

test('SQLite runtime loads new commercial schemas and advances schema version',()=>{
 const db=read('src/db.js');
 const version=read('src/schema-version.js');
 assert.ok(db.includes('101_wms_cycle_counts.sql'));
 assert.ok(db.includes('102_customer_support_cases.sql'));
 assert.ok(db.includes('103_commerce_order_invoice_link.sql'));
 assert.ok(db.includes('104_portal_order_idempotency.sql'));
 assert.ok(db.includes('105_order_packing.sql'));
 assert.ok(db.includes('106_order_pick_confirmation.sql'));
 assert.ok(db.includes('107_order_cancellation_requests.sql'));
 assert.ok(db.includes('108_portal_notification_preferences.sql'));
 assert.ok(db.includes('109_portal_documents.sql'));
 assert.ok(db.includes('110_cycle_count_lot_serial_detail.sql'));
 assert.ok(db.includes('111_invoice_payment_system_actor.sql'));
 assert.ok(db.includes('112_payment_reconciliation_system_actor.sql'));
 assert.ok(db.includes('PRAGMA table_info(sc_cycle_count_lines)'));
 assert.ok(db.includes("migration.replace('ALTER TABLE sc_cycle_count_lines ADD COLUMN lot_id TEXT;"));
 assert.ok(db.includes('function migrate54(db, storedVersion)'));
 assert.ok(db.includes('migrate54(db, storedVersion);'));
 assert.ok(db.includes('function migrate55(db, storedVersion)'));
 assert.ok(db.includes('migrate55(db, storedVersion);'));
 assert.ok(db.includes('function migrate56(db, storedVersion)'));
 assert.ok(db.includes('migrate56(db, storedVersion);'));
 assert.match(version,/CURRENT_SCHEMA_VERSION = 56/);
 assert.match(db,/function migrate52\(db, storedVersion\)/);
 assert.match(db,/function migrate53\(db, storedVersion\)/);
 assert.match(db,/migrate52\(db, storedVersion\);/);
 assert.match(db,/migrate53\(db, storedVersion\);/);
});

test('commerce order invoice foreign key has a full leading-column PostgreSQL index',()=>{
 const pg=read('sql/postgres/107_commerce_order_invoice_link.sql');
 assert.match(pg,/FOREIGN KEY\(organization_id,invoice_id\)/);
 assert.ok(pg.includes('CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_orders_invoice_tenant ON public.sc_customer_orders(organization_id,invoice_id);'));
 assert.ok(pg.includes('CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_customer_orders_invoice_id'));
});

test('PostgreSQL and SQLite permit anonymous reconciliation actors only for Stripe provider runs',()=>{
 const postgres=read('sql/postgres/116_payment_reconciliation_system_actor.sql');
 const sqlite=read('sql/sqlite/112_payment_reconciliation_system_actor.sql');
 assert.match(postgres,/ALTER COLUMN created_by DROP NOT NULL/);
 assert.match(postgres,/CHECK \(created_by IS NOT NULL OR provider='stripe'\)/);
 assert.match(sqlite,/created_by TEXT REFERENCES users\(id\) ON DELETE RESTRICT/);
 assert.match(sqlite,/CHECK\(created_by IS NOT NULL OR provider='stripe'\)/);
 const worker=read('scripts/operational-worker.js');
 assert.match(worker,/userId:\\s*provider\\s*===\\s*'stripe'\\s*\\?\\s*null\\s*:\\s*job\\.created_by/);\n assert.match(worker,/userId:\\s*job\\.created_by\\s*\\|\\|\\s*null,\\s*source:\\s*'operational_worker'/);
 assert.ok(worker.includes('store.reconcileCommercialStripe(reconciliationContext'));
});

test('PostgreSQL and SQLite permit anonymous invoice actors only for Stripe source',()=>{
 const postgres=read('sql/postgres/115_invoice_payment_system_actor.sql');
 const sqlite=read('sql/sqlite/111_invoice_payment_system_actor.sql');
 assert.match(postgres,/ALTER COLUMN actor_user_id DROP NOT NULL/);
 assert.match(postgres,/CHECK \(actor_user_id IS NOT NULL OR source='stripe'\)/);
 assert.match(sqlite,/actor_user_id TEXT REFERENCES users\(id\) ON DELETE RESTRICT/);
 assert.match(sqlite,/CHECK\(actor_user_id IS NOT NULL OR source='stripe'\)/);
});

test('existing SQLite schema 51 upgrades cycle counts, customer cases and invoice actors to schema 56',()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'opscore-sqlite-upgrade-'));
 const database=path.join(directory,'upgrade.sqlite');
 let db;
 try{
  db=openDb(database);
  db.exec('PRAGMA foreign_keys=OFF');
  for(const table of ['sc_customer_case_messages','sc_customer_cases','sc_cycle_count_lines','sc_cycle_counts'])
   db.exec('DROP TABLE IF EXISTS '+table);
  db.exec('PRAGMA user_version=51');
  db.close();
  db=null;

  db=openDb(database);
  const tables=db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(row=>row.name);
  for(const table of ['sc_cycle_counts','sc_cycle_count_lines','sc_customer_cases','sc_customer_case_messages'])
   assert.ok(tables.includes(table),table+' must be restored by forward migrations');
  assert.equal(Number(db.prepare('PRAGMA user_version').get().user_version),56);
  const cycleCountLineColumns=db.prepare('PRAGMA table_info(sc_cycle_count_lines)').all().map(row=>row.name);
  assert.ok(cycleCountLineColumns.includes('lot_id'));

  // Simulate a crash after the DDL transaction committed but before user_version advanced.
  db.exec('PRAGMA user_version=53');
  db.close();
  db=null;
  db=openDb(database);
  assert.equal(Number(db.prepare('PRAGMA user_version').get().user_version),56);
  assert.ok(db.prepare('PRAGMA table_info(sc_cycle_count_lines)').all().some(row=>row.name==='lot_id'));
 }finally{
  if(db)db.close();
  fs.rmSync(directory,{recursive:true,force:true});
 }
});



test('SQLite schema 54 invoice payments upgrade to nullable system actors and preserve existing payment rows',()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'opscore-invoice-system-actor-'));
 const database=path.join(directory,'invoice-actor.sqlite');
 let db;
 try{
  db=openDb(database);
  const {Store}=require('../src/store');
  const store=new Store(db,{storageProvider:'local',sessionTtlHours:24});
  store.bootstrap({orgName:'Payment Actor Upgrade',email:'payment-actor@example.com',password:'Payment-actor-strong-2026'});
  const owner=store.login('payment-actor@example.com','Payment-actor-strong-2026');
  const customer=store.createCustomer(owner,{name:'Migration Buyer'});
  const invoice=store.createInvoice(owner,{customerId:customer.id,currency:'USD',lines:[{description:'Migration fixture',quantity:1,unitPrice:15}]});
  const actorUserId=db.prepare('SELECT id FROM users WHERE email=?').get('payment-actor@example.com').id;
  db.prepare('INSERT INTO invoice_payments(id,organization_id,invoice_id,amount,source,provider_reference,idempotency_key,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
   .run('pay_legacy_actor',owner.organizationId,invoice.id,5,'local_manual',null,'legacy-payment-key',actorUserId,new Date().toISOString());

  // Recreate the pre-55 constraint while retaining a real legacy payment row.
  db.exec('PRAGMA foreign_keys=OFF');
  db.exec('ALTER TABLE invoice_payments RENAME TO invoice_payments_nullable_legacy');
  db.exec(`CREATE TABLE invoice_payments (
   id TEXT PRIMARY KEY,
   organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
   invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
   amount REAL NOT NULL CHECK(amount > 0),
   source TEXT NOT NULL CHECK(source IN ('local_manual','stripe')),
   provider_reference TEXT,
   idempotency_key TEXT,
   actor_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
   created_at TEXT NOT NULL,
   UNIQUE(organization_id,idempotency_key)
  )`);
  db.exec('INSERT INTO invoice_payments SELECT * FROM invoice_payments_nullable_legacy');
  db.exec('DROP TABLE invoice_payments_nullable_legacy');
  db.exec('CREATE INDEX idx_invoice_payments_org_invoice ON invoice_payments(organization_id,invoice_id,created_at)');
  db.exec('PRAGMA user_version=54');
  db.close();
  db=null;

  db=openDb(database);
  const actorColumn=db.prepare('PRAGMA table_info(invoice_payments)').all().find(column=>column.name==='actor_user_id');
  assert.equal(Number(actorColumn.notnull),0,'system/provider actor must be nullable');
  assert.equal(Number(db.prepare('PRAGMA user_version').get().user_version),56);
  const preserved=db.prepare('SELECT amount,source,idempotency_key,actor_user_id FROM invoice_payments WHERE id=?').get('pay_legacy_actor');
  assert.deepEqual({...preserved},{amount:5,source:'local_manual',idempotency_key:'legacy-payment-key',actor_user_id:actorUserId});
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check(invoice_payments)').all(),[]);
  db.prepare('INSERT INTO invoice_payments(id,organization_id,invoice_id,amount,source,provider_reference,idempotency_key,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
   .run('pay_system_actor',owner.organizationId,invoice.id,1,'stripe','pi_migration_system','stripe-migration-event',null,new Date().toISOString());
  assert.throws(()=>db.prepare('INSERT INTO invoice_payments(id,organization_id,invoice_id,amount,source,provider_reference,idempotency_key,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
   .run('pay_invalid_manual_actor',owner.organizationId,invoice.id,1,'local_manual',null,'manual-migration-event',null,new Date().toISOString()),/CHECK constraint failed/);
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_invoice_payments_org_invoice'").get());
  // Simulate a crash after migration DDL committed but before user_version advanced.
  db.exec('PRAGMA user_version=54');
  db.close();
  db=null;
  db=openDb(database);
  assert.equal(Number(db.prepare('PRAGMA user_version').get().user_version),56);
  assert.deepEqual({...db.prepare('SELECT amount,source,idempotency_key,actor_user_id FROM invoice_payments WHERE id=?').get('pay_legacy_actor')}, {...preserved});
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check(invoice_payments)').all(),[]);
 }finally{
  if(db)db.close();
  fs.rmSync(directory,{recursive:true,force:true});
 }
});



test('SQLite schema 55 reconciliation runs upgrade to Stripe system actor without losing prior evidence',()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'opscore-reconciliation-system-actor-'));
 const database=path.join(directory,'reconciliation-actor.sqlite');
 let db;
 try{
  db=openDb(database);
  const {Store}=require('../src/store');
  const store=new Store(db,{storageProvider:'local',sessionTtlHours:24});
  store.bootstrap({orgName:'Reconciliation Actor Upgrade',email:'recon-actor@example.com',password:'Recon-actor-strong-2026'});
  const owner=store.login('recon-actor@example.com','Recon-actor-strong-2026');
  const existing=store.reconcileCommercial(owner,{provider:'local'});
  const prior=db.prepare('SELECT id,provider,created_by,status FROM payment_reconciliation_runs WHERE id=?').get(existing.id);
  assert.equal(prior.provider,'local');
  assert.equal(prior.created_by,owner.userId);

  // Recreate the schema-55 NOT NULL actor constraint with the existing run intact.
  db.exec('PRAGMA foreign_keys=OFF');
  db.exec('ALTER TABLE payment_reconciliation_runs RENAME TO payment_reconciliation_runs_nullable_legacy');
  db.exec(`CREATE TABLE payment_reconciliation_runs (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    provider TEXT NOT NULL CHECK(provider IN ('local','stripe')),
    scope_json TEXT NOT NULL,
    matched_count INTEGER NOT NULL,
    mismatch_count INTEGER NOT NULL,
    unmatched_count INTEGER NOT NULL,
    report_json TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('completed','failed')),
    created_by TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL
  )`);
  db.exec('INSERT INTO payment_reconciliation_runs SELECT * FROM payment_reconciliation_runs_nullable_legacy');
  db.exec('DROP TABLE payment_reconciliation_runs_nullable_legacy');
  db.exec('CREATE INDEX idx_recon_org_created ON payment_reconciliation_runs(organization_id,created_at)');
  db.exec('PRAGMA user_version=55');
  db.close();
  db=null;

  db=openDb(database);
  assert.equal(Number(db.prepare('PRAGMA user_version').get().user_version),56);
  const actorColumn=db.prepare('PRAGMA table_info(payment_reconciliation_runs)').all().find(column=>column.name==='created_by');
  assert.equal(Number(actorColumn.notnull),0);
  assert.deepEqual({...db.prepare('SELECT id,provider,created_by,status FROM payment_reconciliation_runs WHERE id=?').get(existing.id)}, {...prior});
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check(payment_reconciliation_runs)').all(),[]);
  db.prepare('INSERT INTO payment_reconciliation_runs(id,organization_id,provider,scope_json,matched_count,mismatch_count,unmatched_count,report_json,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
   .run('recon_system_actor',owner.organizationId,'stripe','{}',1,0,0,'{}','completed',null,new Date().toISOString());
  assert.throws(()=>db.prepare('INSERT INTO payment_reconciliation_runs(id,organization_id,provider,scope_json,matched_count,mismatch_count,unmatched_count,report_json,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
   .run('recon_invalid_local_actor',owner.organizationId,'local','{}',0,0,0,'{}','completed',null,new Date().toISOString()),/CHECK constraint failed/);
  assert.ok(db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='idx_recon_org_created'").get());
 }finally{
  if(db)db.close();
  fs.rmSync(directory,{recursive:true,force:true});
 }
});



test('SQLite repairs partially applied Stripe actor guards even when schema version is current',()=>{
 const directory=fs.mkdtempSync(path.join(os.tmpdir(),'opscore-partial-system-actor-'));
 const database=path.join(directory,'partial-actor.sqlite');
 let db;
 try{
  db=openDb(database);
  const {Store}=require('../src/store');
  const store=new Store(db,{storageProvider:'local',sessionTtlHours:24});
  store.bootstrap({orgName:'Partial Actor Guard Repair',email:'partial-actor@example.com',password:'Partial-actor-strong-2026'});
  const owner=store.login('partial-actor@example.com','Partial-actor-strong-2026');
  const customer=store.createCustomer(owner,{name:'Partial Guard Buyer'});
  const invoice=store.createInvoice(owner,{customerId:customer.id,currency:'USD',lines:[{description:'Partial guard invoice',quantity:1,unitPrice:9}]});
  db.prepare('INSERT INTO invoice_payments(id,organization_id,invoice_id,amount,source,provider_reference,idempotency_key,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
   .run('pay_partial_guard',owner.organizationId,invoice.id,2,'local_manual',null,'partial-guard-payment',owner.userId,new Date().toISOString());
  const run=store.reconcileCommercial(owner,{provider:'local'});
  const priorRun=db.prepare('SELECT id,provider,created_by,status FROM payment_reconciliation_runs WHERE id=?').get(run.id);

  // Simulate an interrupted/partially applied prior migration: nullable actor,
  // but the Stripe-only CHECK constraint is missing while user_version says 56.
  db.exec('PRAGMA foreign_keys=OFF');
  db.exec('ALTER TABLE invoice_payments RENAME TO invoice_payments_guardless_legacy');
  db.exec(`CREATE TABLE invoice_payments (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
    amount REAL NOT NULL CHECK(amount > 0),
    source TEXT NOT NULL CHECK(source IN ('local_manual','stripe')),
    provider_reference TEXT,
    idempotency_key TEXT,
    actor_user_id TEXT REFERENCES users(id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL,
    UNIQUE(organization_id,idempotency_key)
  )`);
  db.exec('INSERT INTO invoice_payments SELECT * FROM invoice_payments_guardless_legacy');
  db.exec('DROP TABLE invoice_payments_guardless_legacy');

  db.exec('ALTER TABLE payment_reconciliation_runs RENAME TO payment_reconciliation_runs_guardless_legacy');
  db.exec(`CREATE TABLE payment_reconciliation_runs (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    provider TEXT NOT NULL CHECK(provider IN ('local','stripe')),
    scope_json TEXT NOT NULL,
    matched_count INTEGER NOT NULL,
    mismatch_count INTEGER NOT NULL,
    unmatched_count INTEGER NOT NULL,
    report_json TEXT NOT NULL,
    status TEXT NOT NULL CHECK(status IN ('completed','failed')),
    created_by TEXT REFERENCES users(id) ON DELETE RESTRICT,
    created_at TEXT NOT NULL
  )`);
  db.exec('INSERT INTO payment_reconciliation_runs SELECT * FROM payment_reconciliation_runs_guardless_legacy');
  db.exec('DROP TABLE payment_reconciliation_runs_guardless_legacy');
  db.exec('PRAGMA user_version=56');
  db.close();
  db=null;

  db=openDb(database);
  assert.equal(Number(db.prepare('PRAGMA user_version').get().user_version),56);
  const paymentSql=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='invoice_payments'").get().sql.replace(/\s+/g,' ').toLowerCase();
  const runSql=db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='payment_reconciliation_runs'").get().sql.replace(/\s+/g,' ').toLowerCase();
  assert.ok(paymentSql.includes("check(actor_user_id is not null or source='stripe')"));
  assert.ok(runSql.includes("check(created_by is not null or provider='stripe')"));
  assert.deepEqual({...db.prepare('SELECT amount,source,actor_user_id FROM invoice_payments WHERE id=?').get('pay_partial_guard')},{amount:2,source:'local_manual',actor_user_id:owner.userId});
  assert.deepEqual({...db.prepare('SELECT id,provider,created_by,status FROM payment_reconciliation_runs WHERE id=?').get(run.id)}, {...priorRun});
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  assert.throws(()=>db.prepare('INSERT INTO invoice_payments(id,organization_id,invoice_id,amount,source,provider_reference,idempotency_key,actor_user_id,created_at) VALUES (?,?,?,?,?,?,?,?,?)')
   .run('pay_partial_invalid',owner.organizationId,invoice.id,1,'local_manual',null,'partial-invalid-payment',null,new Date().toISOString()),/CHECK constraint failed/);
  assert.throws(()=>db.prepare('INSERT INTO payment_reconciliation_runs(id,organization_id,provider,scope_json,matched_count,mismatch_count,unmatched_count,report_json,status,created_by,created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)')
   .run('recon_partial_invalid',owner.organizationId,'local','{}',0,0,0,'{}','completed',null,new Date().toISOString()),/CHECK constraint failed/);
 }finally{
  if(db)db.close();
  fs.rmSync(directory,{recursive:true,force:true});
 }
});

test('commerce invoice link migration preserves one-to-one tenant relation',()=>{
 const pg=read('sql/postgres/107_commerce_order_invoice_link.sql');
 const sqlite=read('sql/sqlite/103_commerce_order_invoice_link.sql');
 assert.match(pg,/FOREIGN KEY\(organization_id,invoice_id\)/);
 assert.match(pg,/FOREIGN KEY\(organization_id,invoice_id\)/);
 assert.ok(pg.includes('uq_sc_customer_orders_invoice_id'));
 assert.ok(sqlite.includes('ALTER TABLE sc_customer_orders ADD COLUMN invoice_id TEXT'));
 assert.ok(sqlite.includes('uq_sc_customer_orders_invoice_id'));
});

test('portal order idempotency migration adds a tenant/customer unique key',()=>{
 const pg=read('sql/postgres/108_portal_order_idempotency.sql');
 const sqlite=read('sql/sqlite/104_portal_order_idempotency.sql');
 assert.ok(pg.includes('portal_idempotency_key'));
 assert.ok(pg.includes('portal_request_sha256'));
 assert.ok(pg.includes('uq_sc_customer_orders_portal_idem'));
 assert.ok(sqlite.includes('uq_sc_customer_orders_portal_idem'));
});

test('order packing migration applies tenant RLS and package-line indexes',()=>{
 const pg=read('sql/postgres/109_order_packing.sql');
 const sqlite=read('sql/sqlite/105_order_packing.sql');
 for(const table of ['sc_customer_order_packages','sc_customer_order_package_lines']){
  assert.ok(pg.includes('CREATE TABLE IF NOT EXISTS public.'+table));
  assert.ok(sqlite.includes('CREATE TABLE IF NOT EXISTS '+table));
 }
 assert.match(pg,/ENABLE ROW LEVEL SECURITY/);
 assert.match(pg,/FORCE ROW LEVEL SECURITY/);
 assert.ok(pg.includes('idx_fk_sc_customer_order_package_lines_line'));
 assert.ok(pg.includes('idx_fk_sc_customer_order_packages_created_by'));
 assert.ok(sqlite.includes('idx_fk_sc_customer_order_package_lines_line'));
});

test('order pick confirmation migration is tenant-isolated and indexed by reservation',()=>{
 const pg=read('sql/postgres/110_order_pick_confirmation.sql');
 const sqlite=read('sql/sqlite/106_order_pick_confirmation.sql');
 for(const table of ['sc_customer_order_pick_batches','sc_customer_order_picks']){
  assert.ok(pg.includes('CREATE TABLE IF NOT EXISTS public.'+table));
  assert.ok(sqlite.includes('CREATE TABLE IF NOT EXISTS '+table));
 }
 assert.match(pg,/ENABLE ROW LEVEL SECURITY/);
 assert.match(pg,/FORCE ROW LEVEL SECURITY/);
 assert.ok(pg.includes('idx_fk_sc_customer_order_picks_reservation'));
 assert.ok(sqlite.includes('idx_sc_customer_order_picks_reservation'));
});

test('order cancellation request migration enforces tenant and customer scope',()=>{
 const pg=read('sql/postgres/111_order_cancellation_requests.sql');
 const sqlite=read('sql/sqlite/107_order_cancellation_requests.sql');
 assert.ok(pg.includes('UNIQUE(organization_id,order_id,idempotency_key)'));
 assert.ok(sqlite.includes('UNIQUE(organization_id,order_id,idempotency_key)'));
 assert.ok(pg.includes('uq_sc_customer_order_cancel_open'));
 assert.ok(sqlite.includes('uq_sc_customer_order_cancel_open'));
 assert.match(pg,/ENABLE ROW LEVEL SECURITY/);
 assert.match(pg,/FORCE ROW LEVEL SECURITY/);
 assert.ok(pg.includes('FOREIGN KEY(organization_id,customer_id)'));
});

test('portal notification preferences migration is tenant-isolated',()=>{
 const pg=read('sql/postgres/112_portal_notification_preferences.sql');
 const sqlite=read('sql/sqlite/108_portal_notification_preferences.sql');
 assert.ok(pg.includes('PRIMARY KEY(organization_id,customer_id)'));
 assert.ok(sqlite.includes('PRIMARY KEY(organization_id,customer_id)'));
 assert.match(pg,/ENABLE ROW LEVEL SECURITY/);
 assert.match(pg,/FORCE ROW LEVEL SECURITY/);
 assert.ok(pg.includes('marketing_opt_in'));
});

test('portal document migration enforces customer ownership and tenant RLS',()=>{
 const pg=read('sql/postgres/113_portal_documents.sql');
 const sqlite=read('sql/sqlite/109_portal_documents.sql');
 assert.ok(pg.includes('UNIQUE(organization_id,customer_id,idempotency_key)'));
 assert.ok(sqlite.includes('UNIQUE(organization_id,customer_id,idempotency_key)'));
 assert.match(pg,/ENABLE ROW LEVEL SECURITY/);
 assert.match(pg,/FORCE ROW LEVEL SECURITY/);
 assert.ok(pg.includes('sha256'));
 assert.ok(sqlite.includes('storage_key'));
});
