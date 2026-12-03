'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const SQL_DIR = path.join(__dirname, '../sql/postgres');

test('#21 migration set enables RLS and defines tenant policies for core tables', () => {
  const files = fs.readdirSync(SQL_DIR).filter((f) => f.endsWith('.sql')).sort();
  const text = files.map((f) => fs.readFileSync(path.join(SQL_DIR, f), 'utf8')).join('\n');
  assert.match(text, /ENABLE\s+ROW\s+LEVEL\s+SECURITY/i);
  assert.match(text, /FORCE\s+ROW\s+LEVEL\s+SECURITY/i, 'FORCE RLS must appear for owner-bypass closure on sensitive sets');
  assert.match(text, /current_setting\('app\.tenant_id'/i);
  assert.match(text, /CREATE\s+POLICY/i);
  assert.match(text, /work_orders/i);
  assert.match(text, /memberships/i);
});
