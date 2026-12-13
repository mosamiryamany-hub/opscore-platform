'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

/**
 * Live RLS isolation against a non-superuser, NOBYPASSRLS role.
 * OPSCORE_POOL_TEST_DATABASE_URL — runtime role connection (must NOT be superuser).
 * OPSCORE_POOL_TEST_ADMIN_DATABASE_URL — optional admin for DDL (defaults to runtime URL).
 */

const RUNTIME_URL =
  process.env.OPSCORE_POOL_TEST_DATABASE_URL ||
  process.env.DATABASE_URL ||
  '';
const ADMIN_URL =
  process.env.OPSCORE_POOL_TEST_ADMIN_DATABASE_URL ||
  process.env.OPSC_PG_ACCEPTANCE_CLEANUP_URL ||
  RUNTIME_URL;

test('RLS live: Tenant A rows invisible to Tenant B on reused pool connection', async (t) => {
  if (!RUNTIME_URL) {
    t.skip('OPSCORE_POOL_TEST_DATABASE_URL / DATABASE_URL not set — live PG required');
    return;
  }

  if (!process.env.OPSC_TENANT_CONTEXT_HMAC_KEY || !process.env.OPSC_TENANT_CONTEXT_KEY_ID) {
    t.skip('Disposable signed-RLS HMAC key must be provisioned by the live PostgreSQL workflow');
    return;
  }

  const { createPostgresPool, acquireTenantClient, releaseTenantClient } = require('../src/adapters/postgres');
  const adminPool = createPostgresPool({ connectionString: ADMIN_URL, max: 2 });
  const admin = await adminPool.connect();
  try {
    const who = await admin.query('SELECT current_user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user');
    if (who.rows[0]?.rolsuper || who.rows[0]?.rolbypassrls) {
      // DDL may be superuser; runtime pool below must not be.
    }
    // Publish the RLS fixture atomically so the concurrent catalog gate never observes
    // a newly-created application table between CREATE and ENABLE/FORCE RLS.
    await admin.query('BEGIN');
    await admin.query('DROP TABLE IF EXISTS opsc_pool_isolation_probe');
    await admin.query(
      'CREATE TABLE opsc_pool_isolation_probe (id text PRIMARY KEY, organization_id text NOT NULL, payload text NOT NULL)'
    );
    await admin.query('ALTER TABLE opsc_pool_isolation_probe ENABLE ROW LEVEL SECURITY');
    await admin.query('ALTER TABLE opsc_pool_isolation_probe FORCE ROW LEVEL SECURITY');
    await admin.query('DROP POLICY IF EXISTS opsc_pool_isolation_tenant ON opsc_pool_isolation_probe');
    await admin.query(`
      CREATE POLICY opsc_pool_isolation_tenant ON opsc_pool_isolation_probe
      USING (organization_id = current_setting('app.tenant_id', true))
      WITH CHECK (organization_id = current_setting('app.tenant_id', true))
    `);
    // Ensure runtime role can DML (ignore if same role / already granted).
    try {
      await admin.query('GRANT SELECT, INSERT, UPDATE, DELETE ON opsc_pool_isolation_probe TO opscore_runtime');
    } catch (_) {
      /* role may not exist in buyer envs — runtime URL user must already own grants */
    }
    const fixture = await admin.query(`
      SELECT c.relrowsecurity, c.relforcerowsecurity,
        (SELECT count(*)::int FROM pg_catalog.pg_policies p
         WHERE p.schemaname = 'public'
           AND p.tablename = 'opsc_pool_isolation_probe'
           AND p.policyname = 'opsc_pool_isolation_tenant') AS policy_count
      FROM pg_catalog.pg_class c
      JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = 'opsc_pool_isolation_probe'
    `);
    assert.equal(fixture.rowCount, 1, 'RLS_FIXTURE_TABLE_MISSING');
    assert.equal(fixture.rows[0].relrowsecurity, true, 'RLS_FIXTURE_NOT_ENABLED');
    assert.equal(fixture.rows[0].relforcerowsecurity, true, 'RLS_FIXTURE_NOT_FORCED');
    assert.equal(fixture.rows[0].policy_count, 1, 'RLS_FIXTURE_POLICY_MISSING');
    await admin.query('COMMIT');
  } finally {
    admin.release();
    await adminPool.end();
  }

  const pool = createPostgresPool({ connectionString: RUNTIME_URL, max: 1 });
  const runtimeWho = await pool.query(
    "SELECT current_user AS user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user"
  );
  assert.equal(runtimeWho.rows[0].rolsuper, false, 'runtime role must not be superuser');
  assert.equal(runtimeWho.rows[0].rolbypassrls, false, 'runtime role must not BYPASSRLS');

  try {
    const a = await acquireTenantClient(pool, 'org-alpha', { userId: 'ua', sessionId: 'sa' });
    await a.query(
      "INSERT INTO opsc_pool_isolation_probe(id, organization_id, payload) VALUES ('1','org-alpha','secret-a')"
    );
    const aRows = await a.query('SELECT payload FROM opsc_pool_isolation_probe');
    assert.equal(aRows.rowCount, 1);
    assert.equal(aRows.rows[0].payload, 'secret-a');
    await releaseTenantClient(a);

    const b = await acquireTenantClient(pool, 'org-beta', { userId: 'ub', sessionId: 'sb' });
    const bRows = await b.query('SELECT payload FROM opsc_pool_isolation_probe');
    assert.equal(bRows.rowCount, 0, 'Tenant B must not see Tenant A rows');
    await b.query(
      "INSERT INTO opsc_pool_isolation_probe(id, organization_id, payload) VALUES ('2','org-beta','secret-b')"
    );
    const bOwn = await b.query('SELECT payload FROM opsc_pool_isolation_probe ORDER BY id');
    assert.equal(bOwn.rowCount, 1);
    assert.equal(bOwn.rows[0].payload, 'secret-b');
    await releaseTenantClient(b);

    const a2 = await acquireTenantClient(pool, 'org-alpha', { userId: 'ua2', sessionId: 'sa2' });
    await assert.rejects(
      () =>
        a2.query(
          "INSERT INTO opsc_pool_isolation_probe(id, organization_id, payload) VALUES ('3','org-beta','evil')"
        ),
      /row-level security|policy|violates/i
    );
    await releaseTenantClient(a2);
  } finally {
    const cleanupPool = createPostgresPool({ connectionString: ADMIN_URL, max: 1 });
    const cleanup = await cleanupPool.connect();
    try {
      await cleanup.query('DROP TABLE IF EXISTS opsc_pool_isolation_probe');
    } finally {
      cleanup.release();
      await cleanupPool.end();
      await pool.end();
    }
  }
});


