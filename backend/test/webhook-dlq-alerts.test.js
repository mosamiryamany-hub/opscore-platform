'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateHealth, exitCodeFor } = require('../scripts/webhook-dlq-alerts');

test('healthy traffic raises nothing', () => {
  const r = evaluateHealth({ delivered: 500, failed: 5, dlqBacklog: 0, expiredLeases: 0 });
  assert.equal(r.status, 'ok');
  assert.equal(r.alerts.length, 0);
  assert.equal(exitCodeFor(r.status), 0);
});

test('small samples never page on failure rate', () => {
  const r = evaluateHealth({ delivered: 1, failed: 2, dlqBacklog: 0, expiredLeases: 0 });
  assert.equal(r.status, 'ok');
  assert.equal(r.alerts[0].code, 'INSUFFICIENT_SAMPLES');
});

test('failure rate crosses warn then critical thresholds', () => {
  const warn = evaluateHealth({ delivered: 100, failed: 12, dlqBacklog: 0, expiredLeases: 0 });
  assert.equal(warn.status, 'warn');
  assert.equal(warn.failureRatePct, 10.71);
  const crit = evaluateHealth({ delivered: 100, failed: 40, dlqBacklog: 0, expiredLeases: 0 });
  assert.equal(crit.status, 'critical');
  assert.equal(exitCodeFor(crit.status), 3);
});

test('dlq backlog and expired leases escalate independently', () => {
  const backlog = evaluateHealth({ delivered: 100, failed: 0, dlqBacklog: 130, expiredLeases: 0 });
  assert.equal(backlog.status, 'critical');
  assert.ok(backlog.alerts.some((a) => a.code === 'DLQ_BACKLOG_CRITICAL'));
  const leases = evaluateHealth({ delivered: 100, failed: 0, dlqBacklog: 0, expiredLeases: 4 });
  assert.equal(leases.status, 'warn');
  assert.ok(leases.alerts.some((a) => a.code === 'EXPIRED_LEASES_PRESENT'));
});

test('invalid counters fail closed', () => {
  assert.throws(() => evaluateHealth({ delivered: -1, failed: 0, dlqBacklog: 0, expiredLeases: 0 }), /WEBHOOK_ALERTS_INPUT_INVALID/);
  assert.throws(() => evaluateHealth({}), /WEBHOOK_ALERTS_INPUT_INVALID/);
});
