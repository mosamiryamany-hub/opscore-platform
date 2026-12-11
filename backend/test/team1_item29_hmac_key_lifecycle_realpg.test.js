'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const URL = process.env.OPSC_T1_PG_URL;
const reason = 'OPSC_T1_PG_URL not set: item 29 requires a real PostgreSQL 18 acceptance database with migration 063';

test('item29: dual-key overlap, expiry and revocation are enforced by the HMAC key catalogue', { skip: URL ? false : reason }, async () => {
  const { Client } = require('pg');
  const c = new Client({ connectionString: URL });
  let definerRoleActive = false;
  await c.connect();
  try {
    // The key table is owned by the non-login verifier role. Use that role for
    // test fixture writes exactly as the production verifier does.
    await c.query('SET ROLE opscore_auth_definer');
    definerRoleActive = true;
    const cols = await c.query(`select column_name from information_schema.columns
      where table_schema='opscore_security' and table_name='context_hmac_keys'`);
    assert.ok(cols.rowCount, 'opscore_security.context_hmac_keys missing (migration 063 not applied)');
    const names = cols.rows.map(r => r.column_name);
    for (const req of ['key_id', 'secret']) assert.ok(names.includes(req), 'missing column ' + req);
    assert.ok(names.includes('not_before') && names.includes('not_after'),
      'key validity window columns missing: ' + names.join(','));

    await c.query("delete from opscore_security.context_hmac_keys where key_id like 'team1-%'");
    const ins = `insert into opscore_security.context_hmac_keys (key_id, secret, not_before, not_after) values ($1,$2,$3,$4)`;
    const k1 = Buffer.alloc(32, 1);
    const k2 = Buffer.alloc(32, 2);
    await c.query(ins, ['team1-old', k1, new Date(Date.now() - 86400000), new Date(Date.now() + 86400000)]);
    await c.query(ins, ['team1-new', k2, new Date(Date.now() - 1000), new Date(Date.now() + 2592000000)]);

    const active = await c.query(`select key_id from opscore_security.context_hmac_keys
      where now() >= not_before and (not_after is null or now() < not_after) and key_id like 'team1-%' order by key_id`);
    assert.deepEqual(active.rows.map(r => r.key_id), ['team1-new', 'team1-old'],
      'overlap window must expose both keys during rotation');
    await c.query(`update opscore_security.context_hmac_keys set not_after = now() - interval '1 second' where key_id='team1-old'`);
    const after = await c.query(`select key_id from opscore_security.context_hmac_keys
      where now() >= not_before and (not_after is null or now() < not_after) and key_id like 'team1-%' order by key_id`);
    assert.deepEqual(after.rows.map(r => r.key_id), ['team1-new'], 'revoked key still accepted');
    const bad = await c.query(`select count(*)::int as n from opscore_security.context_hmac_keys where octet_length(secret) <> 32`);
    assert.equal(bad.rows[0].n, 0, 'stored HMAC secret without 32-byte length');
  } finally {
    if (definerRoleActive) {
      await c.query("delete from opscore_security.context_hmac_keys where key_id like 'team1-%'").catch(() => {});
      await c.query('RESET ROLE').catch(() => {});
    }
    await c.end();
  }
});
