'use strict';
/** Item 17 — transaction-scoped GUC proof + frozen inventory of session-scoped set_config. */
const test = require('node:test');
const assert = require('node:assert/strict');
const D = process.env.OPSCORE_POOL_TEST_DATABASE_URL || process.env.DATABASE_URL || '';

test('item17: SET LOCAL tenant context cannot survive COMMIT or ROLLBACK', async (t) => {
  if (!D) { t.skip('live PG required'); return; }
  const { Client } = require('pg'); const c = new Client({ connectionString: D }); await c.connect();
  try {
    await c.query('BEGIN');
    await c.query("SELECT set_config('app.tenant_id','org-alpha',true)");
    assert.equal((await c.query("SELECT current_setting('app.tenant_id',true) AS v")).rows[0].v, 'org-alpha');
    await c.query('COMMIT');
    assert.equal((await c.query("SELECT coalesce(current_setting('app.tenant_id',true),'') AS v")).rows[0].v, '');
    await c.query('BEGIN');
    await c.query("SELECT set_config('app.tenant_id','org-beta',true)");
    await c.query('ROLLBACK');
    assert.equal((await c.query("SELECT coalesce(current_setting('app.tenant_id',true),'') AS v")).rows[0].v, '');
    console.log('item17: SET LOCAL proven transaction-scoped across COMMIT and ROLLBACK');
  } finally { await c.end(); }
});

test('item17: session-scoped set_config(...,false) inventory is frozen', () => {
  const { execSync } = require('node:child_process'); const path = require('node:path');
  const root = path.join(__dirname, '..', 'src');
  let out = ''; try { out = execSync(`grep -rn "set_config([^)]*,false)" --include=*.js ${root} || true`, { encoding: 'utf8' }); } catch {}
  const n = out.split('\n').filter(Boolean).length;
  assert.ok(n <= 6, `session-scoped set_config sites grew: ${n} > 6`);
  console.log(`item17: frozen inventory holds (${n} <= 6)`);
});
