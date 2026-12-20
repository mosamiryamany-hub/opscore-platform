'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const qs = new URLSearchParams(location.search);
  const bootstrapToken = qs.get('token');
  const state = { catalog: [], cart: new Map(), checkoutIdempotencyKey: null, catalogRequest: 0 };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function money(value, currency = 'USD') {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(value || 0)); }
    catch { return Number(value || 0).toFixed(2) + ' ' + currency; }
  }
  async function api(path, options = {}) {
    const response = await fetch(path, {
      ...options,
      credentials: 'include',
      cache: 'no-store',
      headers: { ...(options.body ? { 'content-type': 'application/json' } : {}), ...(options.headers || {}) }
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error?.code || 'REQUEST_FAILED');
    return data;
  }
  async function bootstrap() {
    if (!bootstrapToken) return;
    const result = await api('/api/v1/portal/exchange', { method: 'POST', body: JSON.stringify({ token: bootstrapToken }) });
    if (!result?.ok) throw new Error('PORTAL_EXCHANGE_FAILED');
    history.replaceState({}, document.title, location.pathname);
  }
  function surfaceState(root, stateName, detail) {
    const controller = window.OpscSurfaceState;
    if (!controller || typeof controller.setState !== 'function') {
      throw new Error('SURFACE_STATE_CONTROLLER_UNAVAILABLE');
    }
    return controller.setState(root, stateName, detail);
  }
  function renderCatalog() {
    const root = $('catalogGrid');
    if (!state.catalog.length) {
      surfaceState(root, 'empty', { message: 'No published products match these filters.' });
      return;
    }
    root.innerHTML = state.catalog.map(product => {
      const quantity = state.cart.get(product.id)?.quantity || 0;
      return '<article class="catalog-card">' +
        '<div class="catalog-card__top"><span class="catalog-type">' + esc(String(product.item_type || 'product').replaceAll('_', ' ')) + '</span><span class="catalog-sector">' + esc(product.sector_code) + '</span></div>' +
        '<h3>' + esc(product.name) + '</h3><p class="catalog-sku">' + esc(product.sku) + ' · ' + esc(product.category_code) + '</p>' +
        '<p class="catalog-description">' + esc(product.description || 'Product details available on request.') + '</p>' +
        '<div class="catalog-meta"><strong>' + money(product.list_price, product.currency) + '</strong><span>' + (Number(product.available_quantity) > 0 ? esc(product.available_quantity) + ' available' : 'Availability on request') + '</span></div>' +
        '<div class="catalog-actions"><label class="sr-only" for="qty-' + esc(product.id) + '">Quantity for ' + esc(product.name) + '</label>' +
        '<input id="qty-' + esc(product.id) + '" type="number" min="1" max="9999" step="1" value="' + (quantity || 1) + '">' +
        '<button class="btn btn--primary" data-add-item="' + esc(product.id) + '" type="button">' + (quantity ? 'Update basket' : 'Add to basket') + '</button></div></article>';
    }).join('');
    surfaceState(root, 'ready');
  }
  async function loadCatalog() {
    const root = $('catalogGrid');
    const request = ++state.catalogRequest;
    surfaceState(root, 'loading', { message: 'Loading customer catalogue…' });
    try {
      const query = $('catalogSearch').value.trim();
      const sector = $('catalogSector').value;
      const products = await api('/api/v1/commerce/store/catalog?' + new URLSearchParams({ q: query, sector }));
      if (!Array.isArray(products)) throw new Error('CATALOG_RESPONSE_INVALID');
      if (request !== state.catalogRequest) return;
      state.catalog = products;
    const sectors = [...new Set(products.map(item => item.sector_code).filter(Boolean))].sort();
    const select = $('catalogSector');
    const current = select.value;
    select.innerHTML = '<option value="">All sectors</option>' + sectors.map(value => '<option value="' + esc(value) + '">' + esc(value) + '</option>').join('');
      if (sectors.includes(current)) select.value = current;
      renderCatalog();
    } catch (error) {
      if (request !== state.catalogRequest) return;
      surfaceState(root, 'error', {
        message: error.message || 'Customer catalogue is unavailable.',
        code: error.message || 'CATALOG_UNAVAILABLE',
        retry: () => { loadCatalog().catch(() => {}); }
      });
    }
  }
  function renderCart() {
    const lines = [...state.cart.values()];
    $('cartCount').textContent = String(lines.reduce((sum, line) => sum + line.quantity, 0));
    if (!lines.length) {
      $('cartLines').textContent = 'Your basket is empty.';
      $('placeOrder').disabled = true;
      return;
    }
    $('cartLines').innerHTML = lines.map(line =>
      '<div class="cart-line"><span>' + esc(line.name) + ' × ' + line.quantity + '</span><strong>' +
      money(line.quantity * line.price, line.currency) + '</strong><button type="button" data-remove-item="' +
      esc(line.id) + '" aria-label="Remove ' + esc(line.name) + '">Remove</button></div>'
    ).join('');
    $('placeOrder').disabled = false;
  }

  document.addEventListener('click', event => {
    const add = event.target.closest('[data-add-item]');
    if (add) {
      const product = state.catalog.find(item => item.id === add.dataset.addItem);
      const quantity = Number($('qty-' + product?.id)?.value);
      if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 9999) return;
      state.cart.set(product.id, { id: product.id, name: product.name, quantity, price: Number(product.list_price), currency: product.currency });
      state.checkoutIdempotencyKey = null;
      renderCart();
    }
    const remove = event.target.closest('[data-remove-item]');
    if (remove) { state.cart.delete(remove.dataset.removeItem); state.checkoutIdempotencyKey = null; renderCatalog(); renderCart(); }
  });
  $('catalogSearch').addEventListener('input', () => {
    clearTimeout(window.storeCatalogDebounce);
    window.storeCatalogDebounce = setTimeout(() => loadCatalog(), 250);
  });
  $('catalogSector').addEventListener('change', () => loadCatalog());
  $('placeOrder').addEventListener('click', async () => {
    const button = $('placeOrder');
    const message = $('cartMessage');
    button.disabled = true;
    state.checkoutIdempotencyKey ||= crypto.randomUUID();
    message.textContent = 'Submitting your purchase request…';
    try {
      const lines = [...state.cart.values()].map(line => ({ itemId: line.id, quantity: line.quantity }));
      const currencies = new Set([...state.cart.values()].map(line => line.currency));
      if (currencies.size !== 1) throw new Error('Please place separate orders for different currencies.');
      const result = await api('/api/v1/commerce/store/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': state.checkoutIdempotencyKey },
        body: JSON.stringify({ currency: [...currencies][0], lines, notes: $('orderNotes').value })
      });
      state.cart.clear();
      state.checkoutIdempotencyKey=null;
      renderCart();
      message.innerHTML = 'Purchase request ' + esc(result.order_number) + ' submitted. <a href="/portal.html#orders">Track it in Customer Portal</a>.';
    } catch (error) {
      message.textContent = error.message;
      button.disabled = false;
    }
  });
  async function init() {
    try {
      await bootstrap();
      await loadCatalog();
    } catch (error) {
      $('storeMessage').textContent = error.message === 'REQUEST_FAILED' || error.message === 'PORTAL_TOKEN_INVALID'
        ? 'Please open the Customer Service Portal invitation first, then use the Store link. Your customer session is required.'
        : error.message;
      $('catalogGrid').innerHTML = '<p class="empty">The customer catalogue is unavailable until an authorized customer session is established.</p>';
    }
  }
  renderCart();
  init();
})();
