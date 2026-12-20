'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { STATES, setState, escapeHtml } = require('../web/surface-state.js');

const root = path.resolve(__dirname, '..');

function fakeRoot() {
  const attrs = {};
  return {
    attrs,
    innerHTML: '',
    setAttribute(k, v) { attrs[k] = String(v); },
    removeAttribute(k) { delete attrs[k]; },
    querySelector(sel) {
      if (sel !== '[data-retry]') return null;
      return { addEventListener: (ev, fn) => { this.__click = fn; } };
    }
  };
}

test('surface state machine exposes the five contract states', () => {
  assert.deepEqual(STATES, ['idle', 'loading', 'empty', 'error', 'ready']);
});

test('loading state marks the region busy and announces politely', () => {
  const r = fakeRoot();
  assert.equal(setState(r, 'loading'), 'loading');
  assert.equal(r.attrs['data-state'], 'loading');
  assert.equal(r.attrs['aria-busy'], 'true');
  assert.match(r.innerHTML, /role="status"/);
  assert.match(r.innerHTML, /Loading/);
});

test('empty state is announced and never busy', () => {
  const r = fakeRoot();
  setState(r, 'empty', { message: 'No orders match this filter.' });
  assert.equal(r.attrs['data-state'], 'empty');
  assert.equal(r.attrs['aria-busy'], 'false');
  assert.match(r.innerHTML, /No orders match this filter\./);
});

test('error state is an alert with the error code and a retry control', () => {
  const r = fakeRoot();
  let retried = 0;
  setState(r, 'error', { message: 'Reservation failed', code: 'INSUFFICIENT_STOCK', retry: () => { retried += 1; } });
  assert.equal(r.attrs['data-state'], 'error');
  assert.match(r.innerHTML, /role="alert"/);
  assert.match(r.innerHTML, /INSUFFICIENT_STOCK/);
  assert.match(r.innerHTML, /data-retry/);
  r.__click();
  assert.equal(retried, 1, 'retry control must invoke the supplied retry callback exactly once');
  assert.equal(r.attrs['data-state'], 'loading', 'clicking retry returns the region to loading before the call');
});

test('retry that throws is converted back into an error state, not a silent failure', () => {
  const r = fakeRoot();
  setState(r, 'error', { message: 'boom', retry: () => { throw new Error('network down'); } });
  r.__click();
  assert.equal(r.attrs['data-state'], 'error');
  assert.match(r.innerHTML, /network down/);
});

test('ready state clears the data-state marker', () => {
  const r = fakeRoot();
  setState(r, 'loading');
  setState(r, 'ready');
  assert.equal(r.attrs['data-state'], undefined);
  assert.equal(r.attrs['aria-busy'], 'false');
});

test('invalid state and invalid root are rejected loudly', () => {
  assert.throws(() => setState(fakeRoot(), 'half-done'), /SURFACE_STATE_INVALID/);
  assert.throws(() => setState(null, 'loading'), /SURFACE_ROOT_INVALID/);
});

test('error and empty payloads are HTML-escaped (no markup injection from API text)', () => {
  const r = fakeRoot();
  setState(r, 'error', { message: '<img src=x onerror=alert(1)>', code: '"><script>' });
  assert.equal(r.innerHTML.includes('<img'), false);
  assert.equal(r.innerHTML.includes('<script>'), false);
  assert.match(r.innerHTML, /&lt;img/);
  assert.equal(escapeHtml('a&b"c'), 'a&amp;b&quot;c');
});
