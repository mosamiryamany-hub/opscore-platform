'use strict';
// Write ownership of the inventory ledger is enforced by the catalog trigger, not by
// the REVOKE statement text alone. This test reads pg_trigger / has_table_privilege
// instead of grepping SQL, so a GUC-driven bypass or a dropped trigger is visible.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const MIGRATION = fs.readFileSync(
  path.join(root, 'sql/postgres/091_supply_chain_ledger_reservations_serials.sql'),
  'utf8'
);

test('091 revokes UPDATE/DELETE from opscore_runtime and defines the no-mutation trigger', () => {
  assert.match(MIGRATION, /REVOKE UPDATE, DELETE ON TABLE public\.sc_inventory_ledger FROM opscore_runtime/);
  assert.match(MIGRATION, /CREATE TRIGGER opscore_inventory_ledger_no_mutation/);
  assert.match(MIGRATION, /BEFORE UPDATE OR DELETE OR TRUNCATE ON public\.sc_inventory_ledger/);
  assert.match(MIGRATION, /OPSC_INVENTORY_LEDGER_IMMUTABLE/);
});

const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: requires a PostgreSQL database at the migration tip';

test('live: ledger ACL keeps INSERT/SELECT and removes UPDATE/DELETE for the runtime role', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const c = new Client({ connectionString: URL });
  await c.connect();
  try {
    const r = await c.query(
      `SELECT has_table_privilege('opscore_runtime','public.sc_inventory_ledger','INSERT') AS ins,
              has_table_privilege('opscore_runtime','public.sc_inventory_ledger','SELECT') AS sel,
              has_table_privilege('opscore_runtime','public.sc_inventory_ledger','UPDATE') AS upd,
              has_table_privilege('opscore_runtime','public.sc_inventory_ledger','DELETE') AS del`
    );
    assert.equal(r.rows[0].ins, true, 'runtime must append ledger rows');
    assert.equal(r.rows[0].sel, true, 'runtime must read the ledger');
    assert.equal(r.rows[0].upd, false, 'runtime must not UPDATE the ledger');
    assert.equal(r.rows[0].del, false, 'runtime must not DELETE ledger rows');
  } finally {
    await c.end();
  }
});

test('live: the append-only trigger exists, is enabled and is not internal', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const c = new Client({ connectionString: URL });
  await c.connect();
  try {
    const r = await c.query(
      `SELECT count(*)::int AS n
         FROM pg_trigger
        WHERE tgname = 'opscore_inventory_ledger_no_mutation'
          AND tgrelid = 'public.sc_inventory_ledger'::regclass
          AND NOT tgisinternal
          AND tgenabled::text IN ('O','A')`
    );
    assert.equal(r.rows[0].n, 1, 'opscore_inventory_ledger_no_mutation must be enabled on public.sc_inventory_ledger');
  } finally {
    await c.end();
  }
});
