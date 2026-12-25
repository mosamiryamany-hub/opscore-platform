'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { secondsToMilliseconds, evaluateThresholds } = require('./run-load-evidence');

test('k6 seconds are converted to milliseconds before evidence is recorded', () => {
  assert.equal(secondsToMilliseconds(0.871283), 871.283);
  assert.equal(secondsToMilliseconds(0.5), 500);
});

test('latency above 500ms fails the load evidence threshold', () => {
  const verdict = evaluateThresholds({
    errorRate: 0,
    p95Seconds: 0.871283,
    k6FailedThresholds: [],
    k6ThresholdCount: 3,
  });
  assert.equal(verdict.p95Ms, 871.283);
  assert.equal(verdict.thresholds.p95_below_500ms, false);
  assert.equal(verdict.thresholds.error_rate_below_1_percent, true);
  assert.equal(verdict.thresholds.all_k6_thresholds_met, true);
});

test('latency below 500ms passes only when every other threshold passes', () => {
  const verdict = evaluateThresholds({
    errorRate: 0,
    p95Seconds: 0.499,
    k6FailedThresholds: [],
    k6ThresholdCount: 3,
  });
  assert.equal(verdict.p95Ms, 499);
  assert.equal(verdict.thresholds.p95_below_500ms, true);
});

test('missing latency and missing error-rate evidence fail closed', () => {
  const verdict = evaluateThresholds({
    errorRate: null,
    p95Seconds: null,
    k6FailedThresholds: [],
    k6ThresholdCount: 3,
  });
  assert.equal(verdict.p95Ms, null);
  assert.equal(verdict.thresholds.p95_below_500ms, false);
  assert.equal(verdict.thresholds.error_rate_below_1_percent, false);
});

test('a failed k6 threshold cannot be overridden by the local evidence evaluator', () => {
  const verdict = evaluateThresholds({
    errorRate: 0,
    p95Seconds: 0.2,
    k6FailedThresholds: ['http_req_duration:p(99)<1'],
    k6ThresholdCount: 3,
  });
  assert.equal(verdict.thresholds.all_k6_thresholds_met, false);
});

test('missing k6 threshold evidence fails closed', () => {
  const verdict = evaluateThresholds({
    errorRate: 0,
    p95Seconds: 0.2,
    k6FailedThresholds: [],
    k6ThresholdCount: 0,
  });
  assert.equal(verdict.thresholds.all_k6_thresholds_met, false);
});
