'use strict';

const { Pool } = require('pg');
const crypto = require('node:crypto');

function disposableDatabaseName(raw) {
  const url = new URL(raw);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) {
    throw new Error('SUPPLY_CHAIN_PARENT_GATE_DATABASE_PROTOCOL_INVALID');
  }
  if (url.hostname.toLowerCase().includes('-pooler')) {
    throw new Error('SUPPLY_CHAIN_PARENT_GATE_REQUIRES_DIRECT_CONNECTION');
  }
  const name = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
  if (!/(?:test|testing|ci|acceptance|scratch|disposable)/i.test(name)) {
    throw new Error('SUPPLY_CHAIN_PARENT_GATE_DATABASE_NOT_DISPOSABLE');
  }
  return name;
}

function expectParentViolation(error, expectedMessage, label) {
  if (!error || error.code !== '23514' || !String(error.message || '').includes(expectedMessage)) {
    throw new Error(label + ':EXPECTED_' + expectedMessage + ':OBSERVED_' +
      String(error && (error.code + ':' + error.message) || 'NO_ERROR'));
  }
}

async function main() {
  const raw = String(
    process.env.OPSC_TENANT_CONTEXT_OWNER_URL ||
    process.env.OPSC_MIGRATION_DATABASE_URL ||
    process.env.OPSC_PG_TEST_URL ||
    ''
  ).trim();
  if (!raw) throw new Error('SUPPLY_CHAIN_PARENT_GATE_DATABASE_URL_REQUIRED');
  const database = disposableDatabaseName(raw);

  const pool = new Pool({
    connectionString: raw,
    max: 1,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
    idle_in_transaction_session_timeout: 15000,
    application_name: 'opscore-supply-chain-parent-integrity-gate'
  });

  const client = await pool.connect();
  const suffix = crypto.randomUUID().replace(/-/g, '');
  const org = 'sc_parent_org_' + suffix;
  const user = 'sc_parent_user_' + suffix;
  const warehouseA = 'sc_parent_wh_a_' + suffix;
  const warehouseB = 'sc_parent_wh_b_' + suffix;
  const binA = 'sc_parent_bin_a_' + suffix;
  const binB = 'sc_parent_bin_b_' + suffix;
  const itemA = 'sc_parent_item_a_' + suffix;
  const itemB = 'sc_parent_item_b_' + suffix;
  const supplier = 'sc_parent_supplier_' + suffix;
  const lotA = 'sc_parent_lot_a_' + suffix;
  const outcomes = [];

  try {
    const identity = (await client.query(
      `SELECT current_database() AS database, current_user AS role,
              r.rolsuper AS superuser, r.rolbypassrls AS bypass_rls
         FROM pg_catalog.pg_roles r WHERE r.rolname = current_user`
    )).rows[0];
    if (!identity || identity.database !== database || !identity.rolbypassrls) {
      throw new Error('SUPPLY_CHAIN_PARENT_GATE_REQUIRES_RLS_BYPASS_OWNER');
    }

    const requiredTriggers = [
      'trg_sc_item_lots_parent_integrity',
      'trg_sc_stock_reservations_parent_integrity',
      'trg_sc_inventory_ledger_parent_integrity'
    ];
    const installed = (await client.query(
      `SELECT tgname FROM pg_catalog.pg_trigger
        WHERE NOT tgisinternal
          AND tgrelid IN (
            'public.sc_item_lots'::regclass,
            'public.sc_stock_reservations'::regclass,
            'public.sc_inventory_ledger'::regclass
          )`
    )).rows.map(row => row.tgname);
    for (const trigger of requiredTriggers) {
      if (!installed.includes(trigger)) throw new Error('SUPPLY_CHAIN_PARENT_TRIGGER_MISSING:' + trigger);
    }

    await client.query(
      'INSERT INTO public.organizations(id,name,created_at) VALUES($1,$2,now())',
      [org, 'Supply-chain parent-integrity acceptance']
    );
    await client.query(
      'INSERT INTO public.users(id,email,password_hash,status,created_at) VALUES($1,$2,$3,$4,now())',
      [user, user + '@acceptance.invalid', 'acceptance-only-not-a-login-hash', 'active']
    );
    await client.query(
      `INSERT INTO public.sc_warehouses(id,organization_id,warehouse_code,name,created_by,created_at,updated_at)
       VALUES($1,$3,$4,$4,$5,now(),now()),($2,$3,$6,$6,$5,now(),now())`,
      [warehouseA, warehouseB, org, 'WH-A-' + suffix, user, 'WH-B-' + suffix]
    );
    await client.query(
      `INSERT INTO public.sc_bins(id,organization_id,warehouse_id,bin_code,created_at)
       VALUES($1,$3,$4,$5,now()),($2,$3,$6,$7,now())`,
      [binA, binB, org, warehouseA, 'BIN-A-' + suffix, warehouseB, 'BIN-B-' + suffix]
    );
    await client.query(
      `INSERT INTO public.sc_items(id,organization_id,sku,name,item_type,created_by,created_at,updated_at)
       VALUES($1,$3,$4,$4,'material',$5,now(),now()),($2,$3,$6,$6,'material',$5,now(),now())`,
      [itemA, itemB, org, 'SKU-A-' + suffix, user, 'SKU-B-' + suffix]
    );
    await client.query(
      `INSERT INTO public.sc_suppliers(id,organization_id,supplier_code,name,created_by,created_at,updated_at)
       VALUES($1,$2,$3,$3,$4,now(),now())`,
      [supplier, org, 'SUP-' + suffix, user]
    );
    await client.query(
      `INSERT INTO public.sc_item_lots(id,organization_id,item_id,supplier_id,lot_code)
       VALUES($1,$2,$3,$4,$5)`,
      [lotA, org, itemA, supplier, 'LOT-' + suffix]
    );
    outcomes.push({ id: 'valid-lot-item-supplier', status: 'PASS' });

    async function mustReject(label, sql, values, expectedMessage) {
      let observed = null;
      try {
        await client.query(sql, values);
      } catch (error) {
        observed = error;
      }
      expectParentViolation(observed, expectedMessage, label);
      outcomes.push({ id: label, status: 'PASS', sqlstate: observed.code });
    }

    await mustReject(
      'reservation-bin-must-belong-to-selected-warehouse',
      `INSERT INTO public.sc_stock_reservations
       (id,organization_id,item_id,warehouse_id,bin_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id)
       VALUES($1,$2,$3,$4,$5,1,'acceptance',$6,$7,$8)`,
      ['res-wrong-bin-' + suffix, org, itemA, warehouseB, binA,
        'ref-wrong-bin-' + suffix, 'idem-wrong-bin-' + suffix, user],
      'SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH'
    );
    await mustReject(
      'reservation-lot-must-belong-to-selected-item',
      `INSERT INTO public.sc_stock_reservations
       (id,organization_id,item_id,warehouse_id,bin_id,lot_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id)
       VALUES($1,$2,$3,$4,$5,$6,1,'acceptance',$7,$8,$9)`,
      ['res-wrong-lot-' + suffix, org, itemB, warehouseA, binA, lotA,
        'ref-wrong-lot-' + suffix, 'idem-wrong-lot-' + suffix, user],
      'SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH'
    );

    const validReservation = 'res-valid-' + suffix;
    await client.query(
      `INSERT INTO public.sc_stock_reservations
       (id,organization_id,item_id,warehouse_id,bin_id,lot_id,quantity,reference_type,reference_id,idempotency_key,actor_user_id)
       VALUES($1,$2,$3,$4,$5,$6,1,'acceptance',$7,$8,$9)`,
      [validReservation, org, itemA, warehouseA, binA, lotA,
        'ref-valid-' + suffix, 'idem-valid-' + suffix, user]
    );
    outcomes.push({ id: 'valid-reservation-parent-references', status: 'PASS' });

    let updateError = null;
    try {
      await client.query(
        'UPDATE public.sc_stock_reservations SET item_id=$1 WHERE id=$2 AND organization_id=$3',
        [itemB, validReservation, org]
      );
    } catch (error) {
      updateError = error;
    }
    expectParentViolation(
      updateError,
      'SC_STOCK_RESERVATION_TENANT_REFERENCE_MISMATCH',
      'reservation-update-must-preserve-lot-item-parent'
    );
    outcomes.push({ id: 'reservation-update-must-preserve-lot-item-parent', status: 'PASS', sqlstate: updateError.code });

    await mustReject(
      'ledger-bin-must-belong-to-selected-warehouse',
      `INSERT INTO public.sc_inventory_ledger
       (id,organization_id,item_id,warehouse_id,bin_id,entry_type,quantity_delta,balance_after,idempotency_key,actor_user_id)
       VALUES($1,$2,$3,$4,$5,'receipt',1,1,$6,$7)`,
      ['ledger-wrong-bin-' + suffix, org, itemA, warehouseB, binA,
        'idem-ledger-bin-' + suffix, user],
      'SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH'
    );
    await mustReject(
      'ledger-lot-must-belong-to-selected-item',
      `INSERT INTO public.sc_inventory_ledger
       (id,organization_id,item_id,warehouse_id,bin_id,lot_id,entry_type,quantity_delta,balance_after,idempotency_key,actor_user_id)
       VALUES($1,$2,$3,$4,$5,$6,'receipt',1,1,$7,$8)`,
      ['ledger-wrong-lot-' + suffix, org, itemB, warehouseA, binA, lotA,
        'idem-ledger-lot-' + suffix, user],
      'SC_INVENTORY_LEDGER_TENANT_REFERENCE_MISMATCH'
    );

    await client.query(
      `INSERT INTO public.sc_inventory_ledger
       (id,organization_id,item_id,warehouse_id,bin_id,lot_id,entry_type,quantity_delta,balance_after,idempotency_key,actor_user_id)
       VALUES($1,$2,$3,$4,$5,$6,'receipt',1,1,$7,$8)`,
      ['ledger-valid-' + suffix, org, itemA, warehouseA, binA, lotA,
        'idem-ledger-valid-' + suffix, user]
    );
    outcomes.push({ id: 'valid-ledger-parent-references', status: 'PASS' });

    const badRows = (await client.query(
      `SELECT
         (SELECT count(*)::int FROM public.sc_stock_reservations
           WHERE organization_id=$1 AND
             ((bin_id=$2 AND warehouse_id=$3) OR (lot_id=$4 AND item_id=$5))) AS bad_reservations,
         (SELECT count(*)::int FROM public.sc_inventory_ledger
           WHERE organization_id=$1 AND
             ((bin_id=$2 AND warehouse_id=$3) OR (lot_id=$4 AND item_id=$5))) AS bad_ledger`,
      [org, binA, warehouseB, lotA, itemB]
    )).rows[0];
    if (badRows.bad_reservations !== 0 || badRows.bad_ledger !== 0) {
      throw new Error('SUPPLY_CHAIN_PARENT_GATE_BAD_ROWS_REMAIN');
    }

    process.stdout.write(JSON.stringify({
      schemaVersion: 'opscore.supply-chain-parent-integrity-postgres.v1',
      status: 'PASS',
      database: identity.database,
      role: identity.role,
      checks: outcomes
    }, null, 2) + '\n');
  } finally {
    let cleanupError = null;
    try {
      await client.query("ALTER TABLE public.sc_inventory_ledger DISABLE TRIGGER opscore_inventory_ledger_no_mutation");
      try {
        await client.query('DELETE FROM public.sc_inventory_ledger WHERE organization_id=$1', [org]);
      } finally {
        await client.query("ALTER TABLE public.sc_inventory_ledger ENABLE TRIGGER opscore_inventory_ledger_no_mutation");
      }
      await client.query('DELETE FROM public.sc_stock_reservations WHERE organization_id=$1', [org]);
      await client.query('DELETE FROM public.sc_item_lots WHERE organization_id=$1', [org]);
      await client.query('DELETE FROM public.organizations WHERE id=$1', [org]);
      await client.query('DELETE FROM public.users WHERE id=$1', [user]);

      const residue = (await client.query(
        `SELECT
           (SELECT count(*)::int FROM public.organizations WHERE id=$1) AS organizations,
           (SELECT count(*)::int FROM public.users WHERE id=$2) AS users,
           (SELECT count(*)::int FROM public.sc_warehouses WHERE organization_id=$1) AS warehouses,
           (SELECT count(*)::int FROM public.sc_bins WHERE organization_id=$1) AS bins,
           (SELECT count(*)::int FROM public.sc_items WHERE organization_id=$1) AS items,
           (SELECT count(*)::int FROM public.sc_suppliers WHERE organization_id=$1) AS suppliers,
           (SELECT count(*)::int FROM public.sc_item_lots WHERE organization_id=$1) AS lots,
           (SELECT count(*)::int FROM public.sc_stock_reservations WHERE organization_id=$1) AS reservations,
           (SELECT count(*)::int FROM public.sc_inventory_ledger WHERE organization_id=$1) AS ledger`,
        [org, user]
      )).rows[0];
      if (Object.values(residue).some(value => Number(value) !== 0)) {
        throw new Error('SUPPLY_CHAIN_PARENT_GATE_CLEANUP_RESIDUE:' + JSON.stringify(residue));
      }
    } catch (error) {
      cleanupError = error;
    }
    client.release();
    await pool.end();
    if (cleanupError) throw cleanupError;
  }
}

main().catch(error => {
  process.stderr.write(String(error && error.stack || error) + '\n');
  process.exitCode = 1;
});
