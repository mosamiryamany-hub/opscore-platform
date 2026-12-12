'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { postVerificationAlert } = require('../scripts/verify-alert-delivery');

function response(status) {
  return { status, ok: status >= 200 && status < 300 };
}

test('alert delivery retries transient failures and reports the successful attempt', async () => {
  let calls = 0;
  const result = await postVerificationAlert(async () => {
    calls += 1;
    return response(calls === 1 ? 503 : 200);
  }, { attempts: 3, backoffMs: 0, timeoutMs: 1000 });
  assert.equal(calls, 2);
  assert.deepEqual(result, { accepted: true, attempts: 2, status: 200 });
});

test('alert delivery fails closed after exhausting transient retry budget', async () => {
  let calls = 0;
  await assert.rejects(
    () => postVerificationAlert(async () => {
      calls += 1;
      return response(503);
    }, { attempts: 3, backoffMs: 0, timeoutMs: 1000 }),
    error => error.message === 'ALERTMANAGER_HTTP_503' && error.attempts === 3
  );
  assert.equal(calls, 3);
});

test('alert delivery does not retry deterministic 4xx configuration failures', async () => {
  let calls = 0;
  await assert.rejects(
    () => postVerificationAlert(async () => {
      calls += 1;
      return response(400);
    }, { attempts: 5, backoffMs: 0, timeoutMs: 1000 }),
    /ALERTMANAGER_HTTP_400/
  );
  assert.equal(calls, 1);
});

test('alert delivery converts a hanging endpoint into a bounded timeout', async () => {
  let calls = 0;
  await assert.rejects(
    () => postVerificationAlert((_url, options) => new Promise((resolve, reject) => {
      calls += 1;
      options.signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    }), { attempts: 2, backoffMs: 0, timeoutMs: 10 }),
    error => error.message === 'ALERTMANAGER_TIMEOUT' && error.attempts === 2
  );
  assert.equal(calls, 2);
});
