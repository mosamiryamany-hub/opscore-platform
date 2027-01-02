'use strict';
/* Customer Portal v2 — view shell with memoised payloads, KPI strip, detail drill-down
   and director-key navigation between panels. Every path is the one portal.js already calls. */
(function () {
  'use strict';
  var RESOURCES = {
    overview: { label: 'Overview', path: '/api/v1/portal/overview', collection: false },
    orders: { label: 'Orders', path: '/api/v1/portal/orders', item: '/api/v1/portal/orders/' },
    documents: { label: 'Invoices & documents', path: '/api/v1/portal/documents', item: '/api/v1/portal/documents/' },
    cases: { label: 'Support cases', path: '/api/v1/portal/cases', item: '/api/v1/portal/cases/' },
    'work-orders': { label: 'Work orders', path: '/api/v1/portal/work-orders', item: '/api/v1/portal/work-orders/' },
    appointments: { label: 'Appointments', path: '/api/v1/portal/appointments', item: '/api/v1/portal/appointments/' },
    preferences: { label: 'Notification preferences', path: '/api/v1/portal/preferences', collection: false }
  };
  var hub = window.OpsHub;
  var host = document.getElementById('cpHost');
  var title = document.getElementById('cpViewTitle');
  var toast = document.getElementById('cpToast');
  var order = Object.keys(RESOURCES);
  var current = 'overview';
  var kpiHost = document.getElementById('cpKpi');

  function markTab(view) {
    document.querySelectorAll('.cp-tab').forEach(function (b) {
      if (b.getAttribute('data-view') === view) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
  }

  function renderKpi(payload) {
    if (!kpiHost) return;
    hub.clear(kpiHost);
    if (!payload || typeof payload !== 'object') return;
    var pairs = Object.keys(payload).filter(function (k) { var v = payload[k]; return typeof v === 'number' || (typeof v === 'string' && v.length < 40); }).slice(0, 4);
    pairs.forEach(function (k) {
      kpiHost.appendChild(hub.el('div', { class: 'cp-kpi' }, [
        hub.el('span', { class: 'cp-kpi-label', text: k.replace(/_/g, ' ') }),
        hub.el('strong', { class: 'cp-kpi-value', text: hub.cellText(k, payload[k], document.documentElement.lang || 'en') })
      ]));
    });
  }

  function render(view, fresh) {
    var cfg = RESOURCES[view];
    if (!cfg) return;
    current = view;
    title.textContent = cfg.label;
    markTab(view);
    hub.toast(toast, '');
    hub.state(host, 'loading', 'Loading ' + cfg.label + '…');
    hub.get(cfg.path, { fresh: fresh }).then(function (payload) {
      if (cfg.collection === false) { hub.clear(host); hub.table(host, [payload], { label: cfg.label }); if (view === 'overview') renderKpi(payload); return; }
      var rows = hub.listOf(payload);
      hub.table(host, rows, { label: cfg.label, emptyText: 'No ' + cfg.label.toLowerCase() + ' yet.' });
      if (cfg.item && rows.length && rows[0] && rows[0].id !== undefined) {
        var id = rows[0].order_id || rows[0].document_id || rows[0].ticket_id || rows[0].id;
        hub.get(cfg.item + encodeURIComponent(String(id))).then(function (detail) {
          if (current !== view) return;
          var box = hub.el('details', { class: 'cp-detail' }, [hub.el('summary', { text: 'Latest record details' })]);
          hub.table(box, [detail], { label: cfg.label + ' detail' });
          host.appendChild(box);
        }).catch(function () { /* detail is optional: the list stays the source of truth */ });
      }
    }).catch(function (err) {
      var msg = err.status === 401 ? 'Sign-in required. Open your portal invitation link, then reload.' :
        err.status === 403 ? 'This area is not part of your customer role.' :
        err.status === 404 ? 'This area is not enabled for your account.' : ('Could not load ' + cfg.label + ': ' + err.message);
      hub.state(host, 'error', msg);
    });
  }

  document.querySelectorAll('.cp-tab').forEach(function (btn, i) {
    btn.addEventListener('click', function () { render(btn.getAttribute('data-view')); });
    btn.setAttribute('tabindex', i === 0 ? '0' : '0');
  });
  document.getElementById('cpRefresh').addEventListener('click', function () { render(current, true); });

  /* ArrowLeft/ArrowRight cycles panels; Home/End jump — same behaviour on every section */
  document.addEventListener('keydown', function (e) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].indexOf(e.key) === -1) return;
    var idx = order.indexOf(current);
    if (e.key === 'ArrowRight') idx = (idx + 1) % order.length;
    else if (e.key === 'ArrowLeft') idx = (idx - 1 + order.length) % order.length;
    else if (e.key === 'Home') idx = 0;
    else idx = order.length - 1;
    render(order[idx]);
    var tab = document.querySelector('.cp-tab[data-view="' + order[idx] + '"]');
    if (tab) tab.focus();
  });

  hub.get('/api/v1/portal/overview').then(function (payload) {
    var name = payload && (payload.customer_name || payload.name || (payload.customer && payload.customer.name));
    document.getElementById('cpWho').textContent = name ? ('Signed in as ' + name) : 'Signed in';
  }).catch(function () { document.getElementById('cpWho').textContent = 'Not signed in'; });

  render('overview');
}());
