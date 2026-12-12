'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: migration 088 requires PostgreSQL 18 acceptance';

test('item41: all four financial amount columns are NUMERIC after migration 088', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const client = new Client({ connectionString: URL, statement_timeout: 30000 });
  await client.connect();
  try {
    const { rows } = await client.query(`
      SELECT c.table_name, c.column_name, c.data_type
        FROM information_schema.columns c
       WHERE c.table_schema = 'public'
         AND (c.table_name, c.column_name) IN (
           ('estimate_lines', 'unit_price'),
           ('invoice_lines', 'unit_price'),
           ('invoices', 'amount_paid'),
           ('operational_financial_settings', 'labor_cost_per_hour')
         )
       ORDER BY c.table_name, c.column_name
    `);
    assert.equal(rows.length, 4, 'all four expected financial columns must exist');
    assert.deepEqual(rows.map((row) => row.data_type), ['numeric', 'numeric', 'numeric', 'numeric']);

    const exact = await client.query(`
      SELECT (0.1::numeric + 0.2::numeric = 0.3::numeric) AS exact_decimal,
             (1.234567890123456789::numeric)::text AS preserved_precision
    `);
    assert.equal(exact.rows[0].exact_decimal, true);
    assert.equal(exact.rows[0].preserved_precision, '1.234567890123456789');
  } finally {
    await client.end();
  }
});
