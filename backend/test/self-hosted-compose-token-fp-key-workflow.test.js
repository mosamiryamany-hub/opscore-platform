'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const workflow = fs.readFileSync(
  path.resolve(__dirname, '../../.github/workflows/opscore-ci.yml'),
  'utf8'
);
const compose = fs.readFileSync(
  path.resolve(__dirname, '../docker-compose.self-hosted.yml'),
  'utf8'
);

test('self-hosted CI generates an ephemeral token fingerprint key required by Compose', () => {
  assert.match(
    workflow,
    /printf 'OPSC_TOKEN_FP_KEY=%s\\n' "\$\(openssl rand -hex 32\)"/,
    'each CI run must generate a fresh 32-byte token fingerprint key'
  );
  assert.match(compose, /OPSC_TOKEN_FP_KEY:\s*\$\{OPSC_TOKEN_FP_KEY:\?set OPSC_TOKEN_FP_KEY to 64 hex chars/);
});
