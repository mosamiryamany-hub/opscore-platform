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

test('#31/#32 value-based canary redaction covers signing and backup key strings', () => {
  const previous = {
    OPSC_TENANT_CONTEXT_HMAC_KEY: process.env.OPSC_TENANT_CONTEXT_HMAC_KEY,
    OPSC_BACKUP_ENCRYPTION_KEY: process.env.OPSC_BACKUP_ENCRYPTION_KEY,
    OPSC_TENANT_CONTEXT_KEY_JSON: process.env.OPSC_TENANT_CONTEXT_KEY_JSON
  };
  const crypto = require('node:crypto');
  const hmac = crypto.randomBytes(32).toString('hex');
  const backup = crypto.randomBytes(32).toString('base64');
  const keyJson = JSON.stringify({ key_id: 'synthetic-test-key', secret: hmac });
  try {
    process.env.OPSC_TENANT_CONTEXT_HMAC_KEY = hmac;
    process.env.OPSC_BACKUP_ENCRYPTION_KEY = backup;
    process.env.OPSC_TENANT_CONTEXT_KEY_JSON = keyJson;
    const { safeLogPayload, safeError } = require('../src/egress-guard');
    const { redactSensitive, redactString } = require('../src/observability');
    const surfaces = [
      JSON.stringify(safeLogPayload({ detail: 'hmac=' + hmac, nested: { error: 'backup=' + backup, config: keyJson } })),
      JSON.stringify(redactSensitive(new Error('synthetic error ' + hmac + ' / ' + backup))),
      redactString('synthetic error ' + keyJson),
      JSON.stringify(safeError(new Error('synthetic error ' + hmac + ' / ' + backup)))
    ];
    for (const value of surfaces) {
      assert.equal(value.includes(hmac), false);
      assert.equal(value.includes(backup), false);
      assert.equal(value.includes(keyJson), false);
    }
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test('#31/#32 canary acceptance script and CI artifact upload remain wired', () => {
  assert.ok(fs.existsSync(path.join(__dirname, '..', 'scripts', 'secret-canary-acceptance.js')));
  const scanner = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'secret-canary-acceptance.js'), 'utf8');
  assert.match(scanner, /ARTIFACT_SCAN_INCOMPLETE/);
  assert.match(scanner, /ZIP_DIRECTORY_SCAN_FAILED/);
  assert.match(scanner, /ZIP_ENTRY_SCAN_FAILED/);
  assert.match(scanner, /FILE_TOO_LARGE_TO_SCAN/);
  const workflow = fs.readFileSync(path.join(__dirname, '..', '..', '.github', 'workflows', 'digital-twin-postgres-live.yml'), 'utf8');
  assert.match(workflow, /secret-canary-acceptance\.js/);
  assert.match(workflow, /secret-canary-evidence-/);
});
