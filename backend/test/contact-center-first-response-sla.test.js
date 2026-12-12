'use strict';
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'ai-contact-center.js'), 'utf8');
const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateFirstResponseSla, firstResponseSlaPolicy } = require('../src/ai-contact-center');

const start = '2026-12-12T10:00:00.000Z';
const env = { OPSC_CONTACT_CENTER_FIRST_RESPONSE_SLA_MINUTES_JSON: JSON.stringify({ urgent: 2, high: 5 }) };

test('first response query excludes human messages created before the current handoff', () => {
  assert.equal((source.match(/m\\.created_at>=h\\.created_at/g) || []).length, 2);
});

test('first response SLA is priority-aware and reports remaining time without inventing a response', () => {
  const result = calculateFirstResponseSla({ priority: 'high', createdAt: start }, env, Date.parse('2026-12-12T10:03:00.000Z'));
  assert.equal(result.state, 'within_target');
  assert.equal(result.policyMinutes, 5);
  assert.equal(result.elapsedSeconds, 180);
  assert.equal(result.remainingSeconds, 120);
  assert.equal(result.firstHumanResponseAt, null);
});

test('first human response meets the target at the exact deadline', () => {
  const result = calculateFirstResponseSla({ priority: 'urgent', createdAt: start, firstHumanResponseAt: '2026-12-12T10:02:00.000Z' }, env);
  assert.equal(result.state, 'met');
  assert.equal(result.elapsedSeconds, 120);
  assert.equal(result.remainingSeconds, 0);
});

test('late first human response is reported as breached', () => {
  const result = calculateFirstResponseSla({ priority: 'high', createdAt: start, firstHumanResponseAt: '2026-12-12T10:05:01.000Z' }, env);
  assert.equal(result.state, 'breached');
  assert.equal(result.elapsedSeconds, 301);
});

test('queued handoff becomes breached only after its deadline', () => {
  const result = calculateFirstResponseSla({ priority: 'urgent', createdAt: start }, env, Date.parse('2026-12-12T10:02:01.000Z'));
  assert.equal(result.state, 'breached');
  assert.equal(result.remainingSeconds, 0);
});

test('invalid tenant-independent SLA policy fails closed', () => {
  assert.throws(() => firstResponseSlaPolicy({ OPSC_CONTACT_CENTER_FIRST_RESPONSE_SLA_MINUTES_JSON: '{"urgent":0}' }), /CONTACT_CENTER_SLA_POLICY_INVALID/);
  assert.throws(() => firstResponseSlaPolicy({ OPSC_CONTACT_CENTER_FIRST_RESPONSE_SLA_MINUTES_JSON: '[]' }), /CONTACT_CENTER_SLA_POLICY_INVALID/);
});

test('missing or inconsistent timestamps do not produce a fabricated SLA status', () => {
  assert.equal(calculateFirstResponseSla({ priority: 'normal', createdAt: 'not-a-date' }, env).state, 'unknown');
  assert.equal(calculateFirstResponseSla({ priority: 'normal', createdAt: start, firstHumanResponseAt: '2026-12-12T09:59:00.000Z' }, env).state, 'unknown');
  assert.equal(calculateFirstResponseSla({ priority: 'normal', createdAt: start, firstHumanResponseAt: 'not-a-date' }, env).state, 'unknown');
});
