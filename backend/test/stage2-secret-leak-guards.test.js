'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('#31/#32 source must not log HMAC keys or backup secrets in plain patterns', () => {
  const roots = [
    path.join(__dirname, '../src'),
    path.join(__dirname, '../scripts')
  ];
  const offenders = [];
  function walk(dir) {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full);
      else if (/\.js$/.test(e.name)) {
        const t = fs.readFileSync(full, 'utf8');
        // Flag obvious secret dumps
        if (/console\.(log|info|debug|error)\([^)]*OPSC_TENANT_CONTEXT_HMAC_KEY/.test(t)) offenders.push(full);
        if (/console\.(log|info|debug)\([^)]*APPLICATION_KEY[^_ID]/.test(t)) offenders.push(full);
        if (/JSON\.stringify\(\s*process\.env\s*\)/.test(t)) offenders.push(path.relative(path.join(__dirname, '..'), full));
      }
    }
  }
  roots.forEach(walk);
  assert.deepEqual(offenders, [], 'secret leak patterns: ' + offenders.join(', '));
});
