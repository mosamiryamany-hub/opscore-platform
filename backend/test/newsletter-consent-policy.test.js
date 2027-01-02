'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const nl = require('../src/newsletter');

test('normalizeEmail lowercases, trims and rejects invalid addresses', () => {
  assert.equal(nl.normalizeEmail('  Sales@Example.COM '), 'sales@example.com');
  assert.throws(() => nl.normalizeEmail('not-an-email'), err => err.code === 'NEWSLETTER_EMAIL_INVALID');
  assert.throws(() => nl.normalizeEmail(''), err => err.code === 'NEWSLETTER_EMAIL_INVALID');
  assert.throws(() => nl.normalizeEmail('a@b'), err => err.code === 'NEWSLETTER_EMAIL_INVALID');
});

test('tokens are opaque, deterministic once hashed, and stored as 64-char digests', () => {
  const t1 = nl.newToken();
  const t2 = nl.newToken();
  assert.notEqual(t1, t2);
  assert.equal(nl.tokenHash(t1).length, 64);
  assert.match(nl.tokenHash(t1), /^[0-9a-f]{64}$/);
  assert.equal(nl.tokenHash(t1), nl.tokenHash(t1));
  assert.throws(() => nl.tokenHash(''), err => err.code === 'NEWSLETTER_TOKEN_MISSING');
});

test('confirmation only promotes a pending, unexpired, token-matching subscriber', () => {
  const token = nl.newToken();
  const now = Date.parse('2026-12-31T10:00:00Z');
  const row = {
    email: 'buyer@example.test',
    status: 'pending',
    confirm_token_hash: nl.tokenHash(token),
    confirm_expires_at: nl.confirmExpiresAt(now)
  };
  assert.equal(nl.confirmDecision(row, token, now), 'confirmed');
  assert.equal(nl.confirmDecision(row, 'wrong-token', now), 'token_not_found');
  assert.equal(nl.confirmDecision(null, token, now), 'token_not_found');
  assert.equal(nl.confirmDecision({ ...row, status: 'confirmed' }, token, now), 'already_confirmed');
  assert.equal(nl.confirmDecision({ ...row, status: 'unsubscribed' }, token, now), 'blocked_status');
  const afterExpiry = now + nl.CONFIRM_TTL_MS + 1000;
  assert.equal(nl.confirmDecision(row, token, afterExpiry), 'expired');
});

test('signup never resurrects a suppressed or confirmed address', () => {
  const now = Date.parse('2026-12-31T10:00:00Z');
  const fresh = nl.signupDecision(null, false, now);
  assert.equal(fresh, 'pending');
  assert.equal(nl.signupDecision(null, true, now), 'suppressed');
  assert.equal(nl.signupDecision({ status: 'confirmed' }, false, now), 'already_confirmed');
  assert.equal(nl.signupDecision({ status: 'bounced' }, false, now), 'blocked_status');
  assert.equal(
    nl.signupDecision({ status: 'pending', confirm_expires_at: nl.confirmExpiresAt(now) }, false, now),
    'confirmation_pending'
  );
  assert.equal(nl.signupDecision({ status: 'pending', confirm_expires_at: new Date(now - 1).toISOString() }, false, now), 'reconfirm_expired');
});

test('unsubscribe requires the subscriber token and can never silently succeed', () => {
  const token = nl.newToken();
  const row = { unsubscribe_token_hash: nl.tokenHash(token), status: 'confirmed' };
  assert.equal(nl.unsubscribeDecision(row, token), 'unsubscribed');
  assert.equal(nl.unsubscribeDecision(row, 'nope'), 'token_not_found');
  assert.equal(nl.unsubscribeDecision(null, token), 'token_not_found');
});

test('only confirmed, non-suppressed subscribers are sendable', () => {
  assert.equal(nl.sendDecision({ email: 'a@b.co', status: 'confirmed' }, false), 'sendable');
  assert.equal(nl.sendDecision({ email: 'a@b.co', status: 'confirmed' }, true), 'suppressed');
  assert.equal(nl.sendDecision({ email: 'a@b.co', status: 'pending' }, false), 'not_confirmed');
  assert.equal(nl.sendDecision({ status: 'confirmed' }, false), 'subscriber_missing');
  assert.equal(nl.sendDecision(null, false), 'subscriber_missing');
});

