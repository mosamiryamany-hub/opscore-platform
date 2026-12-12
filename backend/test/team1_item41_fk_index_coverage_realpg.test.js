'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: migration 089 requires PostgreSQL 18 acceptance';

test('item41: every public foreign key has a valid leading-column B-tree index after migration 089', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const client = new Client({ connectionString: URL, statement_timeout: 30000 });
  await client.connect();
  try {
    const { rows } = await client.query(`
      SELECT child.relname AS table_name,
             con.conname AS constraint_name
        FROM pg_catalog.pg_constraint con
        JOIN pg_catalog.pg_class child ON child.oid = con.conrelid
        JOIN pg_catalog.pg_namespace ns ON ns.oid = child.relnamespace
       WHERE con.contype = 'f'
         AND ns.nspname = 'public'
         AND child.relkind IN ('r', 'p')
         AND NOT EXISTS (
           SELECT 1
             FROM pg_catalog.pg_index idx
             JOIN pg_catalog.pg_class index_rel ON index_rel.oid = idx.indexrelid
             JOIN pg_catalog.pg_am am ON am.oid = index_rel.relam
            WHERE idx.indrelid = con.conrelid
              AND idx.indisvalid AND idx.indisready AND idx.indislive
              AND idx.indpred IS NULL AND idx.indexprs IS NULL
              AND am.amname = 'btree'
              AND idx.indnkeyatts >= cardinality(con.conkey)
              AND ARRAY(
              SELECT key.attnum
                FROM unnest(idx.indkey::smallint[]) WITH ORDINALITY AS key(attnum, ordinality)
               WHERE key.ordinality <= cardinality(con.conkey)
               ORDER BY key.ordinality
            ) = con.conkey
         )
       ORDER BY child.relname, con.conname
    `);
    assert.deepEqual(rows, [], 'uncovered public foreign keys remain: ' + JSON.stringify(rows));
  } finally {
    await client.end();
  }
});
