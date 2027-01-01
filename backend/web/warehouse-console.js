'use strict';
(function () {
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
  var loginPanel = document.getElementById('wcLogin');
  var workspace = document.getElementById('wcWorkspace');
  var host = document.getElementById('wcHost');
  var toast = document.getElementById('wcToast');
  var current = 'stock';

  function render(view) {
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
    hub.api(cfg.path).then(function (payload) { hub.table(host, hub.listOf(payload)); })
      .catch(function (err) {
        if (err.status === 401) { showLogin(); return; }
        hub.state(host, 'error', err.status === 403 ? 'Your role does not include ' + cfg.label + '.' : ('Could not load ' + cfg.label + ': ' + err.message));
      });
  }

  function showLogin() {
    workspace.hidden = true;
    loginPanel.hidden = false;
  }
  function showWorkspace() {
    loginPanel.hidden = true;
    workspace.hidden = false;
    render(current);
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
      .then(function () { msg.textContent = ''; showWorkspace(); })
      .catch(function (err) {
        msg.textContent = err.status === 401 ? 'Email or password is not correct.' :
          err.status === 429 ? 'Too many attempts. Wait a moment and try again.' : ('Sign-in failed: ' + err.message);
      });
  });

  document.getElementById('wcSignOut').addEventListener('click', function () {
    hub.api('/api/v1/auth/logout', { method: 'POST' }).catch(function () { /* cookie is cleared either way */ })
      .then(function () { hub.toast(toast, 'Signed out.'); showLogin(); });
  });

  document.querySelectorAll('.wc-tab').forEach(function (btn) {
    btn.addEventListener('click', function () { render(btn.getAttribute('data-view')); });
  });
  document.getElementById('wcRefresh').addEventListener('click', function () { render(current); });

  hub.api('/api/v1/me').then(function () { showWorkspace(); }).catch(function () { showLogin(); });
}());
