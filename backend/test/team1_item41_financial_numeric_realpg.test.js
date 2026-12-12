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

    // Exercise the actual float8 -> unscaled NUMERIC cast used by migration
    // 088 against representative legacy values, including NULL and negatives.
    await client.query('CREATE TEMP TABLE team1_item41_legacy_amounts (amount double precision)');
    await client.query('INSERT INTO team1_item41_legacy_amounts(amount) VALUES ($1), ($2), (NULL), ($3)',
      [0.1, 1.23456789, -42.125]);
    await client.query('ALTER TABLE team1_item41_legacy_amounts ALTER COLUMN amount TYPE numeric USING amount::numeric');
    const converted = await client.query('SELECT amount::text AS amount FROM team1_item41_legacy_amounts ORDER BY amount NULLS LAST');
    const convertedValues = converted.rows.map(row => row.amount).sort((a, b) => {
      if (a === null) return 1;
      if (b === null) return -1;
      return Number(a) - Number(b);
    });
    assert.deepEqual(convertedValues, ['-42.125', '0.1', '1.23456789', null]);

    // The migration preflight's rejection predicate must identify non-finite
    // legacy float values rather than silently converting them to NUMERIC.
    await client.query('CREATE TEMP TABLE team1_item41_nonfinite (amount double precision)');
    await client.query("INSERT INTO team1_item41_nonfinite VALUES ('NaN'::double precision), ('Infinity'::double precision)");
    const nonFinite = await client.query("SELECT count(*)::int AS count FROM team1_item41_nonfinite WHERE amount::text IN ('NaN', 'Infinity', '-Infinity')");
    assert.equal(nonFinite.rows[0].count, 2);
  } finally {
    await client.end();
  }
});
