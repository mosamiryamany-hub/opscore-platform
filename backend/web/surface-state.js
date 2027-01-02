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

/* Complete the WAI-ARIA tablist keyboard pattern for warehouse operations.
   Capture phase guarantees keyboard focus and selection remain synchronized even
   when the page's legacy tab handler competes with browser default behavior. */
(function () {
  function activateTab(tab) {
    if (!tab) return;
    var list = tab.closest('[role="tablist"]');
    if (!list) return;
    var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
    if (!tabs.includes(tab)) return;
    tab.focus();
    for (var i = 0; i < tabs.length; i++) {
      var selected = tabs[i] === tab;
      tabs[i].setAttribute('aria-selected', selected ? 'true' : 'false');
      tabs[i].tabIndex = selected ? 0 : -1;
    }
    // Apply the tab state directly. A synthetic click re-enters page-level click
    // handlers and can trigger unrelated focus management while the key event is
    // still being dispatched. Keyboard activation must not depend on that path.
    for (var a = 0; a < tabs.length; a++) tabs[a].classList.toggle('active', tabs[a] === tab);
    var panelId = tab.getAttribute('aria-controls');
    if (panelId) {
      // Tab panels are siblings of the tablist, not descendants of it.
      var panels = document.querySelectorAll('[role="tabpanel"]');
      for (var p = 0; p < panels.length; p++) {
        panels[p].hidden = panels[p].id !== panelId;
      }
    }
    tab.focus();
  }
  if (typeof document === 'undefined' || !document || typeof document.addEventListener !== 'function') return;
  document.addEventListener('keydown', function (event) {
    var current = event.target && event.target.closest
      ? event.target.closest('[role="tab"]')
      : null;
    if (!current) return;
    var list = current.closest('[role="tablist"]');
    if (!list) return;
    var tabs = Array.prototype.slice.call(list.querySelectorAll('[role="tab"]'));
    var index = tabs.indexOf(current);
    if (index < 0 || !tabs.length) return;
    var next = null;
    var rtl = document.documentElement.dir === 'rtl';
    if (event.key === 'ArrowRight') next = tabs[(index + (rtl ? -1 : 1) + tabs.length) % tabs.length];
    else if (event.key === 'ArrowLeft') next = tabs[(index + (rtl ? 1 : -1) + tabs.length) % tabs.length];
    else if (event.key === 'Home') next = tabs[0];
    else if (event.key === 'End') next = tabs[tabs.length - 1];
    if (!next) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    activateTab(next);
  }, true);
})();
