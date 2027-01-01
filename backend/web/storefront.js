'use strict';
/* Storefront: catalog -> cart -> POST /api/v1/commerce/store/orders -> follow-up in the portal.
   Same request shape the legacy store sends: { currency, lines:[{itemId, quantity}], notes } + Idempotency-Key. */
(function () {
  var hub = window.OpsHub;
  var state = { catalog: [], cart: new Map(), idempotencyKey: null };

  var catalogHost = document.getElementById('sfCatalog');
  var cartLines = document.getElementById('sfCartLines');
  var cartTotal = document.getElementById('sfCartTotal');
  var cartCount = document.getElementById('sfCartCount');
  var cartMsg = document.getElementById('sfCartMsg');
  var submitBtn = document.getElementById('sfSubmit');
  var ordersHost = document.getElementById('sfOrders');

  function money(amount, currency) {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency: currency || 'USD' }).format(Number(amount) || 0); }
    catch (e) { return (Number(amount) || 0).toFixed(2) + ' ' + (currency || ''); }
  }

  function filtered() {
    var q = (document.getElementById('sfQuery').value || '').trim().toLowerCase();
    if (!q) return state.catalog;
    return state.catalog.filter(function (p) {
      return [p.name, p.sku, p.category_code].some(function (v) { return String(v || '').toLowerCase().indexOf(q) !== -1; });
    });
  }

  function renderCatalog() {
    hub.clear(catalogHost);
    var rows = filtered();
    document.getElementById('sfCount').textContent = rows.length + ' items';
    if (!rows.length) { hub.state(catalogHost, 'empty', 'No catalog items match that search.'); return; }
    var grid = hub.el('div', { class: 'sf-grid' });
    rows.forEach(function (p) {
      var available = Number(p.available_quantity) || 0;
      var qty = hub.el('input', { type: 'number', min: '1', step: '1', value: '1', 'aria-label': 'Quantity for ' + p.name });
      var add = hub.el('button', { type: 'button', class: 'sf-btn', text: 'Add', onclick: function () {
        var n = Math.max(1, Math.floor(Number(qty.value) || 1));
        var existing = state.cart.get(p.id);
        state.cart.set(p.id, { id: p.id, name: p.name, sku: p.sku, quantity: (existing ? existing.quantity : 0) + n, price: Number(p.list_price) || 0, currency: p.currency || 'USD' });
        state.idempotencyKey = null;
        renderCart();
        hub.toast(cartMsg, p.name + ' added to your request.');
      } });
      grid.appendChild(hub.el('article', { class: 'sf-card' }, [
        hub.el('h3', { text: p.name }),
        hub.el('p', { class: 'sf-sku', text: (p.sku || '') + (p.category_code ? ' · ' + p.category_code : '') }),
        hub.el('p', { class: 'sf-price', text: money(p.list_price, p.currency) }),
        hub.el('p', { class: 'sf-avail' + (available > 0 ? ' sf-avail--in' : ''), text: available > 0 ? (available + ' available') : 'Availability on request' }),
        hub.el('div', { class: 'sf-row' }, [qty, add])
      ]));
    });
    catalogHost.appendChild(grid);
  }

  function renderCart() {
    hub.clear(cartLines);
    var lines = Array.from(state.cart.values());
    var units = lines.reduce(function (s, l) { return s + l.quantity; }, 0);
    cartCount.textContent = String(units);
    submitBtn.disabled = lines.length === 0;
    if (!lines.length) { cartTotal.textContent = 'Total: —'; return; }
    lines.forEach(function (l) {
      cartLines.appendChild(hub.el('li', {}, [
        hub.el('span', { text: l.name + ' × ' + l.quantity }),
        hub.el('span', {}, [
          hub.el('strong', { text: money(l.quantity * l.price, l.currency) }),
          hub.el('button', { type: 'button', text: 'Remove', onclick: function () { state.cart.delete(l.id); state.idempotencyKey = null; renderCart(); } })
        ])
      ]));
    });
    var currency = lines[0].currency;
    var total = lines.reduce(function (s, l) { return s + l.quantity * l.price; }, 0);
    cartTotal.textContent = 'Total: ' + money(total, currency);
  }

  function loadCatalog() {
    hub.state(catalogHost, 'loading', 'Loading catalog…');
    hub.api('/api/v1/commerce/store/catalog').then(function (payload) {
      state.catalog = hub.listOf(payload);
      renderCatalog();
    }).catch(function (err) {
      hub.state(catalogHost, 'error', err.status === 401 ? 'Sign in through your customer portal invitation, then reload the store.' : ('Catalog unavailable: ' + err.message));
    });
  }

  function loadOrders() {
    hub.state(ordersHost, 'loading', 'Loading your requests…');
    hub.api('/api/v1/commerce/store/orders').then(function (payload) {
      hub.table(ordersHost, hub.listOf(payload));
    }).catch(function (err) {
      hub.state(ordersHost, 'error', err.status === 401 ? 'Sign in to see your submitted requests.' : ('Orders unavailable: ' + err.message));
    });
  }

  submitBtn.addEventListener('click', function () {
    var lines = Array.from(state.cart.values());
    if (!lines.length) return;
    var currency = lines[0].currency || 'USD';
    if (!state.idempotencyKey) state.idempotencyKey = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : ('sf-' + Date.now());
    submitBtn.disabled = true;
    hub.toast(cartMsg, 'Submitting…');
    hub.api('/api/v1/commerce/store/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': state.idempotencyKey },
      body: JSON.stringify({
        currency: currency,
        lines: lines.map(function (l) { return { itemId: l.id, quantity: l.quantity }; }),
        notes: document.getElementById('sfNotes').value || ''
      })
    }).then(function (result) {
      var ref = result && (result.order_number || result.orderNumber || result.id);
      state.cart.clear(); state.idempotencyKey = null;
      renderCart();
      hub.toast(cartMsg, 'Request ' + (ref || 'submitted') + ' accepted. Track it in the Customer Portal.');
      loadOrders();
    }).catch(function (err) {
      submitBtn.disabled = false;
      var detail = err.body && (err.body.error && (err.body.error.message || err.body.error.code)) ? (err.body.error.message || err.body.error.code) : err.message;
      hub.toast(cartMsg, 'Not submitted: ' + detail, true);
    });
  });

  document.getElementById('sfQuery').addEventListener('input', renderCatalog);
  document.getElementById('sfRefreshOrders').addEventListener('click', loadOrders);

  loadCatalog();
  loadOrders();
  renderCart();
}());
