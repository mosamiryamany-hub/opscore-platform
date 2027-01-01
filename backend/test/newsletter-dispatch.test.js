'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const nl = require('../src/newsletter');
const d = require('../src/newsletter-dispatch');

test('clampRate keeps the ceiling and floors nonsense input', () => {
  assert.equal(d.clampRate(5000), d.RATE_CEILING);
  assert.equal(d.clampRate(0), 5);
  assert.equal(d.clampRate('abc'), 5);
  assert.equal(d.clampRate(10), 10);
});

test('retryDelayMs grows exponentially and is capped at one hour', () => {
  assert.equal(d.retryDelayMs(0), 30000);
  assert.equal(d.retryDelayMs(1), 60000);
  assert.equal(d.retryDelayMs(3), 240000);
  assert.equal(d.retryDelayMs(20), 3600000);
});

test('classifyFailure separates bounces, permanent errors and transient ones', () => {
  const bounce = { code: 'EMAIL_PROVIDER_REJECTED', details: { statusCode: 422, body: '{"message":"recipient mailbox unavailable"}' } };
  assert.deepEqual(d.classifyFailure(bounce), { retryable: false, suppress: true, reason: 'bounced' });
  const forbidden = { code: 'EMAIL_PROVIDER_REJECTED', details: { statusCode: 403, body: 'forbidden' } };
  assert.equal(d.classifyFailure(forbidden).retryable, false);
  assert.equal(d.classifyFailure(forbidden).suppress, false);
  const throttled = { code: 'EMAIL_PROVIDER_REJECTED', details: { statusCode: 429, body: 'rate limited' } };
  assert.equal(d.classifyFailure(throttled).retryable, true);
  const down = { code: 'EMAIL_PROVIDER_REJECTED', details: { statusCode: 503, body: 'unavailable' } };
  assert.equal(d.classifyFailure(down).retryable, true);
  const timeout = { code: 'NOTIFY_TIMEOUT' };
  assert.equal(d.classifyFailure(timeout).retryable, true);
});

test('preflight refuses a provider-less or over-ceiling run, and flags Resend free tier volume', () => {
  assert.equal(d.preflight({ provider: 'none', ratePerSecond: 5, recipientCount: 10 }).ok, false);
  assert.equal(d.preflight({ provider: 'sendgrid', ratePerSecond: 999, recipientCount: 10 }).ok, false);
  const resend = d.preflight({ provider: 'resend', ratePerSecond: 5, recipientCount: 500 });
  assert.equal(resend.ok, false);
  assert.ok(resend.problems.includes('RESEND_FREE_TIER_CANNOT_SEND_THIS_VOLUME'));
  assert.equal(d.preflight({ provider: 'resend', ratePerSecond: 5, recipientCount: 50 }).ok, true);
});