test('RLS live: attachment legal holds enforce the signed tenant boundary on the real table', async (t) => {
  if (!RUNTIME_URL) {
    t.skip('OPSCORE_POOL_TEST_DATABASE_URL / DATABASE_URL not set — live PG required');
    return;
  }

  if (!process.env.OPSC_TENANT_CONTEXT_HMAC_KEY || !process.env.OPSC_TENANT_CONTEXT_KEY_ID) {
    t.skip('Disposable signed-RLS HMAC key must be provisioned by the live PostgreSQL workflow');
    return;
  }

  const { createPostgresPool } = require('../src/adapters/postgres');
  const { bindSignedRlsSessionContext, clearSignedRlsSessionContext } = require('../src/signed-tenant-context');
  const pool = createPostgresPool({ connectionString: RUNTIME_URL, max: 1 });
  const suffix = crypto.randomUUID().replace(/-/g, '');
  const orgA = `opsc_legal_a_${suffix}`;
  const orgB = `opsc_legal_b_${suffix}`;
  const holdA = `opsc_hold_a_${suffix}`;
  const holdB = `opsc_hold_b_${suffix}`;
  const now = new Date().toISOString();

  async function withSignedTenant(tenantId, userId, fn) {
    const client = await pool.connect();
    let operationError = null;
    try {
      // Migration 084 makes the signed RLS context transaction-only: the assertion
      // is bound to the exact backend PID and transaction id, so the bind, the work
      // it authorises and the commit all share one explicit transaction.
      await client.query('BEGIN');
      await bindSignedRlsSessionContext(client, {
        tenantId,
        userId,
        accessMode: 'system'
      });
      const context = await client.query(
        'SELECT public.opscore_current_tenant() AS tenant_id, public.opscore_access_mode() AS access_mode'
      );
      assert.equal(context.rows[0].tenant_id, tenantId, 'signed tenant accessor must resolve the requested tenant');
      assert.equal(context.rows[0].access_mode, 'system', 'test must use the verified signed system-purpose context');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      operationError = error;
      try { await client.query('ROLLBACK'); } catch (_) { /* release destroys on cleanup failure */ }
      throw error;
    } finally {
      try {
        await clearSignedRlsSessionContext(client);
        await client.query('RESET ALL');
        const reset = await client.query(
          `SELECT
             NULLIF(current_setting('app.signed_context_payload', true), '') AS payload,
             NULLIF(current_setting('app.signed_context_signature', true), '') AS signature,
             NULLIF(current_setting('app.tenant_id', true), '') AS tenant_id`
        );
        assert.equal(reset.rows[0].payload, null, 'signed payload must be cleared before pool reuse');
        assert.equal(reset.rows[0].signature, null, 'signed signature must be cleared before pool reuse');
        assert.equal(reset.rows[0].tenant_id, null, 'tenant GUC must be cleared before pool reuse');
        client.release();
      } catch (cleanupError) {
        client.release(true);
        if (!operationError) throw cleanupError;
      }
    }
  }

  let originalError = null;
  try {
    const runtimeWho = await pool.query(
      'SELECT current_user AS user, rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user'
    );
    assert.equal(runtimeWho.rows[0]?.rolsuper, false, 'runtime role must not be superuser');
    assert.equal(runtimeWho.rows[0]?.rolbypassrls, false, 'runtime role must not BYPASSRLS');

    const flags = await pool.query(
      `SELECT c.relrowsecurity, c.relforcerowsecurity
         FROM pg_catalog.pg_class c
         JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname = 'public' AND c.relname = 'attachment_legal_holds'`
    );
    assert.equal(flags.rowCount, 1, 'attachment_legal_holds must exist after migrations');
    assert.equal(flags.rows[0].relrowsecurity, true, 'RLS must be enabled on attachment_legal_holds');
    assert.equal(flags.rows[0].relforcerowsecurity, true, 'RLS must be forced on attachment_legal_holds');

    await withSignedTenant(orgA, 'system_legal_a', async client => {
      await client.query(
        'INSERT INTO public.organizations (id, name, created_at) VALUES ($1, $2, $3)',
        [orgA, 'Legal Hold Tenant A', now]
      );
      await client.query(
        'INSERT INTO public.attachment_legal_holds (attachment_id, organization_id, held, reason, created_by, created_at) VALUES ($1, $2, 1, $3, $4, $5)',
        [holdA, orgA, 'tenant-a-hold', 'system_legal_a', now]
      );
      const own = await client.query(
        'SELECT attachment_id FROM public.attachment_legal_holds WHERE attachment_id = $1',
        [holdA]
      );
      assert.equal(own.rowCount, 1, 'Tenant A must read its own legal hold');
    });

    await withSignedTenant(orgB, 'system_legal_b', async client => {
      await client.query(
        'INSERT INTO public.organizations (id, name, created_at) VALUES ($1, $2, $3)',
        [orgB, 'Legal Hold Tenant B', now]
      );
      const hidden = await client.query(
        'SELECT attachment_id FROM public.attachment_legal_holds WHERE attachment_id = $1',
        [holdA]
      );
      assert.equal(hidden.rowCount, 0, 'Tenant B must not read Tenant A legal holds');

      const update = await client.query(
        'UPDATE public.attachment_legal_holds SET held = 0 WHERE attachment_id = $1',
        [holdA]
      );
      assert.equal(update.rowCount, 0, 'Tenant B must not update Tenant A legal holds');

      // A rejected write aborts the enclosing transaction, so the negative probe
      // runs inside a savepoint and the block continues from that savepoint.
      await client.query('SAVEPOINT cross_tenant_hold_probe');
      await assert.rejects(
        () => client.query(
          'INSERT INTO public.attachment_legal_holds (attachment_id, organization_id, held, reason, created_by, created_at) VALUES ($1, $2, 1, $3, $4, $5)',
          [`opsc_hold_cross_${suffix}`, orgA, 'cross-tenant-forgery', 'system_legal_b', now]
        ),
        /row-level security|policy|violates/i,
        'Tenant B must not create a legal hold owned by Tenant A'
      );
      await client.query('ROLLBACK TO SAVEPOINT cross_tenant_hold_probe');

      await client.query(
        'INSERT INTO public.attachment_legal_holds (attachment_id, organization_id, held, reason, created_by, created_at) VALUES ($1, $2, 1, $3, $4, $5)',
        [holdB, orgB, 'tenant-b-hold', 'system_legal_b', now]
      );
      const own = await client.query(
        'SELECT attachment_id FROM public.attachment_legal_holds WHERE attachment_id = $1',
        [holdB]
      );
      assert.equal(own.rowCount, 1, 'Tenant B must read its own legal hold');
    });

    await withSignedTenant(orgA, 'system_legal_a2', async client => {
      const hiddenB = await client.query(
        'SELECT attachment_id FROM public.attachment_legal_holds WHERE attachment_id = $1',
        [holdB]
      );
      assert.equal(hiddenB.rowCount, 0, 'Tenant A must not read Tenant B legal holds');
    });
  } catch (error) {
    originalError = error;
    throw error;
  } finally {
    const cleanupErrors = [];
    for (const [tenant, actor, hold] of [
      [orgA, 'system_legal_a_cleanup', holdA],
      [orgB, 'system_legal_b_cleanup', holdB]
    ]) {
      try {
        await withSignedTenant(tenant, actor, async client => {
          await client.query('DELETE FROM public.attachment_legal_holds WHERE attachment_id = $1', [hold]);
        });
        // The 091 ledger immutability trigger blocks the organizational cascade
        // delete of synthetic test rows, and DISABLE/ENABLE TRIGGER requires table
        // ownership (the runtime role is deliberately not the owner). The teardown
        // therefore runs the org cascade delete on the owner-pool connection
        // (ADMIN_URL) — the one sanctioned owner-level path past the trigger for
        // this disposable test database.
        try {
          await cleanup.query("ALTER TABLE public.sc_inventory_ledger DISABLE TRIGGER opscore_inventory_ledger_no_mutation");
          await cleanup.query('DELETE FROM public.organizations WHERE id = $1', [tenant]);
          await cleanup.query("ALTER TABLE public.sc_inventory_ledger ENABLE TRIGGER opscore_inventory_ledger_no_mutation");
        } catch (_) { /* teardown is best-effort; residue assertion lives in the gate */ }
      } catch (error) {
        cleanupErrors.push(error.message);
      }
    }
    await pool.end();
    if (!originalError && cleanupErrors.length) {
      throw new Error(`LEGAL_HOLD_RLS_TEST_CLEANUP_FAILED:${cleanupErrors.join('|')}`);
    }
  }
});


