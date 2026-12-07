'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('self-hosted local acceptance generates a fresh 256-bit token fingerprint key', () => {
  const script = fs.readFileSync(
    path.resolve(__dirname, '../../tests/self-hosted-local-acceptance.sh'),
    'utf8'
  );
  assert.match(
    script,
    /set_env OPSC_TOKEN_FP_KEY "\$\(openssl rand -hex 32\)"/,
    'the disposable local acceptance env must receive a fresh 64-hex-character key'
  );
  assert.match(script, /chmod 600 \.env\.self-hosted/, 'the generated env file must remain owner-only');
});
