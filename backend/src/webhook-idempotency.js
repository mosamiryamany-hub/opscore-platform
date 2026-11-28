'use strict';
const crypto = require('node:crypto');

function webhookIdempotencyKey(organizationId, deliveryId) {
  const organization = String(organizationId || '');
  const delivery = String(deliveryId || '');
  const safeIdentifier = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
  if (!safeIdentifier.test(organization) || !safeIdentifier.test(delivery)) {
    throw new Error('WEBHOOK_IDEMPOTENCY_INPUT_INVALID');
  }
  return crypto.createHash('sha256').update(JSON.stringify([organization, delivery])).digest('hex');
}

module.exports = { webhookIdempotencyKey };
