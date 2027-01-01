'use strict';
/* Storefront v2 — debounced search, abortable catalog refresh, cart restored from storage,
   optimistic quantities and an idempotent submit. Request shape is the legacy store's. */
(function () {
  'use strict';
  var hub = window.OpsHub;
  var state = { catalog: [], cart: new Map(), idempotencyKey: null, timer: null };
  var STORE_KEY = 'opscore.storefront.cart.v2';

  var catalogHost = document.getElementById('sfCatalog');
  var cartLines = document.getElementById('sfCartLines');
  var cartTotal = document.getElementById('sfCartTotal');
  var cartCount = document.getElementById('sfCartCount');
  var cartMsg = document.getElementById('sfCartMsg');
  var submitBtn = document.getElementById('sfSubmit');
  var ordersHost = document.getElementById('sfOrders');
  var locale = document.documentElement.lang || 'en';

  function money(amount, currency) { return hub.money(amount, currency, locale); }

  function persistCart() {
    try { window.localStorage.setItem(STORE_KEY, JSON.stringify(Array.from(state.cart.values()))); }
    catch (e) { /* private mode: the cart simply stays in memory */ }
  }
  function restoreCart() {
    try {
      var raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var rows = JSON.parse(raw);
      if (Array.isArray(rows)) rows.forEach(function (l) { if (l && l.id !== undefined) state.cart.set(l.id, l); });
      state.idempotencyKey = null;
    } catch (e) { /* ignore malformed storage */ }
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
    var frag = document.createDocumentFragment();
    rows.forEach(function (p) {
      var available = Number(p.available_quantity) || 0;
      var qty = hub.el('input', { type: 'number', min: '1', step: '1', value: '1', 'aria-label': 'Quantity for ' + p.name });
      var add = hub.el('button', { type: 'button', class: 'sf-btn', text: 'Add', onclick: function () {
        var n = Math.max(1, Math.floor(Number(qty.value) || 1));
        var existing = state.cart.get(p.id);
        state.cart.set(p.id, {
          id: p.id, name: p.name, sku: p.sku, quantity: (existing ? existing.quantity : 0) + n,
          price: Number(p.list_price) || 0, currency: p.currency || 'USD'
        });
        state.idempotencyKey = null;
        persistCart(); renderCart();
        hub.toast(cartMsg, p.name + ' added to your request.');
      } });
      frag.appendChild(hub.el('article', { class: 'sf-card' }, [
        hub.el('h3', { text: p.name }),
        hub.el('p', { class: 'sf-sku', text: (p.sku || '') + (p.category_code ? ' · ' + p.category_code : '') }),
        hub.el('p', { class: 'sf-price', text: money(p.list_price, p.currency) }),
        hub.el('p', { class: 'sf-avail' + (available > 0 ? ' sf-avail--in' : ''), text: available > 0 ? (available + ' available') : 'Availability on request' }),
        hub.el('div', { class: 'sf-row' }, [qty, add])
      ]));
    });
    catalogHost.appendChild(frag);
  }

  function renderCart() {
    hub.clear(cartLines);
    var lines = Array.from(state.cart.values());
    cartCount.textContent = String(lines.reduce(function (s, l) { return s + l.quantity; }, 0));
    submitBtn.disabled = lines.length === 0;
    if (!lines.length) { cartTotal.textContent = 'Total: —'; return; }
    lines.forEach(function (l) {
      cartLines.appendChild(hub.el('li', {}, [
        hub.el('span', { text: l.name + ' × ' + l.quantity }),
        hub.el('span', {}, [
          hub.el('strong', { text: money(l.quantity * l.price, l.currency) }),
          hub.el('button', { type: 'button', text: 'Remove', onclick: function () { state.cart.delete(l.id); state.idempotencyKey = null; persistCart(); renderCart(); } })
        ])
      ]));
    });
    var currency = lines[0].currency;
    var total = lines.reduce(function (s, l) { return s + l.quantity * l.price; }, 0);
    cartTotal.textContent = 'Total: ' + money(total, currency);
  }

  function loadCatalog() {
    hub.state(catalogHost, 'loading', 'Loading catalog…');
    hub.get('/api/v1/commerce/store/catalog').then(function (payload) {
      state.catalog = hub.listOf(payload);
      state.cart.forEach(function (line) {
        var hit = state.catalog.find(function (p) { return String(p.id) === String(line.id); });
        if (hit) { line.price = Number(hit.list_price) || line.price; line.name = hit.name || line.name; }
      });
      renderCatalog(); renderCart();
    }).catch(function (err) {
      hub.state(catalogHost, 'error', err.status === 401 ? 'Sign in through your customer portal invitation, then reload the store.' : ('Catalog unavailable: ' + err.message));
    });
  }

  function loadOrders() {
    hub.state(ordersHost, 'loading', 'Loading your requests…');
    hub.get('/api/v1/commerce/store/orders').then(function (payload) {
      hub.table(ordersHost, hub.listOf(payload), { label: 'Submitted requests', emptyText: 'No requests yet.' });
    }).catch(function (err) {
      hub.state(ordersHost, 'error', err.status === 401 ? 'Sign in to see your submitted requests.' : ('Orders unavailable: ' + err.message));
    });
  }

  function secureIdempotencyKey() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') return window.crypto.randomUUID();
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      var bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      return 'sf-' + Array.prototype.map.call(bytes, function (value) { return value.toString(16).padStart(2, '0'); }).join('');
    }
    throw new Error('SECURE_RANDOM_UNAVAILABLE');
  }

  submitBtn.addEventListener('click', function () {
    var lines = Array.from(state.cart.values());
    if (!lines.length) return;
    var currency = lines[0].currency || 'USD';
    if (!state.idempotencyKey) state.idempotencyKey = secureIdempotencyKey();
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
      persistCart(); renderCart();
      hub.invalidate('/api/v1/commerce/store/orders');
      hub.toast(cartMsg, 'Request ' + (ref || 'submitted') + ' accepted. Track it in the Customer Portal.');
      loadOrders();
    }).catch(function (err) {
      submitBtn.disabled = false;
      var detail = err.body && (err.body.error && (err.body.error.message || err.body.error.code)) ? (err.body.error.message || err.body.error.code) : err.message;
      hub.toast(cartMsg, 'Not submitted: ' + detail, true);
    });
  });

  /* debounce: one filter pass per pause, not one per keystroke */
  document.getElementById('sfQuery').addEventListener('input', function () {
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(function () { state.timer = null; renderCatalog(); }, 140);
  });
  document.getElementById('sfRefreshOrders').addEventListener('click', function () { hub.invalidate('/api/v1/commerce/store/orders'); loadOrders(); });

  restoreCart();
  loadCatalog();
  loadOrders();
  renderCart();
}());
