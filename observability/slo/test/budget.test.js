'use strict';

const test = require('node:test');
const assert = require('node:assert');
const budget = require('../budget');

function close(actual, expected, message) {
  assert.ok(Math.abs(Number(actual) - Number(expected)) < 1e-6, (message || 'value') + ': expected ' + expected + ', got ' + actual);
}

test('99.5% over 30 days allows 216 minutes of failure', function () {
  close(budget.budgetMinutes(0.995, 30), 216);
  close(budget.budgetMinutes(0.999, 30), 43.2);
  assert.throws(function () { budget.budgetMinutes(1, 30); }, /SLO_OBJECTIVE_INVALID/);
  assert.throws(function () { budget.budgetMinutes(0.99, 0); }, /SLO_WINDOW_INVALID/);
});

test('burn rate is the error ratio divided by the allowed error ratio', function () {
  close(budget.burnRate(0.005, 0.995), 1);
  close(budget.burnRate(0.05, 0.995), 10);
  close(budget.burnRate(0, 0.995), 0);
  assert.throws(function () { budget.burnRate(-1, 0.995); }, /SLO_RATIO_INVALID/);
});

test('evaluation reports achieved ratio, remaining budget and status', function () {
  const slo = { id: 'availability', objective: 0.995 };
  const within = budget.evaluate(slo, { total: 100000, good: 99960 }, 30);
  assert.strictEqual(within.status, 'WITHIN_BUDGET');
  assert.strictEqual(within.bad, 40);
  close(within.budgetMinutes, 216);
  close(within.consumedRatio, 0.08);
  close(within.remainingRatio, 0.92);

  const exhausted = budget.evaluate(slo, { total: 100000, good: 99300 }, 30);
  assert.strictEqual(exhausted.status, 'BUDGET_EXHAUSTED');
  close(exhausted.consumedRatio, 1.4);
  assert.strictEqual(exhausted.remainingRatio, 0);
  close(exhausted.burnRate, 1.4);
});

test('evaluation rejects impossible observations and reports NO_DATA', function () {
  assert.throws(function () { budget.evaluate({ objective: 0.99 }, { total: 10, good: 11 }, 30); }, /SLO_OBSERVATION_INVALID/);
  assert.throws(function () { budget.evaluate({ objective: 0.99 }, { total: -1, good: 0 }, 30); }, /SLO_OBSERVATION_INVALID/);
  assert.strictEqual(budget.evaluate({ objective: 0.99 }, { total: 0, good: 0 }, 30).status, 'NO_DATA');
});

test('the shipped SLO definitions evaluate end to end', function () {
  const definitions = budget.loadDefinitions();
  assert.strictEqual(definitions.slos.length, 2);
  const results = budget.evaluateAll(definitions, {
    availability: { total: 500000, good: 499500 },
    'latency-p95': { total: 500000, good: 470000 }
  });
  assert.strictEqual(results.length, 2);
  assert.strictEqual(results[0].status, 'WITHIN_BUDGET');
  assert.strictEqual(results[1].status, 'BUDGET_EXHAUSTED');
});