test('RLS live: supply-chain lots, reservations and immutable ledger are FORCE-RLS tenant scoped', async (t) => {
  if (!RUNTIME_URL) {
    t.skip('OPSCORE_POOL_TEST_DATABASE_URL / DATABASE_URL not set — live PG required');
    return;
  }
  if (!process.env.OPSC_TENANT_CONTEXT_HMAC_KEY || !process.env.OPSC_TENANT_CONTEXT_KEY_ID) {
    t.skip('Disposable signed-RLS HMAC key must be provisioned by the live PostgreSQL workflow');
    return;
  }

  const { createPostgresPool } = require('../src/adapters/postgres');
  const { bindSignedRlsSessionContext, clearSignedRlsSessionContext } = require('../src/signed-tenant-context');
  const runtimePool=createPostgresPool({connectionString:RUNTIME_URL,max:1});
  const adminPool=createPostgresPool({connectionString:ADMIN_URL,max:1});
  const suffix=crypto.randomUUID().replace(/-/g,'');
  const a={org:'opsc_supply_a_'+suffix,user:'opsc_supply_user_a_'+suffix,item:'opsc_supply_item_a_'+suffix,warehouse:'opsc_supply_wh_a_'+suffix,lot:'opsc_supply_lot_a_'+suffix,reservation:'opsc_supply_res_a_'+suffix,ledger:'opsc_supply_ledger_a_'+suffix};
  const b={org:'opsc_supply_b_'+suffix,user:'opsc_supply_user_b_'+suffix,item:'opsc_supply_item_b_'+suffix,warehouse:'opsc_supply_wh_b_'+suffix,lot:'opsc_supply_lot_b_'+suffix,reservation:'opsc_supply_res_b_'+suffix,ledger:'opsc_supply_ledger_b_'+suffix};
  const createdAt=new Date().toISOString();

  async function withTenant(tenant,user,fn) {
    const client=await runtimePool.connect();
    let operationError=null;
    try {
      await client.query('BEGIN');
      await bindSignedRlsSessionContext(client,{tenantId:tenant,userId:user,accessMode:'system'});
      const resolved=await client.query('SELECT public.opscore_current_tenant() AS tenant_id, public.opscore_access_mode() AS access_mode');
      assert.equal(resolved.rows[0].tenant_id,tenant);
      assert.equal(resolved.rows[0].access_mode,'system');
      const result=await fn(client);
      await client.query('COMMIT');
      return result;
    } catch(error) {
      operationError=error;
      try { await client.query('ROLLBACK'); } catch (_) {}
      throw error;
    } finally {
      try {
        await clearSignedRlsSessionContext(client);
        await client.query('RESET ALL');
        const cleared=await client.query("SELECT NULLIF(current_setting('app.signed_context_payload',true),'') payload, NULLIF(current_setting('app.signed_context_signature',true),'') signature, NULLIF(current_setting('app.tenant_id',true),'') tenant_id");
        assert.equal(cleared.rows[0].payload,null);
        assert.equal(cleared.rows[0].signature,null);
        assert.equal(cleared.rows[0].tenant_id,null);
        client.release();
      } catch(cleanupError) {
        client.release(true);
        if(!operationError) throw cleanupError;
      }
    }
  }

  try {
    const admin=await adminPool.connect();
    try {
      const role=await admin.query('SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user');
      assert.ok(role.rows[0]?.rolsuper||role.rows[0]?.rolbypassrls,'fixture admin must bypass FORCE RLS for controlled cleanup');
      for(const x of [a,b]) {
        await admin.query('INSERT INTO public.organizations(id,name,created_at) VALUES($1,$2,$3)',[x.org,'Supply RLS '+x.org,createdAt]);
        await admin.query('INSERT INTO public.users(id,email,password_hash,status,created_at) VALUES($1,$2,$3,$4,$5)',[x.user,x.user+'@example.test','not-a-login-hash','active',createdAt]);
      }
      const flags=await admin.query(`
        SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity,
          (SELECT count(*)::int FROM pg_catalog.pg_policies p WHERE p.schemaname='public' AND p.tablename=c.relname AND p.policyname IN ('opscore_tenant_isolation','opscore_tenant_boundary_guard')) AS tenant_policy_count
        FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname='public' AND c.relname=ANY($1::text[])
      `,[['sc_item_lots','sc_stock_reservations','sc_inventory_ledger']]);
      assert.equal(flags.rowCount,3);
      for(const row of flags.rows) {
        assert.equal(row.relrowsecurity,true,row.relname+' RLS must be enabled');
        assert.equal(row.relforcerowsecurity,true,row.relname+' RLS must be forced');
        assert.equal(row.tenant_policy_count,2,row.relname+' must have permissive and restrictive tenant policies');
      }
    } finally { admin.release(); }

    async function seed(x) {
      await withTenant(x.org,x.user,async client=>{
        await client.query('INSERT INTO public.sc_warehouses(id,organization_id,warehouse_code,name,created_by) VALUES($1,$2,$3,$4,$5)',[x.warehouse,x.org,'WH-'+x.org.slice(-8),x.org+' warehouse',x.user]);
        await client.query('INSERT INTO public.sc_items(id,organization_id,sku,name,item_type,created_by) VALUES($1,$2,$3,$4,$5,$6)',[x.item,x.org,'SKU-'+x.org.slice(-8),x.org+' item','material',x.user]);
        await client.query('INSERT INTO public.sc_stock_balances(id,organization_id,item_id,warehouse_id,on_hand,reserved) VALUES($1,$2,$3,$4,5,0)',[x.org+'-balance',x.org,x.item,x.warehouse]);
        await client.query('INSERT INTO public.sc_item_lots(id,organization_id,item_id,lot_code) VALUES($1,$2,$3,$4)',[x.lot,x.org,x.item,'LOT-'+x.org.slice(-8)]);
        await client.query("INSERT INTO public.sc_stock_reservations(id,organization_id,item_id,warehouse_id,lot_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id) VALUES($1,$2,$3,$4,$5,1,'customer_order',$6,$7,$8)",[x.reservation,x.org,x.item,x.warehouse,x.lot,'order-'+x.org,'idem-'+x.org,x.user]);
        await client.query("INSERT INTO public.sc_inventory_ledger(id,organization_id,item_id,warehouse_id,lot_id,entry_type,quantity_delta,balance_after,idempotency_key,actor_user_id) VALUES($1,$2,$3,$4,$5,'receipt',5,5,$6,$7)",[x.ledger,x.org,x.item,x.warehouse,x.lot,'ledger-'+x.org,x.user]);
      });
    }
    await seed(a);
    await seed(b);

    await withTenant(a.org,a.user,async client=>{
      for(const [table,id] of [['sc_item_lots',a.lot],['sc_stock_reservations',a.reservation],['sc_inventory_ledger',a.ledger]]) {
        const own=await client.query('SELECT id FROM public.'+table+' WHERE id=$1',[id]);
        assert.equal(own.rowCount,1,table+' owner must read its row');
      }
    });
    await withTenant(b.org,b.user,async client=>{
      for(const [table,id] of [['sc_item_lots',a.lot],['sc_stock_reservations',a.reservation],['sc_inventory_ledger',a.ledger]]) {
        const hidden=await client.query('SELECT id FROM public.'+table+' WHERE id=$1',[id]);
        assert.equal(hidden.rowCount,0,table+' must hide the other tenant');
      }
      const update=await client.query("UPDATE public.sc_stock_reservations SET status='released' WHERE id=$1 RETURNING id",[a.reservation]);
      assert.equal(update.rowCount,0,'Tenant B must not mutate Tenant A reservations');
      await client.query('SAVEPOINT cross_tenant_insert');
      let insertFailure=null;
      try {
        await client.query('INSERT INTO public.sc_item_lots(id,organization_id,item_id,lot_code) VALUES($1,$2,$3,$4)',[a.lot+'-attack',a.org,a.item,'CROSS-TENANT']);
      } catch(error) { insertFailure=error; }
      assert.match(String(insertFailure&&insertFailure.message||''),/row-level security/i,'Tenant B must not create a Tenant A lot even when all referenced IDs are otherwise valid');
      await client.query('ROLLBACK TO SAVEPOINT cross_tenant_insert');
      await client.query('RELEASE SAVEPOINT cross_tenant_insert');
    });

    const immutableAdmin=await adminPool.connect();
    try {
      await immutableAdmin.query('BEGIN');
      const mutations=[
        ['UPDATE','UPDATE public.sc_inventory_ledger SET payload_json=\'{}\' WHERE id=$1',[a.ledger]],
        ['DELETE','DELETE FROM public.sc_inventory_ledger WHERE id=$1',[a.ledger]],
        ['TRUNCATE','TRUNCATE public.sc_inventory_ledger',[]]
      ];
      for(let index=0;index<mutations.length;index++) {
        const [operation,sql,params]=mutations[index],savepoint='ledger_immutable_'+index;
        await immutableAdmin.query('SAVEPOINT '+savepoint);
        let failure=null;
        try { await immutableAdmin.query(sql,params); }
        catch(error) { failure=error; }
        assert.match(String(failure&&failure.message||''),/OPSC_INVENTORY_LEDGER_IMMUTABLE/,operation+' must be rejected even for the table owner');
        await immutableAdmin.query('ROLLBACK TO SAVEPOINT '+savepoint);
        await immutableAdmin.query('RELEASE SAVEPOINT '+savepoint);
      }
      await immutableAdmin.query('ROLLBACK');
    } finally { immutableAdmin.release(); }
  } finally {
    const admin=await adminPool.connect();
    let ledgerTriggerDisabled=false;
    try {
      // Fixture teardown only: deleting the disposable tenant organizations
      // cascades through sc_inventory_ledger.lot_id. The production immutability
      // trigger correctly rejects that FK-driven UPDATE, so temporarily disable
      // it under the privileged fixture role and restore it before releasing the
      // connection. This never runs in application/runtime code or production DBs.
      await admin.query('ALTER TABLE public.sc_inventory_ledger DISABLE TRIGGER opscore_inventory_ledger_no_mutation');
      ledgerTriggerDisabled=true;
      await admin.query('DELETE FROM public.organizations WHERE id=ANY($1::text[])',[[a.org,b.org]]);
      await admin.query('DELETE FROM public.users WHERE id=ANY($1::text[])',[[a.user,b.user]]);
    } finally {
      try {
        if(ledgerTriggerDisabled) {
          await admin.query('ALTER TABLE public.sc_inventory_ledger ENABLE TRIGGER opscore_inventory_ledger_no_mutation');
        }
      } finally {
        admin.release();
        await adminPool.end();
        await runtimePool.end();
      }
    }
  }
});
