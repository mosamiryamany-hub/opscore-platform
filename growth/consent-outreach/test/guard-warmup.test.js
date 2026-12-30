'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { selectRecipients, classifyRecipient, buildConsentIndex } = require('../lib/guard');
const { SuppressionList } = require('../lib/suppression');
const { computeSendPlan, warmupCap, computeRates, WARMUP_SCHEDULE } = require('../lib/warmup');
const { buildConsentRecord, markConfirmed } = require('../lib/consent');

function confirmed(email, company = 'Acme') {
  return markConfirmed(buildConsentRecord({ email, company, consent: true }, { now: () => new Date('2026-12-29T00:00:00Z') }), '2026-12-29T01:00:00Z');
}

test('a scraped list with no consent record yields ZERO eligible', () => {
  const candidates = Array.from({ length: 50 }, (_, i) => ({ email: `partner${i}@odoo-partner.co` }));
  const { selected, rejected } = selectRecipients({ candidates, consents: [], suppression: new SuppressionList() });
  assert.equal(selected.length, 0);
  assert.equal(rejected.length, 50);
  assert.ok(rejected.every((r) => r.code === 'NO_CONSENT_RECORD'));
});

test('pending consent is not eligible until confirmed', () => {
  const pending = buildConsentRecord({ email: 'p@acme.co', company: 'Acme', consent: true });
  const idx = buildConsentIndex([pending]);
  assert.equal(classifyRecipient('p@acme.co', idx, new SuppressionList()).code, 'CONSENT_NOT_CONFIRMED');
  const { selected } = selectRecipients({ candidates: [{ email: 'p@acme.co' }], consents: [pending], suppression: new SuppressionList() });
  assert.equal(selected.length, 0);
});

test('confirmed consent is eligible; suppression wins over consent', () => {
  const consents = [confirmed('c@acme.co')];
  const list = new SuppressionList();
  assert.equal(selectRecipients({ candidates: [{ email: 'c@acme.co' }], consents, suppression: list }).selected.length, 1);
  list.add('c@acme.co', 'complaint', { source: 'webhook:email.complained' });
  const blocked = selectRecipients({ candidates: [{ email: 'c@acme.co' }], consents, suppression: list });
  assert.equal(blocked.selected.length, 0);
  assert.equal(blocked.rejected[0].code, 'SUPPRESSED');
});

test('duplicates and limit are enforced', () => {
  const consents = [confirmed('a@acme.co'), confirmed('b@acme.co')];
  const { selected, rejected } = selectRecipients({
    candidates: [{ email: 'a@acme.co' }, { email: 'A@ACME.CO' }, { email: 'b@acme.co' }],
    consents, suppression: new SuppressionList(), limit: 1
  });
  assert.equal(selected.length, 1);
  assert.deepEqual(rejected.map((r) => r.code), ['DUPLICATE', 'LIMIT_REACHED']);
});

test('warmup schedule is monotonic and capped', () => {
  for (let i = 1; i < WARMUP_SCHEDULE.length; i += 1) assert.ok(WARMUP_SCHEDULE[i] >= WARMUP_SCHEDULE[i - 1]);
  assert.equal(warmupCap(0), 20);
  assert.equal(warmupCap(7), 100);
  assert.equal(warmupCap(999, 600), 1200);
  assert.ok(warmupCap(999, 5000) <= 2000);
});

test('plan stops at 4% bounce and at 0.08% complaint', () => {
  assert.equal(computeRates({ sent: 100, bounced: 5, complained: 0 }).bounceRate, 0.05);
  const p = computeSendPlan({ dayIndex: 5, eligible: 1000, plan: 'pro', totals: { sent: 200, bounced: 9, complained: 0 } });
  assert.equal(p.paused, true);
  assert.equal(p.allow, 0);
  assert.deepEqual(p.reasons, ['BOUNCE_RATE_AT_OR_ABOVE_4_PERCENT']);

  const q = computeSendPlan({ dayIndex: 5, eligible: 1000, plan: 'pro', totals: { sent: 2000, bounced: 1, complained: 2 } });
  assert.equal(q.paused, true);
  assert.deepEqual(q.reasons, ['COMPLAINT_RATE_AT_OR_ABOVE_0_08_PERCENT']);

  const r = computeSendPlan({ dayIndex: 5, eligible: 1000, plan: 'pro', totals: { sent: 2000, bounced: 1, complained: 0 } });
  assert.equal(r.paused, false);
  assert.equal(r.allow, 50);
});

test('free plan cannot exceed its 100/day quota', () => {
  const p = computeSendPlan({ dayIndex: 12, eligible: 500, plan: 'free', totals: { sent: 0, bounced: 0, complained: 0 } });
  assert.equal(p.allow, 100);
});
