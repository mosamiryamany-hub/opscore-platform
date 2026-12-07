'use strict';
/** Item 17 — transaction-scoped GUC proof + frozen inventory of session-scoped set_config. */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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

/** Match set_config(..., false) without invoking a shell. */
function inventorySessionScopedSetConfig(rootDir) {
  const re = /set_config\s*\([^)]*,\s*false\s*\)/;
  const hits = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === 'node_modules' || ent.name === '.git') continue;
        walk(full);
      } else if (ent.isFile() && ent.name.endsWith('.js')) {
        const text = fs.readFileSync(full, 'utf8');
        for (const line of text.split('\n')) {
          if (re.test(line)) hits.push(path.relative(rootDir, full));
        }
      }
    }
  }
  walk(rootDir);
  return hits;
}

test('item17: session-scoped set_config(...,false) inventory is frozen', () => {
  const root = path.join(__dirname, '..', 'src');
  const hits = inventorySessionScopedSetConfig(root);
  const n = hits.length;
  assert.ok(n <= 6, `session-scoped set_config sites grew: ${n} > 6 (${hits.join(', ')})`);
  console.log(`item17: frozen inventory holds (${n} <= 6)`);
});