test('dispatchBatch sends only claimed rows, carries one-click headers, and opens bounces', async () => {
  const seen = [];
  const calls = [];
  const sqlParams = [];
  const sql = async (text, params) => {
    calls.push(text);
    sqlParams.push(params);
    if (text.includes('opscore_newsletter_claim')) {
      return { rows: [{ campaign_id: 'c1', email: 'a@example.test', attempts: 0, lease_token: 'lease-a' }, { campaign_id: 'c1', email: 'b@example.test', attempts: 0, lease_token: 'lease-b' }] };
    }
    if (text.includes('opscore_newsletter_mark_sent')) return { rows: [{ opscore_newsletter_mark_sent: 'sent' }] };
    if (text.includes('opscore_newsletter_suppress')) return { rows: [{ opscore_newsletter_suppress: 'suppressed' }] };
    return { rows: [{ opscore_newsletter_mark_failed: 'recorded' }] };
  };
  const send = async ({ to, headers }) => {
    seen.push({ to, headers });
    if (to === 'b@example.test') {
      const err = new Error('rejected');
      err.code = 'EMAIL_PROVIDER_REJECTED';
      err.details = { statusCode: 422, body: 'recipient mailbox unavailable' };
      throw err;
    }
    return { messageId: 'msg_1' };
  };
  const report = await d.dispatchBatch({
    sql, send, campaignId: 'c1', limit: 2, ratePerSecond: 250, baseUrl: 'https://opscore.example',
    secret: 'test-secret', worker: 'w1'
  });
  assert.deepEqual(report, { claimed: 2, sent: 1, retried: 0, failed: 0, suppressed: 1 });
  assert.equal(seen.length, 2);
  for (const m of seen) {
    assert.match(m.headers['List-Unsubscribe'], /^<https:\/\/opscore\.example\/api\/v1\/newsletter\/unsubscribe\?token=/);
    assert.equal(m.headers['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
    assert.equal(m.headers['Precedence'], 'bulk');
  }
  assert.ok(calls.some(c => c.includes('opscore_newsletter_claim($1,$2,$3)')));
  assert.ok(calls.some(c => c.includes('opscore_newsletter_mark_sent($1,$2,$3,$4,$5)')));
  assert.ok(sqlParams.some(params => Array.isArray(params) && params[3] === 'w1' && params[4] === 'lease-a'), 'mark-sent must be bound to the claim lease');
  assert.ok(sqlParams.some(params => Array.isArray(params) && params[2] === 'msg_1'), 'provider messageId must be persisted');
  assert.ok(calls.some(c => c.includes('opscore_newsletter_suppress')));
});

test('transient failures schedule exponential retry and require the active lease', async () => {
  const calls = [];
  const before = Date.now();
  const report = await d.dispatchBatch({
    campaignId: 'retry-campaign',
    worker: 'worker-9',
    baseUrl: 'https://opscore.example',
    secret: 'test-secret',
    sql: async (query, params) => {
      calls.push({ query, params });
      if (query.includes('opscore_newsletter_claim')) {
        return { rows: [{ campaign_id: 'retry-campaign', email: 'retry@example.test', attempts: 0, lease_token: 'lease-9' }] };
      }
      return { rows: [{ opscore_newsletter_mark_failed: 'recorded' }] };
    },
    send: async () => { const err = new Error('temporary network outage'); err.code = 'NOTIFY_NETWORK_ERROR'; throw err; }
  });
  assert.deepEqual(report, { claimed: 1, sent: 0, retried: 1, failed: 0, suppressed: 0 });
  const failed = calls.find(x => x.query.includes('opscore_newsletter_mark_failed'));
  assert.ok(failed, 'failed transition must be persisted');
  assert.ok(failed.query.includes('opscore_newsletter_mark_failed($1,$2,$3,$4,$5,$6,$7)'));
  assert.equal(failed.params[0], 'retry-campaign');
  assert.equal(failed.params[3], false);
  assert.ok(Date.parse(failed.params[4]) >= before + 29000, 'first retry must be delayed by about 30 seconds');
  assert.equal(failed.params[5], 'worker-9');
  assert.equal(failed.params[6], 'lease-9');
});

test('signed unsubscribe token round-trips and rejects tampering', () => {
  const token = nl.signUnsubscribeToken('Buyer@Example.test', 's3cret');
  assert.equal(token.includes('@'), false);
  assert.deepEqual(nl.verifySignedUnsubscribe(token, 's3cret'), { ok: true, email: 'buyer@example.test' });
  assert.equal(nl.verifySignedUnsubscribe(token, 'other-secret').ok, false);
  assert.equal(nl.verifySignedUnsubscribe(token.replace(/.$/, 'x'), 's3cret').ok, false);
  assert.equal(nl.verifySignedUnsubscribe('garbage', 's3cret').ok, false);
  const url = nl.buildSignedUnsubscribeUrl('https://opscore.example/', 'buyer@example.test', 's3cret');
  assert.ok(url.startsWith('https://opscore.example/api/v1/newsletter/unsubscribe?token='));
  assert.equal(url.includes('@'), false);
  assert.throws(() => nl.signUnsubscribeToken('buyer@example.test', ''), err => err.code === 'NEWSLETTER_SIGNING_SECRET_MISSING');
});

test('migration 130 keeps the same lockdown and exposes the dispatch functions', () => {
  const sql = fs.readFileSync(path.join(__dirname, '..', 'sql', 'postgres', '130_newsletter_dispatch_plane.sql'), 'utf8');
  assert.ok(sql.includes('ALTER TABLE public.newsletter_campaigns ENABLE ROW LEVEL SECURITY'));
  assert.ok(sql.includes('ALTER TABLE public.newsletter_campaigns FORCE ROW LEVEL SECURITY'));
  assert.ok(sql.includes('ALTER TABLE public.newsletter_provider_events ENABLE ROW LEVEL SECURITY'));
  assert.ok(sql.includes('ALTER TABLE public.newsletter_provider_events FORCE ROW LEVEL SECURITY'));
  assert.ok(sql.includes('REVOKE ALL ON TABLE public.newsletter_provider_events FROM PUBLIC'));
  assert.ok(sql.includes('REVOKE ALL ON TABLE public.newsletter_campaigns FROM PUBLIC'));
  assert.equal((sql.match(/GRANT [^\n]+ TO PUBLIC/g) || []).length, 0);
  assert.ok(sql.includes('FOR UPDATE SKIP LOCKED'));
  assert.ok(sql.includes('SET search_path = pg_catalog, public, pg_temp'));
  assert.ok(sql.includes('SET row_security = off'));
  for (const fn of ['opscore_newsletter_worker_preflight(text)', 'opscore_newsletter_claim(text,integer,text)', 'opscore_newsletter_mark_sent(text,text,text,text,text)',
    'opscore_newsletter_mark_failed(text,text,text,boolean,text,text,text)', 'opscore_newsletter_suppress(text,text)',
    'opscore_newsletter_unsubscribe_email(text)', 'opscore_newsletter_process_provider_event(text,text,text,text)']) {
    assert.ok(sql.includes(`GRANT EXECUTE ON FUNCTION public.${fn} TO opscore_runtime`), fn);
  }
  assert.equal(sql.includes('CREATE POLICY'), false);
});

test('the worker script fails closed when required configuration is missing', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'newsletter-worker.js'), 'utf8');
  assert.ok(src.includes('opscore_newsletter_worker_preflight'), 'campaign metadata must be read through the definer helper');
  assert.ok(src.includes('text: campaign.body'), 'worker must send the approved campaign body');
  assert.equal(src.includes('FROM public.newsletter_send_queue WHERE campaign_id'), false, 'worker must not directly read forced-RLS queue tables');
  for (const code of ['NEWSLETTER_CAMPAIGN_REQUIRED', 'NEWSLETTER_CAMPAIGN_NOT_APPROVED', 'NEWSLETTER_CAMPAIGN_CONTENT_INCOMPLETE', 'NEWSLETTER_DATABASE_URL_MISSING',
    'NEWSLETTER_PUBLIC_ORIGIN_MISSING', 'NEWSLETTER_SIGNING_SECRET_MISSING']) {
    assert.ok(src.includes(code), code);
  }
});


test('dispatchBatch requires and forwards the exact campaign scope to the database claim', async () => {
  await assert.rejects(
    d.dispatchBatch({ sql: async () => ({ rows: [] }), send: async () => ({}), baseUrl: 'https://opscore.example', secret: 's' }),
    err => err && err.message === 'NEWSLETTER_CAMPAIGN_REQUIRED'
  );
  let params;
  const report = await d.dispatchBatch({
    sql: async (_query, values) => { params = values; return { rows: [] }; },
    send: async () => ({}),
    campaignId: 'campaign-safe-42',
    baseUrl: 'https://opscore.example',
    secret: 's'
  });
  assert.equal(report.claimed, 0);
  assert.deepEqual(params, ['campaign-safe-42', 50, 'newsletter-worker']);
});