test('List-Unsubscribe headers are RFC-shaped and one-click advertises its post header', () => {
  const oneClick = nl.listUnsubscribeHeaders({
    unsubscribeUrl: 'https://opscore.example/api/v1/newsletter/unsubscribe?token=t',
    postUrl: 'https://opscore.example/api/v1/newsletter/unsubscribe?token=t'
  });
  assert.equal(oneClick['List-Unsubscribe-Post'], 'List-Unsubscribe=One-Click');
  assert.match(oneClick['List-Unsubscribe'], /^<https:\/\/opscore\.example\/api\/v1\/newsletter\/unsubscribe\?token=t>, </);
  const mailtoOnly = nl.listUnsubscribeHeaders({ unsubscribeUrl: 'mailto:optout@opscore.example' });
  assert.equal(mailtoOnly['List-Unsubscribe'], '<mailto:optout@opscore.example>');
  assert.equal(mailtoOnly['List-Unsubscribe-Post'], undefined);
  assert.throws(() => nl.listUnsubscribeHeaders({ unsubscribeUrl: '' }), err => err.code === 'NEWSLETTER_UNSUBSCRIBE_URL_MISSING');
});

test('confirmation and unsubscribe URLs carry the opaque token, never an email', () => {
  const token = nl.newToken();
  const confirm = nl.buildConfirmUrl('https://opscore.example/', token);
  const unsub = nl.buildUnsubscribeUrl('https://opscore.example', token);
  assert.ok(confirm.startsWith('https://opscore.example/api/v1/newsletter/confirm?token='));
  assert.ok(unsub.startsWith('https://opscore.example/api/v1/newsletter/unsubscribe?token='));
  assert.equal(confirm.includes('@'), false);
  assert.equal(unsub.includes('@'), false);
  assert.throws(() => nl.buildConfirmUrl('', token), err => err.code === 'NEWSLETTER_BASE_URL_MISSING');
});

test('Resend Svix webhook verification authenticates exact raw bytes and rejects stale or tampered events', () => {
  const now = Date.parse('2027-01-01T12:00:00Z');
  const secret = 'whsec_' + Buffer.from('unit-test-webhook-secret').toString('base64');
  const id = 'evt_test_123';
  const timestamp = String(Math.floor(now / 1000));
  const raw = Buffer.from(JSON.stringify({ type: 'email.bounced', data: { to: ['buyer@example.test'] } }));
  const signed = Buffer.concat([Buffer.from(id + '.' + timestamp + '.', 'utf8'), raw]);
  const signature = crypto.createHmac('sha256', Buffer.from(secret.slice(6), 'base64')).update(signed).digest('base64');
  const headers = { 'svix-id': id, 'svix-timestamp': timestamp, 'svix-signature': 'v1,' + signature };
  assert.deepEqual(nl.verifyResendWebhook(raw, headers, secret, now), { ok: true, id });
  assert.equal(nl.verifyResendWebhook(Buffer.from(raw.toString() + ' '), headers, secret, now).code, 'NEWSLETTER_WEBHOOK_SIGNATURE_INVALID');
  assert.equal(nl.verifyResendWebhook(raw, headers, secret, now + 301000).code, 'NEWSLETTER_WEBHOOK_TIMESTAMP_STALE');
  assert.equal(nl.verifyResendWebhook(raw, { 'svix-id': id }, secret, now).code, 'NEWSLETTER_WEBHOOK_HEADERS_MISSING');
  assert.equal(nl.verifyResendWebhook(raw, headers, '', now).code, 'NEWSLETTER_WEBHOOK_SECRET_MISSING');
});

test('migration 129 keeps forced RLS, denies PUBLIC and pins SECURITY DEFINER helpers', () => {
  const file = path.join(__dirname, '..', 'sql', 'postgres', '129_newsletter_consent_and_suppression.sql');
  const sql = fs.readFileSync(file, 'utf8');
  for (const t of ['newsletter_subscribers', 'newsletter_suppressions', 'newsletter_send_queue']) {
    assert.ok(sql.includes(`ALTER TABLE public.${t} ENABLE ROW LEVEL SECURITY`), `${t} must enable RLS`);
    assert.ok(sql.includes(`ALTER TABLE public.${t} FORCE ROW LEVEL SECURITY`), `${t} must force RLS`);
    assert.ok(sql.includes(`REVOKE ALL ON TABLE public.${t} FROM PUBLIC`), `${t} must deny PUBLIC`);
  }
  assert.equal((sql.match(/GRANT [^\n]+ TO PUBLIC/g) || []).length, 0);
  assert.ok(sql.includes('SET search_path = pg_catalog, public, pg_temp'));
  assert.ok(sql.includes('SET row_security = off'));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.opscore_newsletter_signup(text,text,text,text,text,text) TO opscore_runtime'));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.opscore_newsletter_confirm(text) TO opscore_runtime'));
  assert.ok(sql.includes('GRANT EXECUTE ON FUNCTION public.opscore_newsletter_unsubscribe(text) TO opscore_runtime'));
  assert.ok(sql.includes('NEWSLETTER_RLS_CONTRACT_FAILED'));
  assert.equal(sql.includes('CREATE POLICY'), false, 'platform tables must carry no permissive policy');
});
