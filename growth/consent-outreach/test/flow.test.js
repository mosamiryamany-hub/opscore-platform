'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../scripts/collect-consent-server');
const { run } = require('../scripts/send-campaign');

function tmpDir() { return fs.mkdtempSync(path.join(os.tmpdir(), 'outreach-')); }

function startApp(dataDir, overrides = {}) {
  const config = {
    dataDir, baseUrl: 'http://127.0.0.1:1', signingSecret: 'test-secret', webhookSecret: 'whsec_MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY=',
    apiKey: '', from: 'Yaman <y@updates.example>', ipSalt: 's', dev: true, ...overrides
  };
  const app = createApp(config);
  return new Promise((resolve) => {
    const server = http.createServer(app.handler);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      config.baseUrl = `http://127.0.0.1:${port}`;
      resolve({ server, port, config });
    });
  });
}

async function post(port, pathname, body, headers = {}) {
  const res = await fetch(`http://127.0.0.1:${port}${pathname}`, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* html */ }
  return { status: res.status, json, text };
}

test('end-to-end: consent -> confirm -> dry-run eligible -> send -> unsubscribe', async () => {
  const dataDir = tmpDir();
  const { server, port } = await startApp(dataDir);
  try {
    // 1. no tick -> rejected, nothing stored
    let r = await post(port, '/api/subscribe', { email: 'a@acme.co', company: 'Acme' });
    assert.equal(r.status, 400);
    assert.equal(r.json.error, 'CONSENT_NOT_GIVEN');

    // 2. tick -> record stored, confirm link returned (dev mode, no provider)
    r = await post(port, '/api/subscribe', { email: 'a@acme.co', company: 'Acme', consent: true, sourceUrl: 'http://x/opt-in' });
    assert.equal(r.status, 202);
    const confirmUrl = new URL(r.json.confirmUrl);
    assert.equal(confirmUrl.pathname, '/api/confirm');

    // 3. confirm -> status confirmed
    const confirm = await fetch(r.json.confirmUrl);
    assert.equal(confirm.status, 200);
    assert.match(await confirm.text(), /Confirmed/);

    // 4. dry-run finds exactly one eligible
    const dry = await run(['--data-dir', dataDir, '--base-url', 'https://x.example', '--signing-secret', 'test-secret', '--from', 'Yaman <y@updates.example>', '--limit', '5'], { now: () => new Date('2026-12-30T00:00:00Z') });
    assert.equal(dry.mode, 'DRY_RUN');
    assert.equal(dry.selected, 1);
    assert.equal(dry.confirmedRecords, 1);

    // 5. apply with a fake provider -> one batch call, one log line
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push({ url, init });
      return { ok: true, status: 200, headers: { get: () => null }, text: async () => JSON.stringify({ data: [{ id: 'em_1' }] }) };
    };
    const applied = await run(['--data-dir', dataDir, '--base-url', `http://127.0.0.1:${port}`, '--signing-secret', 'test-secret', '--from', 'Yaman <y@updates.example>', '--api-key', 'test-key', '--apply'], {
      now: () => new Date('2026-12-30T00:00:00Z'), fetchImpl
    });
    assert.equal(calls.length, 1);
    assert.equal(applied.sent.length, 1);
    const payload = JSON.parse(calls[0].init.body);
    assert.equal(payload.length, 1);
    assert.match(payload[0].html, /List-Unsubscribe|unsubscribe/i);
    assert.ok(payload[0].headers['List-Unsubscribe'].includes(`http://127.0.0.1:${port}/api/unsubscribe?t=`));
    assert.ok(payload[0].text.includes('You are receiving this because you signed up'));

    // 6. a second apply on the same day must not re-send
    const again = await run(['--data-dir', dataDir, '--base-url', `http://127.0.0.1:${port}`, '--signing-secret', 'test-secret', '--from', 'Yaman <y@updates.example>', '--api-key', 'test-key', '--apply'], {
      now: () => new Date('2026-12-30T00:00:00Z'), fetchImpl: async () => { throw new Error('must not be called'); }
    });
    assert.equal(again.selected, 0);

    // 7. unsubscribe link suppresses the address
    const unsubUrl = payload[0].headers['List-Unsubscribe'].replace(/^<|>$/g, '');
    const unsub = await fetch(unsubUrl);
    assert.equal(unsub.status, 200);
    const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'suppression.json'), 'utf8'));
    assert.equal(saved.some((e) => e.email === 'a@acme.co' && e.reason === 'unsubscribe'), true);
  } finally {
    server.close();
  }
});

test('webhook endpoint rejects bad signature and accepts good one', async () => {
  const dataDir = tmpDir();
  const { server, port, config } = await startApp(dataDir);
  try {
    const body = JSON.stringify({ type: 'email.bounced', data: { to: ['b@acme.co'], email_id: 'e9' } });
    let r = await post(port, '/api/webhooks/resend', body, { 'svix-id': 'm1', 'svix-timestamp': String(Math.floor(Date.now() / 1000)), 'svix-signature': 'v1,bogus' });
    assert.equal(r.status, 400);
    assert.equal(r.json.error, 'WEBHOOK_BAD_SIGNATURE');

    const crypto = require('node:crypto');
    const key = Buffer.from(config.webhookSecret.slice(6), 'base64');
    const ts = String(Math.floor(Date.now() / 1000));
    const sig = crypto.createHmac('sha256', key).update(`m1.${ts}.${body}`).digest('base64');
    r = await post(port, '/api/webhooks/resend', body, { 'svix-id': 'm1', 'svix-timestamp': ts, 'svix-signature': `v1,${sig}` });
    assert.equal(r.status, 200);
    assert.equal(r.json.applied, true);
    const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'suppression.json'), 'utf8'));
    assert.equal(saved.some((e) => e.email === 'b@acme.co' && e.reason === 'bounce'), true);
  } finally {
    server.close();
  }
});

test('opt-in page ships an unticked checkbox', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'public', 'opt-in.html'), 'utf8');
  assert.match(html, /<input id="consent" name="consent" type="checkbox">/);
  assert.ok(!/checkbox[^>]*checked/.test(html));
  assert.match(html, /\{\{CONSENT_TEXT\}\}/);
});
