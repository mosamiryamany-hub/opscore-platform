/* OpsCore shared surface state: loading / empty / error with retry.
   DOM-agnostic core: works in the browser and under Node for contract tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root && typeof root === 'object') root.OpscSurfaceState = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const STATES = Object.freeze(['idle', 'loading', 'empty', 'error', 'ready']);
  const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));

  function assertState(state) {
    if (!STATES.includes(state)) throw new Error('SURFACE_STATE_INVALID:' + String(state));
  }

  /* root: any object exposing setAttribute/removeAttribute, querySelector, and a writable innerHTML.
     Returns the state name so callers and tests can assert the transition. */
  function setState(root, state, detail) {
    assertState(state);
    if (!root || typeof root.setAttribute !== 'function') throw new Error('SURFACE_ROOT_INVALID');
    const d = detail || {};
    root.setAttribute('data-state', state);
    root.setAttribute('aria-busy', state === 'loading' ? 'true' : 'false');

    if (state === 'loading') {
      root.innerHTML = '<p class="surface-state surface-state--loading" role="status">'
        + esc(d.message || 'Loading\u2026') + '</p>';
      return state;
    }
    if (state === 'empty') {
      root.innerHTML = '<p class="surface-state surface-state--empty" role="status">'
        + esc(d.message || 'Nothing here yet.') + '</p>';
      return state;
    }
    if (state === 'error') {
      root.innerHTML = '<div class="surface-state surface-state--error" role="alert">'
        + '<p>' + esc(d.message || 'Something went wrong.') + '</p>'
        + (d.code ? '<p class="surface-state__code"><code>' + esc(d.code) + '</code></p>' : '')
        + (typeof d.retry === 'function'
          ? '<button type="button" class="btn btn--sm" data-retry>Try again</button>'
          : '')
        + '</div>';
      if (typeof d.retry === 'function') {
        root.__opscRetry = d.retry;
        if (typeof root.querySelector === 'function') {
          const btn = root.querySelector('[data-retry]');
          if (btn && typeof btn.addEventListener === 'function') {
            btn.addEventListener('click', () => {
              setState(root, 'loading', { message: d.retryMessage || 'Retrying\u2026' });
              try { d.retry(); } catch (e) { setState(root, 'error', { message: e && e.message, retry: d.retry }); }
            });
          }
        }
      }
      return state;
    }
    root.removeAttribute && root.removeAttribute('data-state');
    return state;
  }

  return { STATES, setState, escapeHtml: esc };
});
