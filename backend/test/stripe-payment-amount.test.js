'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  stripeCurrencyFactor,
  stripeMinorUnits,
  stripeMajorUnits
} = require('../src/2026-intelligence');

test('Stripe amount conversion respects zero-decimal and two-decimal currencies', () => {
  assert.equal(stripeCurrencyFactor('JPY'), 1);
  assert.equal(stripeMinorUnits('JPY', 1250), 1250);
  assert.equal(stripeMajorUnits('JPY', 1250), 1250);

  assert.equal(stripeCurrencyFactor('USD'), 100);
  assert.equal(stripeMinorUnits('USD', 12.34), 1234);
  assert.equal(stripeMajorUnits('USD', 1234), 12.34);
});

test('Stripe legacy ISK and UGX amounts use API two-decimal units', () => {
  assert.equal(stripeCurrencyFactor('ISK'), 100);
  assert.equal(stripeMinorUnits('ISK', 5), 500);
  assert.equal(stripeCurrencyFactor('UGX'), 100);
  assert.equal(stripeMinorUnits('UGX', 7), 700);
});

test('Stripe rejects currency precision unsupported by OpsCore invoice storage', () => {
  assert.throws(() => stripeCurrencyFactor('KWD'), /STRIPE_CURRENCY_PRECISION_UNSUPPORTED/);
  assert.throws(() => stripeMinorUnits('USD', 1.001), /STRIPE_AMOUNT_PRECISION_UNSUPPORTED/);
  assert.throws(() => stripeMinorUnits('JPY', 1.5), /STRIPE_AMOUNT_PRECISION_UNSUPPORTED/);
  assert.throws(() => stripeMinorUnits('XXX', 1), /INVALID_CURRENCY/);
});
