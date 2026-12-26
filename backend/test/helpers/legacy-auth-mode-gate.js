'use strict';
const assert = require('node:assert/strict');
const LEGACY_AUTH_MODES = ['local', 'email_otp', 'oidc', 'hybrid', 'google', 'sso'];
function assertLegacyModesResolveToLocal(security) {
  const original = process.env.AUTH_MODE;
  try {
    for (const mode of LEGACY_AUTH_MODES) {
      process.env.AUTH_MODE = mode;
      assert.equal(security.authProviderGate(), 'local', mode);
    }
  } finally {
    if (original === undefined) delete process.env.AUTH_MODE;
    else process.env.AUTH_MODE = original;
  }
}
module.exports = { assertLegacyModesResolveToLocal, LEGACY_AUTH_MODES };
