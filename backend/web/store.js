'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const qs = new URLSearchParams(location.search);
  const bootstrapToken = qs.get('token');
  const state = { catalog: [], cart: new Map(), stripe: null, stripeCard: null, paymentIntent: null, currentInvoice: null, checkoutIdempotencyKey: null };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function money(value, currency = 'USD') {
    try { return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(Number(value || 0)); }
    catch { return Number(value || 0).toFixed(2) + ' ' + currency; }
  }
  function safeTrackingUrl(value) {
    try {
      const url = new URL(String(value || ''));
      if (url.protocol !== 'https:' || url.username || url.password) return null;
      return url;
    } catch { return null; }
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
  function renderCatalog() {
    const root = $('catalogGrid');
    if (!state.catalog.length) {
      root.innerHTML = '<p class="empty">No published products match these filters.</p>';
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
  }
  async function loadCatalog() {
    const query = $('catalogSearch').value.trim();
    const sector = $('catalogSector').value;
    const products = await api('/api/v1/portal/catalog?' + new URLSearchParams({ q: query, sector }));
    state.catalog = products;
    const sectors = [...new Set(products.map(item => item.sector_code).filter(Boolean))].sort();
    const select = $('catalogSector');
    const current = select.value;
    select.innerHTML = '<option value="">All sectors</option>' + sectors.map(value => '<option value="' + esc(value) + '">' + esc(value) + '</option>').join('');
    if (sectors.includes(current)) select.value = current;
    renderCatalog();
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

  async function startPayment(orderId) {
    const message=$('paymentMessage');if(message)message.textContent='Preparing secure payment…';
    try {
      const config=await api('/api/v1/portal/billing/config');
      if(!config.enabled||!config.publishableKey)throw new Error('PAYMENT_PROVIDER_DISABLED');
      if(typeof window.Stripe!=='function')throw new Error('STRIPE_JS_UNAVAILABLE');
      state.stripe=window.Stripe(config.publishableKey);
      const intent=await api('/api/v1/portal/orders/'+encodeURIComponent(orderId)+'/payment-intent',{method:'POST',headers:{'Idempotency-Key':'payment-intent:'+orderId+':'+String(Number(state.currentInvoice.total)-Number(state.currentInvoice.amount_paid))}});
      if(!intent.clientSecret)throw new Error('PAYMENT_CLIENT_SECRET_MISSING');
      state.paymentIntent=intent;
      const mount=$('paymentMount');if(state.stripeCard){try{state.stripeCard.unmount();}catch{}}mount.innerHTML='<div id="stripeCardElement" class="stripe-card-element"></div><button id="confirmStripePayment" class="btn btn--primary" type="button">Confirm card payment</button>';
      const elements=state.stripe.elements();
      state.stripeCard=elements.create('card',{hidePostalCode:false});
      state.stripeCard.mount('#stripeCardElement');
      $('confirmStripePayment').addEventListener('click',async()=>{
        const button=$('confirmStripePayment');button.disabled=true;
        try{
          const result=await state.stripe.confirmCardPayment(intent.clientSecret,{payment_method:{card:state.stripeCard}});
          if(result.error)throw new Error(result.error.message||'STRIPE_CONFIRMATION_FAILED');
          if(result.paymentIntent?.status==='succeeded'){
            message.textContent='Payment received by Stripe. OpsCore will mark the invoice paid only after the signed settlement webhook is verified.';
            state.stripeCard.unmount();mount.innerHTML='';
            await loadOrders();
          }else message.textContent='Payment status: '+String(result.paymentIntent?.status||'processing')+'. Settlement is pending the verified webhook.';
        }catch(error){message.textContent=error.message;button.disabled=false;}
      });
      if(message)message.textContent='Enter card details below. Payment settlement is confirmed only by the signed Stripe webhook.';
    } catch(error) { if(message)message.textContent=error.message; }
  }
  async function loadOrders() {
    const root = $('portalOrders');
    try {
      const orders = await api('/api/v1/portal/orders');
      root.innerHTML = orders.length ? orders.map(order =>
        '<article class="order-card"><div><strong>' + esc(order.order_number) + '</strong><span class="order-status">' + esc(order.status) +
        '</span></div><p>' + esc(order.line_count) + ' line items · ' + new Date(order.created_at).toLocaleString() +
        '</p><strong>' + money(order.total, order.currency) + '</strong><button type="button" class="btn btn--sm" data-view-order="' +
        esc(order.id) + '">View order & tracking</button></article>'
      ).join('') : '<p class="empty">No orders yet.</p>';
    } catch (error) { root.textContent = error.message; }
  }
  async function viewOrder(id) {
    const root = $('portalOrderDetails');
    root.textContent = 'Loading order details…';
    try {
      const data = await api('/api/v1/portal/orders/' + encodeURIComponent(id));
      const order = data.order;
      const lines = data.lines.map(line => '<div class="order-line"><span>' + esc(line.sku) + ' · ' + esc(line.item_name) +
        ' × ' + Number(line.quantity) + '</span><strong>' + money(line.line_total, line.currency) + '</strong></div>').join('');
      const events = data.events.map(event => '<li><strong>' + esc(String(event.to_status || event.event_type).replaceAll('_', ' ')) +
        '</strong><time>' + new Date(event.created_at).toLocaleString() + '</time></li>').join('');
      state.currentInvoice=data.invoice||null;

      const latestCancellation=(data.cancellationRequests||[])[0]||null;
      const cancellationPending=latestCancellation?.status==='requested';
      const canRequestCancellation=['submitted','accepted','processing'].includes(data.order.status)&&!cancellationPending&&!(data.invoice&&Number(data.invoice.amount_paid)>0);
      const cancellationPanel='<section class="payment-card"><h4>Order cancellation</h4>'+
        (latestCancellation?'<p>Status: <b>'+esc(latestCancellation.status)+'</b></p><p>'+esc(latestCancellation.reason)+'</p>'+(latestCancellation.decision_reason?'<p>'+esc(latestCancellation.decision_reason)+'</p>':''):'')+
        (canRequestCancellation?'<label for="cancelReason">Why do you need to cancel?</label><textarea id="cancelReason" rows="3" required maxlength="1000"></textarea><button type="button" class="btn" data-cancel-order="'+esc(id)+'">Request cancellation review</button>':'')+
        (data.invoice&&Number(data.invoice.amount_paid)>0?'<p>Refund review is required before this order can be cancelled.</p>':'')+'<p id="cancellationMessage" role="status"></p>'+
        (cancellationPending?'<p>Your request is awaiting staff approval.</p>':'')+'</section>';
      const invoicePanel = data.invoice
        ? '<section class="payment-card"><div class="commerce-head"><div><p class="eyebrow">INVOICE</p><h4>' + esc(data.invoice.number) + ' · ' + esc(data.invoice.status) + '</h4></div><strong>' + money(Number(data.invoice.total)-Number(data.invoice.amount_paid), data.invoice.currency) + '</strong></div><p>' + esc(data.invoice.currency) + ' · ' + esc(data.invoice.due_at || 'Due on receipt') + '</p>' +
          (['issued','partially_paid','overdue'].includes(data.invoice.status) && Number(data.invoice.total)>Number(data.invoice.amount_paid) ? '<button type="button" class="btn btn--primary" data-start-payment="' + esc(id) + '">Pay invoice securely</button><div id="paymentMount"></div><p id="paymentMessage" role="status"></p>' : '') + '</section>'
        : '';
      const packagePanel = (data.packages || []).length
        ? '<h4>Fulfillment packages</h4><div class="package-list">' + data.packages.map(pack =>
          '<article class="shipment-panel"><b>' + esc(pack.package_number) + '</b><span>' + Number(pack.weight_kg) + ' kg · ' +
          pack.lines.map(line => esc(line.sku) + ' × ' + Number(line.quantity)).join(', ') + '</span></article>'
        ).join('') + '</div>'
        : '';
      const trackingUrl = data.shipment ? safeTrackingUrl(data.shipment.tracking_url) : null;
      const shipment = data.shipment
        ? '<div class="shipment-panel"><b>' + esc(data.shipment.carrier) + ' · ' + esc(data.shipment.tracking_number) +
          '</b><span>' + esc(String(data.shipment.shipment_status).replaceAll('_', ' ')) + '</span>' +
          (trackingUrl ? '<a data-shipment-tracking target="_blank" rel="noopener noreferrer">Track shipment</a>' : '') + '</div>'
        : '<p class="muted">Shipment details will appear here after dispatch.</p>';
      const notifications = (data.notifications || []).map(notification =>
        '<li class="portal-notification"><strong>' + esc(notification.title) + '</strong><p>' + esc(notification.body) +
        '</p><time>' + new Date(notification.created_at).toLocaleString() + '</time></li>'
      ).join('');
      const notificationPanel = notifications
        ? '<h4>Shipment notifications</h4><ul class="portal-notification-list">' + notifications + '</ul>'
        : '';
      root.innerHTML = '<article class="commerce-panel"><div class="commerce-head"><div><p class="eyebrow">ORDER DETAIL</p><h3>' +
        esc(order.order_number) + ' · ' + esc(order.status) + '</h3></div><strong>' + money(order.total, order.currency) +
        '</strong></div><div class="order-lines">' + lines + '</div>' + packagePanel + '<h4>Delivery & tracking</h4>' + shipment +
        notificationPanel + invoicePanel + cancellationPanel + '<h4>Order timeline</h4><ol class="order-timeline">' + events + '</ol></article>';
      if (trackingUrl) {
        const trackingLink = root.querySelector('[data-shipment-tracking]');
        if (trackingLink) trackingLink.href = trackingUrl.href;
      }
      root.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (error) { root.textContent = error.message; }
  }
  document.addEventListener('click', async event => {
    const cancel=event.target.closest('[data-cancel-order]');if(cancel){const reason=$('cancelReason')?.value?.trim();if(!reason){$('cancelReason')?.focus();return;}cancel.disabled=true;try{await api('/api/v1/portal/orders/'+encodeURIComponent(cancel.dataset.cancelOrder)+'/cancellation-request',{method:'POST',headers:{'Idempotency-Key':'cancel-request:'+cancel.dataset.cancelOrder+':'+crypto.randomUUID()},body:JSON.stringify({reason})});await viewOrder(cancel.dataset.cancelOrder);}catch(error){const status=$('cancellationMessage');if(status)status.textContent=error.message;cancel.disabled=false;}return;}
    const pay=event.target.closest('[data-start-payment]');if(pay){await startPayment(pay.dataset.startPayment);return;}
    const add = event.target.closest('[data-add-item]');
    if (add) {
      const product = state.catalog.find(item => item.id === add.dataset.addItem);
      const quantity = Number($('qty-' + product?.id)?.value);
      if (!product || !Number.isInteger(quantity) || quantity < 1 || quantity > 9999) return;
      state.cart.set(product.id, { id: product.id, name: product.name, quantity, price: Number(product.list_price), currency: product.currency });
      state.checkoutIdempotencyKey=null;
      renderCart();
    }
    const remove = event.target.closest('[data-remove-item]');
    if (remove) { state.cart.delete(remove.dataset.removeItem); state.checkoutIdempotencyKey=null; renderCatalog(); renderCart(); }
    const view = event.target.closest('[data-view-order]');
    if (view) await viewOrder(view.dataset.viewOrder);
  });
  $('catalogSearch').addEventListener('input', () => {
    clearTimeout(window.storeCatalogDebounce);
    window.storeCatalogDebounce = setTimeout(() => loadCatalog().catch(error => { $('catalogGrid').textContent = error.message; }), 250);
  });
  $('catalogSector').addEventListener('change', () => loadCatalog().catch(error => { $('catalogGrid').textContent = error.message; }));
  $('refreshOrders').addEventListener('click', loadOrders);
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
      const result = await api('/api/v1/portal/orders', {
        method: 'POST',
        headers: { 'Idempotency-Key': state.checkoutIdempotencyKey },
        body: JSON.stringify({ currency: [...currencies][0], lines, notes: $('orderNotes').value })
      });
      state.cart.clear();
      state.checkoutIdempotencyKey=null;
      renderCart();
      message.textContent = 'Purchase request ' + result.order_number + ' submitted.';
      await loadOrders();
    } catch (error) {
      message.textContent = error.message;
      button.disabled = false;
    }
  });
  async function init() {
    try {
      await bootstrap();
      await Promise.all([loadCatalog(), loadOrders()]);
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
