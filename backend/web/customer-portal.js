'use strict';
(function () {
  var RESOURCES = {
    overview: { label: 'Overview', path: '/api/v1/portal/overview', collection: false },
    orders: { label: 'Orders', path: '/api/v1/portal/orders' },
    documents: { label: 'Invoices & documents', path: '/api/v1/portal/documents' },
    cases: { label: 'Support cases', path: '/api/v1/portal/cases' },
    'work-orders': { label: 'Work orders', path: '/api/v1/portal/work-orders' },
    appointments: { label: 'Appointments', path: '/api/v1/portal/appointments' },
    preferences: { label: 'Notification preferences', path: '/api/v1/portal/preferences', collection: false }
  };
  var hub = window.OpsHub;
  var host = document.getElementById('cpHost');
  var title = document.getElementById('cpViewTitle');
  var toast = document.getElementById('cpToast');
  var current = 'overview';

  function render(view) {
    var cfg = RESOURCES[view];
    if (!cfg) return;
    current = view;
    title.textContent = cfg.label;
    document.querySelectorAll('.cp-tab').forEach(function (b) {
      if (b.getAttribute('data-view') === view) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    hub.toast(toast, '');
    hub.state(host, 'loading', 'Loading ' + cfg.label + '…');
    hub.api(cfg.path).then(function (payload) {
      if (cfg.collection === false) { hub.clear(host); hub.table(host, hub.listOf(payload).length ? hub.listOf(payload) : [payload]); return; }
      hub.table(host, hub.listOf(payload));
    }).catch(function (err) {
      var msg = err.status === 401 ? 'Sign-in required. Open your portal invitation link, then reload.' :
        err.status === 403 ? 'This area is not part of your customer role.' : ('Could not load ' + cfg.label + ': ' + err.message);
      hub.state(host, 'error', msg);
    });
  }

  document.querySelectorAll('.cp-tab').forEach(function (btn) {
    btn.addEventListener('click', function () { render(btn.getAttribute('data-view')); });
  });
  document.getElementById('cpRefresh').addEventListener('click', function () { render(current); });

  hub.api('/api/v1/portal/overview').then(function (payload) {
    var who = document.getElementById('cpWho');
    var name = payload && (payload.customer_name || payload.name || (payload.customer && payload.customer.name));
    who.textContent = name ? ('Signed in as ' + name) : 'Signed in';
  }).catch(function () {
    document.getElementById('cpWho').textContent = 'Not signed in';
  });

  render('overview');
}());
