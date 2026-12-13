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
    'the disposable local acceptance env must receive a fresh 64-hex-character token fingerprint key'
  );
  assert.match(
    script,
    /set_env OPSC_TENANT_CONTEXT_HMAC_KEY "\$\(openssl rand -hex 32\)"/,
    'the disposable local acceptance env must receive a separate signed tenant-context key'
  );
  assert.match(
    script,
    /set_env OPSC_TENANT_CONTEXT_KEY_ID "ci-self-hosted-acceptance"/,
    'the disposable local acceptance env must provide a tenant-context key ID'
  );
  assert.match(script, /set_env OPSC_PRODUCTION_HOLD false/, 'only the disposable acceptance app may open the traffic hold');
  assert.match(script, /chmod 600 \.env\.self-hosted/, 'the generated env file must remain owner-only');
});
