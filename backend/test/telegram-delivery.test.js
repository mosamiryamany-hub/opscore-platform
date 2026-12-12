'use strict';
const test = require('node:test');
const assert = require('node:assert');
const tg = require('../src/telegram-delivery');

test('item159: unconfigured delivery fails closed and names what is missing', async () => {
  const r = await tg.send('hello', { env: {} });
  assert.equal(r.sent, false);
  assert.equal(r.code, 'TELEGRAM_NOT_CONFIGURED');
  assert.deepEqual(r.missing, ['TELEGRAM_BOT_TOKEN', 'TELEGRAM_CHAT_ID']);
});

test('item159: the bot token never appears in an error string', async () => {
  const token = '123456789:AAFakeTokenValueForRedactionTest000000000';
  const leaky = () => Promise.reject(new Error(`connect ECONNREFUSED /bot${token}/sendMessage`));
  const r = await tg.send('x', { env: { TELEGRAM_BOT_TOKEN: token, TELEGRAM_CHAT_ID: '1' }, fetch: leaky, maxAttempts: 1 });
  assert.equal(r.sent, false);
  assert.equal(r.code, 'TELEGRAM_TRANSPORT_ERROR');
  assert.ok(!String(r.detail).includes('AAFakeTokenValue'), 'token leaked into detail');
  assert.match(String(r.detail), /bot<redacted>/);
});

test('item159: backoff grows, is capped, and stays within jitter bounds', () => {
  const b1 = tg.backoffMs(1, { baseMs: 500, capMs: 30000, jitter: 0.2 });
  const b5 = tg.backoffMs(5, { baseMs: 500, capMs: 30000, jitter: 0.2 });
  const b30 = tg.backoffMs(30, { baseMs: 500, capMs: 30000, jitter: 0.2 });
  assert.ok(b1 >= 400 && b1 <= 600, `attempt1 out of bounds: ${b1}`);
  assert.ok(b5 > b1, 'backoff must grow');
  assert.ok(b30 <= 36000, 'cap must hold');
});

test('item159: a 429 is retried then succeeds, a 400 is not retried', async () => {
  const env = { TELEGRAM_BOT_TOKEN: '123456789:AAFakeTokenValueForRedactionTest000000000', TELEGRAM_CHAT_ID: '1' };
  let calls = 0;
  const flaky = async () => {
    calls += 1;
    if (calls === 1) return { ok: false, status: 429, json: async () => ({ ok: false, error_code: 429 }) };
    return { ok: true, status: 200, json: async () => ({ ok: true, result: { message_id: 77 } }) };
  };
  const r = await tg.send('x', { env, fetch: flaky, baseMs: 1, maxAttempts: 3 });
  assert.equal(r.sent, true);
  assert.equal(r.attempts, 2);
  assert.equal(r.messageId, 77);

  let bad = 0;
  const rejected = async () => { bad += 1; return { ok: false, status: 400, json: async () => ({ ok: false, error_code: 400 }) }; };
  const r2 = await tg.send('x', { env, fetch: rejected, maxAttempts: 3 });
  assert.equal(r2.sent, false);
  assert.equal(r2.code, 'TELEGRAM_SEND_REJECTED');
  assert.equal(bad, 1, '400 must not be retried');
});
