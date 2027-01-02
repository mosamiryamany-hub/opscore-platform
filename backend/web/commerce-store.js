'use strict';
/* OpsCore Commerce Store — standalone section script.
   No shared kit, no framework, no third-party origin. DOM is built with
   createElement + textContent only. Endpoints and payload shapes are exactly the
   ones the legacy store already calls (/api/v1/commerce/store/catalog|orders). */
(function () {
  'use strict';

  var cartKey = 'opscore.commerce.store.cart.v3';
  var pageSize = 24;
  var locale = document.documentElement.lang || 'en';

  /* localized labels come from /store-locale.js (one dictionary, 23 site locales) */
  function T(key, fallback) {
    var api = window.OpsStoreLocale;
    var value = api && typeof api.t === 'function' ? api.t(key, fallback) : null;
    return value || fallback || key;
  }

  var state = {
    catalog: [],
    cart: new Map(),
    loaded: false,
    query: '',
    category: '',
    sort: 'name',
    visible: pageSize,
    timer: null,
    idempotencyKey: null,
    submitting: false,
    lastFocus: null
  };

  var grid = document.getElementById('csGrid');
  var countEl = document.getElementById('csCount');
  var chipsEl = document.getElementById('csChips');
  var sortEl = document.getElementById('csSort');
  var moreBtn = document.getElementById('csMore');
  var errorEl = document.getElementById('csError');
  var emptyEl = document.getElementById('csEmpty');
  var queryEl = document.getElementById('csQuery');
  var ordersEl = document.getElementById('csOrders');
  var drawer = document.getElementById('csDrawer');
  var cartBtn = document.getElementById('csCartButton');
  var cartCount = document.getElementById('csCartCount');
  var cartCountLabel = document.getElementById('csCartCountLabel');
  var cartLines = document.getElementById('csCartLines');
  var cartTotal = document.getElementById('csCartTotal');
  var cartMsg = document.getElementById('csCartMsg');
  var notesEl = document.getElementById('csNotes');
  var submitBtn = document.getElementById('csSubmit');
  var toastEl = document.getElementById('csToast');
  var toastTimer = null;

  /* ---------- small helpers ---------- */
  function el(tag, attrs, kids) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === undefined || v === null || v === false) return;
        if (k === 'text') node.textContent = String(v);
        else if (k === 'class') node.className = String(v);
        else if (k.indexOf('on') === 0 && typeof v === 'function') node.addEventListener(k.slice(2), v);
        else if (k === 'value') node.value = v;
        else if (k === 'hidden') node.hidden = !!v;
        else if (k === 'disabled') node.disabled = !!v;
        else node.setAttribute(k, String(v));
      });
    }
    (kids || []).forEach(function (kid) {
      if (kid === null || kid === undefined) return;
      node.appendChild(typeof kid === 'string' ? document.createTextNode(kid) : kid);
    });
    return node;
  }
  function clear(node) { while (node && node.firstChild) node.removeChild(node.firstChild); }

  var nf = {};
  function numberFormat() {
    if (!nf.number) {
      try { nf.number = new Intl.NumberFormat(locale); } catch (e) { nf.number = null; }
    }
    return nf.number;
  }
  function money(amount, currency) {
    var value = Number(amount);
    if (!isFinite(value)) return '—';
    try { return new Intl.NumberFormat(locale, { style: 'currency', currency: currency || 'USD' }).format(value); }
    catch (e) { return value.toFixed(2) + ' ' + (currency || ''); }
  }
  function count(n) {
    var f = numberFormat();
    return f ? f.format(n) : String(n);
  }
  function when(value) {
    if (typeof value !== 'string' || value.length < 10 || value.charCodeAt(4) !== 45 || value.charCodeAt(7) !== 45) return String(value || '—');
    var t = Date.parse(value);
    if (!isFinite(t)) return value;
    try { return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(t)); } catch (e) { return value.slice(0, 10); }
  }
  function toast(message, isError) {
    if (!toastEl) return;
    toastEl.textContent = message || '';
    toastEl.className = 'cs-toast' + (message ? ' cs-toast--on' : '') + (isError ? ' cs-toast--error' : '');
    if (toastTimer) clearTimeout(toastTimer);
    if (message) toastTimer = setTimeout(function () { toastEl.className = 'cs-toast'; toastEl.textContent = ''; }, 4200);
  }

  /* ---------- network ---------- */
  function api(path, options) {
    var opts = Object.assign({ credentials: 'include' }, options || {});
    opts.headers = Object.assign({ Accept: 'application/json' }, (options && options.headers) || {});
    return fetch(path, opts).then(function (res) {
      return res.text().then(function (text) {
        var body = null;
        try { body = text ? JSON.parse(text) : null; } catch (e) { body = null; }
        if (!res.ok) {
          var detail = body && (body.error && (body.error.message || body.error.code) || body.error || body.message);
          var err = new Error(String(detail || 'HTTP_' + res.status));
          err.status = res.status;
          throw err;
        }
        return body;
      });
    });
  }
  function listOf(payload) {
    if (Array.isArray(payload)) return payload;
    if (!payload || typeof payload !== 'object') return [];
    var keys = ['data', 'items', 'rows', 'records', 'results', 'list', 'entries'];
    for (var i = 0; i < keys.length; i += 1) {
      var v = payload[keys[i]];
      if (Array.isArray(v)) return v;
      if (v && typeof v === 'object') { var inner = listOf(v); if (inner.length) return inner; }
    }
    return [];
  }
  function explain(err) {
    if (!err) return 'Something went wrong.';
    if (err.status === 401) return 'Sign in to continue: the catalog and your requests need a session.';
    if (err.status === 403) return 'Your role does not include store access.';
    if (err.status === 404) return 'The store is not enabled for this tenant.';
    if (err.status === 429) return 'Too many requests. Try again in a moment.';
    return err.message || 'Request failed.';
  }

  /* ---------- cart persistence ---------- */
  function persistCart() {
    try { window.localStorage.setItem(cartKey, JSON.stringify(Array.from(state.cart.values()))); }
    catch (e) { /* private mode: the cart stays in memory only */ }
  }
  function restoreCart() {
    try {
      var raw = window.localStorage.getItem(cartKey);
      if (!raw) return;
      var rows = JSON.parse(raw);
      if (Array.isArray(rows)) rows.forEach(function (l) { if (l && l.id !== undefined) state.cart.set(l.id, l); });
    } catch (e) { /* ignore malformed storage */ }
  }
  function cartQuantity() { return Array.from(state.cart.values()).reduce(function (s, l) { return s + l.quantity; }, 0); }
  function cartAmount() { return Array.from(state.cart.values()).reduce(function (s, l) { return s + (l.quantity * l.price); }, 0); }
  function cartCurrency() { var first = state.cart.values().next().value; return (first && first.currency) || 'USD'; }

  function renderCart() {
    clear(cartLines);
    var lines = Array.from(state.cart.values());
    var qty = cartQuantity();
    cartCount.textContent = String(qty);
    cartCountLabel.textContent = qty + (qty === 1 ? ' item in cart' : ' items in cart');
    submitBtn.disabled = lines.length === 0 || state.submitting;
    submitBtn.textContent = state.submitting ? 'Submitting…' : T('submit', 'Submit purchase request');
    if (!lines.length) { cartTotal.textContent = T('total', 'Total') + ': —'; return; }
    lines.forEach(function (l) {
      cartLines.appendChild(el('li', { class: 'cs-cart-line' }, [
        el('div', {}, [
          el('div', { class: 'cs-cart-line-name', text: l.name }),
          el('div', { class: 'cs-cart-line-meta', text: (l.sku || '') + ' × ' + l.quantity + ' · ' + money(l.price, l.currency) })
        ]),
        el('button', { type: 'button', class: 'cs-btn cs-btn--ghost', text: 'Remove', 'aria-label': 'Remove ' + l.name,
          onclick: function () {
            state.cart.delete(l.id);
            state.idempotencyKey = null;
            persistCart(); renderCart();
            toast(l.name + ' removed.');
          } })
      ]));
    });
    cartTotal.textContent = T('total', 'Total') + ': ' + money(cartAmount(), cartCurrency());
  }

  function addToCart(product, qty) {
    var existing = state.cart.get(product.id);
    state.cart.set(product.id, {
      id: product.id,
      name: product.name,
      sku: product.sku,
      quantity: (existing ? existing.quantity : 0) + qty,
      price: Number(product.list_price) || 0,
      currency: product.currency || 'USD'
    });
    /* any change to the cart invalidates the idempotency key on purpose: a new
       intent must produce a new order, not replay the previous one. */
    state.idempotencyKey = null;
    persistCart(); renderCart();
    toast(product.name + ' added to your request.');
  }

  /* ---------- catalog ---------- */
  function categories() {
    var seen = {};
    state.catalog.forEach(function (p) { if (p && p.category_code) seen[p.category_code] = true; });
    return Object.keys(seen).sort();
  }
  function renderChips() {
    clear(chipsEl);
    chipsEl.appendChild(el('button', { type: 'button', class: 'cs-chip', text: 'All',
      'aria-pressed': state.category === '' ? 'true' : 'false',
      onclick: function () { state.category = ''; state.visible = pageSize; renderChips(); renderCatalog(); } }));
    categories().forEach(function (code) {
      chipsEl.appendChild(el('button', { type: 'button', class: 'cs-chip', text: code,
        'aria-pressed': state.category === code ? 'true' : 'false',
        onclick: function () { state.category = code; state.visible = pageSize; renderChips(); renderCatalog(); } }));
    });
  }
  function filtered() {
    var q = state.query.trim().toLowerCase();
    var rows = state.catalog.filter(function (p) {
      if (!p) return false;
      if (state.category && p.category_code !== state.category) return false;
      if (!q) return true;
      return [p.name, p.sku, p.category_code].some(function (v) { return String(v || '').toLowerCase().indexOf(q) !== -1; });
    });
    if (state.sort === 'price-asc') rows.sort(function (a, b) { return (Number(a.list_price) || 0) - (Number(b.list_price) || 0); });
    else if (state.sort === 'price-desc') rows.sort(function (a, b) { return (Number(b.list_price) || 0) - (Number(a.list_price) || 0); });
    else rows.sort(function (a, b) { return String(a.name || '').localeCompare(String(b.name || '')); });
    return rows;
  }

  function card(p) {
    var available = Number(p.available_quantity) || 0;
    var qty = el('input', { type: 'number', min: '1', step: '1', value: '1', class: 'cs-qty',
      'aria-label': 'Quantity for ' + (p.name || 'product') });
    var add = el('button', { type: 'button', class: 'cs-btn cs-btn--primary', text: T('add', 'Add'),
      onclick: function () { addToCart(p, Math.max(1, Math.floor(Number(qty.value) || 1))); } });
    return el('article', { class: 'cs-card' }, [
      el('div', { class: 'cs-card-media', 'aria-hidden': 'true', text: String(p.sku || p.category_code || 'OC').slice(0, 6) }),
      el('h3', { class: 'cs-card-title', text: p.name }),
      el('p', { class: 'cs-card-meta', text: (p.sku || '') + (p.category_code ? ' · ' + p.category_code : '') }),
      el('p', { class: 'cs-card-meta', text: available > 0 ? available + ' available' : 'Availability on request' }),
      el('p', { class: 'cs-card-price', text: money(p.list_price, p.currency) }),
      el('div', { class: 'cs-card-actions' }, [qty, add])
    ]);
  }

  function renderCatalog() {
    clear(grid);
    var rows = filtered();
    countEl.textContent = count(rows.length) + (rows.length === 1 ? ' product' : ' products');
    emptyEl.hidden = rows.length !== 0;
    moreBtn.hidden = rows.length <= state.visible;
    var slice = rows.slice(0, state.visible);
    var frag = document.createDocumentFragment();
    slice.forEach(function (p) { frag.appendChild(card(p)); });
    grid.appendChild(frag);
    grid.setAttribute('aria-busy', 'false');
  }

  function loadCatalog() {
    errorEl.hidden = true;
    return api('/api/v1/commerce/store/catalog').then(function (payload) {
      state.catalog = listOf(payload);
      state.loaded = true;
      renderChips();
      renderCatalog();
    }).catch(function (err) {
      state.loaded = false;
      clear(grid);
      countEl.textContent = 'Catalog unavailable';
      errorEl.hidden = false;
      errorEl.textContent = explain(err);
      grid.setAttribute('aria-busy', 'false');
    });
  }

  /* ---------- orders ---------- */
  function renderOrders(rows) {
    clear(ordersEl);
    if (!rows.length) {
      ordersEl.appendChild(el('p', { class: 'cs-state', text: 'No purchase requests yet.' }));
      return;
    }
    rows.forEach(function (o) {
      ordersEl.appendChild(el('div', { class: 'cs-order' }, [
        el('span', { class: 'cs-order-ref', text: o.order_number || o.orderNumber || ('#' + (o.id !== undefined ? o.id : 'new')) }),
        el('span', { class: 'cs-order-status', text: (o.status || 'unknown') + (o.created_at ? ' · ' + when(o.created_at) : '') }),
        el('span', { class: 'cs-order-total', text: money(o.total, o.currency) })
      ]));
    });
  }
  function loadOrders() {
    return api('/api/v1/commerce/store/orders').then(function (payload) {
      renderOrders(listOf(payload));
    }).catch(function (err) {
      clear(ordersEl);
      ordersEl.appendChild(el('p', { class: 'cs-state cs-state--error', text: explain(err) }));
    });
  }

  /* ---------- drawer ---------- */
  function openDrawer() {
    state.lastFocus = document.activeElement;
    drawer.hidden = false;
    cartBtn.setAttribute('aria-expanded', 'true');
    document.body.classList.add('cs-drawer-open');
    var focusable = drawer.querySelector('button, input, textarea, select, a[href]');
    if (focusable) focusable.focus();
  }
  function closeDrawer() {
    drawer.hidden = true;
    cartBtn.setAttribute('aria-expanded', 'false');
    document.body.classList.remove('cs-drawer-open');
    if (state.lastFocus && typeof state.lastFocus.focus === 'function') state.lastFocus.focus();
  }
  function drawerKeydown(event) {
    if (drawer.hidden) return;
    if (event.key === 'Escape') { closeDrawer(); return; }
    if (event.key !== 'Tab') return;
    var nodes = Array.prototype.slice.call(drawer.querySelectorAll('button:not([disabled]), input, textarea, select, a[href]'));
    if (!nodes.length) return;
    var first = nodes[0];
    var last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  }

  /* ---------- submit ---------- */
  function newKey() {
    if (state.idempotencyKey) return state.idempotencyKey;
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      state.idempotencyKey = window.crypto.randomUUID();
    } else if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      var bytes = new Uint8Array(16);
      window.crypto.getRandomValues(bytes);
      state.idempotencyKey = 'cs-' + Array.prototype.map.call(bytes, function (value) { return value.toString(16).padStart(2, '0'); }).join('');
    } else {
      throw new Error('SECURE_RANDOM_UNAVAILABLE');
    }
    return state.idempotencyKey;
  }
  function submitOrder() {
    if (state.submitting || !state.cart.size) return;
    state.submitting = true;
    cartMsg.className = 'cs-state';
    cartMsg.textContent = 'Submitting your request…';
    renderCart();
    var lines = Array.from(state.cart.values());
    api('/api/v1/commerce/store/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Idempotency-Key': newKey() },
      body: JSON.stringify({
        currency: cartCurrency(),
        lines: lines.map(function (l) { return { itemId: l.id, quantity: l.quantity }; }),
        notes: (notesEl && notesEl.value) || ''
      })
    }).then(function (result) {
      state.submitting = false;
      var ref = result && (result.order_number || result.orderNumber || result.id);
      state.cart.clear();
      state.idempotencyKey = null;
      persistCart();
      renderCart();
      if (notesEl) notesEl.value = '';
      cartMsg.textContent = 'Request ' + (ref !== undefined ? ref : 'submitted') + ' accepted.';
      toast('Request ' + (ref !== undefined ? ref : 'submitted') + ' accepted.');
      closeDrawer();
      loadOrders();
    }).catch(function (err) {
      state.submitting = false;
      renderCart();
      cartMsg.className = 'cs-state cs-state--error';
      cartMsg.textContent = 'Not submitted: ' + explain(err);
      toast('Not submitted: ' + explain(err), true);
    });
  }

  /* ---------- wiring ---------- */
  queryEl.addEventListener('input', function () {
    if (state.timer) clearTimeout(state.timer);
    state.timer = setTimeout(function () {
      state.timer = null;
      state.query = queryEl.value || '';
      state.visible = pageSize;
      renderCatalog();
    }, 140);
  });
  document.getElementById('csSearchForm').addEventListener('submit', function (e) { e.preventDefault(); });
  sortEl.addEventListener('change', function () { state.sort = sortEl.value; state.visible = pageSize; renderCatalog(); });
  moreBtn.addEventListener('click', function () { state.visible += pageSize; renderCatalog(); });
  document.getElementById('csRefresh').addEventListener('click', function () { loadOrders(); });
  cartBtn.addEventListener('click', function () { if (drawer.hidden) openDrawer(); else closeDrawer(); });
  document.getElementById('csClose').addEventListener('click', closeDrawer);
  document.addEventListener('keydown', drawerKeydown);
  drawer.addEventListener('click', function (e) { if (e.target === drawer) closeDrawer(); });
  submitBtn.addEventListener('click', submitOrder);
  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
    e.preventDefault();
    queryEl.focus();
  });

  if (window.OpsStoreLocale && typeof window.OpsStoreLocale.onChange === 'function') {
    window.OpsStoreLocale.onChange(function () { renderChips(); renderCatalog(); renderCart(); });
  }

  restoreCart();
  renderCart();
  loadCatalog();
  loadOrders();
})();
