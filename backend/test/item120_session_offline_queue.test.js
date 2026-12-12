'use strict';
/**
 * Item 120 — session expiry interaction with offline queue (engineering simulation).
 * Device acceptance remains separate.
 */
const test = require('node:test');
const assert = require('node:assert/strict');

function createOfflineSession({ ttlMs = 1000 } = {}) {
  let token = null;
  let expiresAt = 0;
  const queue = [];
  let clock = Date.now();
  return {
    advance(ms) { clock += ms; },
    login(t) { token = t; expiresAt = clock + ttlMs; },
    logout() { token = null; expiresAt = 0; },
    get authenticated() { return Boolean(token) && clock < expiresAt; },
    enqueue(op) {
      if (!this.authenticated) throw new Error('SESSION_EXPIRED');
      queue.push({ ...op, enqueuedAt: clock, tokenSnapshot: token });
    },
    flush(send) {
      if (!this.authenticated) {
        // expired: do not send unauthorized ops
        const blocked = queue.splice(0, queue.length);
        return { sent: [], blocked };
      }
      const sent = [];
      while (queue.length) {
        const op = queue.shift();
        if (op.tokenSnapshot !== token) continue; // drop foreign session ops
        send(op);
        sent.push(op);
      }
      return { sent, blocked: [] };
    },
    queueSize: () => queue.length
  };
}

test('item120: enqueue fails after session expiry', () => {
  const s = createOfflineSession({ ttlMs: 100 });
  s.login('tok-a');
  s.enqueue({ type: 'create', id: 1 });
  s.advance(200);
  assert.equal(s.authenticated, false);
  assert.throws(() => s.enqueue({ type: 'create', id: 2 }), /SESSION_EXPIRED/);
});

test('item120: flush after expiry does not send queued ops with stale authority', () => {
  const s = createOfflineSession({ ttlMs: 100 });
  s.login('tok-a');
  s.enqueue({ type: 'patch', id: 9 });
  s.advance(200);
  const delivered = [];
  const result = s.flush(op => delivered.push(op));
  assert.equal(delivered.length, 0);
  assert.equal(result.blocked.length, 1);
});

test('item120: after re-login, only current-session ops are flushed', () => {
  const s = createOfflineSession({ ttlMs: 5000 });
  s.login('tok-a');
  s.enqueue({ type: 'a', id: 1 });
  s.logout();
  s.login('tok-b');
  s.enqueue({ type: 'b', id: 2 });
  const delivered = [];
  const result = s.flush(op => delivered.push(op));
  assert.equal(result.sent.length, 1);
  assert.equal(result.sent[0].id, 2);
  assert.equal(result.sent[0].tokenSnapshot, 'tok-b');
});

test('item120: mobile App source still exposes offline queue hooks', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const app = fs.readFileSync(path.resolve(__dirname, '../../mobile/App.js'), 'utf8');
  assert.match(app, /flushQueue|enqueue|OFFLINE/i);
});
