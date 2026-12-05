'use strict';

const SECRET_ENV_NAME = /(?:PASSWORD|PASSWD|SECRET|TOKEN|API[_-]?KEY|PRIVATE[_-]?KEY|HMAC[_-]?KEY|ENCRYPTION[_-]?KEY|SIGNING[_-]?KEY|KEY[_-]?JSON|CREDENTIAL|DATABASE_URL|DSN)/i;

function redactKnownSecretValues(value, env = process.env) {
  let output = String(value);
  const secrets = new Set();
  for (const [name, raw] of Object.entries(env || {})) {
    if (!SECRET_ENV_NAME.test(name) || raw === undefined || raw === null) continue;
    const secret = String(raw);
    if (secret.length >= 8) secrets.add(secret);
  }
  for (const secret of secrets) output = output.split(secret).join('[REDACTED_SECRET_VALUE]');
  return output;
}

module.exports = { redactKnownSecretValues, SECRET_ENV_NAME };
