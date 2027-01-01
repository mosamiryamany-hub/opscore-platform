'use strict';
/* Warehouse Console v2 — director-key navigation, prefetch on idle, measured load times,
   cached + coalesced GETs and virtualised tables for large stock sets. */
(function () {
  'use strict';
  var RESOURCES = {
    stock: { label: 'Stock', path: '/api/v1/supply/stock', lead: 'Live stock position by warehouse.' },
    warehouses: { label: 'Warehouses', path: '/api/v1/supply/warehouses', lead: 'Registered warehouses and their sites.' },
    items: { label: 'Items', path: '/api/v1/supply/items', lead: 'Item master: SKU, sector, type and unit.' },
    bins: { label: 'Bins', path: '/api/v1/supply/bins', lead: 'Storage bins per warehouse.' },
    suppliers: { label: 'Suppliers', path: '/api/v1/supply/suppliers', lead: 'Approved supplier registry.' },
    'supplier-offers': { label: 'Supplier offers', path: '/api/v1/supply/supplier-offers', lead: 'Published supplier prices and lead days.' },
    'purchase-orders': { label: 'Purchase orders', path: '/api/v1/supply/purchase-orders', lead: 'Purchase orders awaiting approval or receipt.' },
    'cycle-counts': { label: 'Cycle counts', path: '/api/v1/supply/cycle-counts', lead: 'Count sheets and documented variances.' }
  };
  var hub = window.OpsHub;
  var order = Object.keys(RESOURCES);
  var loginPanel = document.getElementById('wcLogin');
  var workspace = document.getElementById('wcWorkspace');
  var host = document.getElementById('wcHost');
  var toast = document.getElementById('wcToast');
  var perf = document.getElementById('wcPerf');
  var current = 'stock';

  function prefetchIdle() {
    var idle = window.requestIdleCallback || function (fn) { return setTimeout(fn, 400); };
    var queue = order.slice(0);
    (function next() {
      if (!queue.length) return;
      var key = queue.shift();
      idle(function () {
        if (!RESOURCES[key] || key === current) { next(); return; }
        hub.get(RESOURCES[key].path).catch(function () {}).then(next);
      });
    }());
  }

  function render(view, fresh) {
    var cfg = RESOURCES[view];
    if (!cfg) return;
    current = view;
    document.getElementById('wcViewTitle').textContent = cfg.label;
    document.getElementById('wcViewLead').textContent = cfg.lead;
    document.querySelectorAll('.wc-tab').forEach(function (b) {
      if (b.getAttribute('data-view') === view) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    hub.toast(toast, '');
    var t0 = performance.now();
    hub.state(host, 'loading', 'Loading ' + cfg.label + '…');
    hub.get(cfg.path, { fresh: fresh }).then(function (payload) {
      var rows = hub.listOf(payload);
      hub.table(host, rows, { label: cfg.label, emptyText: 'No ' + cfg.label.toLowerCase() + ' records.' });
      if (perf) perf.textContent = cfg.label + ' · ' + rows.length + ' rows · ' + Math.round(performance.now() - t0) + ' ms';
    }).catch(function (err) {
      if (err.status === 401) { showLogin(); return; }
      hub.state(host, 'error', err.status === 403 ? 'Your role does not include ' + cfg.label + '.' : ('Could not load ' + cfg.label + ': ' + err.message));
    });
  }

  function showLogin() { workspace.hidden = true; loginPanel.hidden = false; }
  function showWorkspace() {
    loginPanel.hidden = true;
    workspace.hidden = false;
    render(current);
    prefetchIdle();
  }

  document.getElementById('wcLoginForm').addEventListener('submit', function (event) {
    event.preventDefault();
    var msg = document.getElementById('wcLoginMsg');
    msg.textContent = 'Signing in…';
    var body = {
      email: document.getElementById('wcEmail').value,
      password: document.getElementById('wcPassword').value,
      organizationId: document.getElementById('wcOrg').value || undefined
    };
    hub.api('/api/v1/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(function () { msg.textContent = ''; hub.invalidate(); showWorkspace(); })
      .catch(function (err) {
        msg.textContent = err.status === 401 ? 'Email or password is not correct.' :
          err.status === 429 ? 'Too many attempts. Wait a moment and try again.' : ('Sign-in failed: ' + err.message);
      });
  });

  document.getElementById('wcSignOut').addEventListener('click', function () {
    hub.api('/api/v1/auth/logout', { method: 'POST' }).catch(function () {}).then(function () {
      hub.invalidate();
      hub.toast(toast, 'Signed out.');
      showLogin();
    });
  });

  document.querySelectorAll('.wc-tab').forEach(function (btn) {
    btn.addEventListener('click', function () { render(btn.getAttribute('data-view')); });
  });
  document.getElementById('wcRefresh').addEventListener('click', function () { render(current, true); });

  document.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey || workspace.hidden) return;
    if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].indexOf(e.key) === -1) return;
    var idx = order.indexOf(current);
    if (e.key === 'ArrowRight') idx = (idx + 1) % order.length;
    else if (e.key === 'ArrowLeft') idx = (idx - 1 + order.length) % order.length;
    else if (e.key === 'Home') idx = 0;
    else idx = order.length - 1;
    render(order[idx]);
    var tab = document.querySelector('.wc-tab[data-view="' + order[idx] + '"]');
    if (tab) tab.focus();
  });

  hub.get('/api/v1/me').then(function () { showWorkspace(); }).catch(function () { showLogin(); });
}());
