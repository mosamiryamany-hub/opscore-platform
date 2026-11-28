'use strict';
const crypto = require('node:crypto');

function webhookIdempotencyKey(organizationId, deliveryId) {
  const organization = String(organizationId || '');
  const delivery = String(deliveryId || '');
  if (!organization || !/^[0-9a-f-]{36}$/i.test(delivery)) {
    throw new Error('WEBHOOK_IDEMPOTENCY_INPUT_INVALID');
  }
  return crypto.createHash('sha256').update(organization + ':' + delivery).digest('hex');
}

module.exports = { webhookIdempotencyKey };
