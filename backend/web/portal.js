'use strict';
(() => {
  const qs = new URLSearchParams(location.search);
  const bootstrapToken = qs.get('token');
  const $ = id => document.getElementById(id);
  const state = { workOrders: [], cases: [], activeCaseId: null, pendingDocumentKey: null, pendingDocumentFingerprint: null, stripe: null, stripeCard: null, paymentIntent: null, currentInvoice: null };
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const tr = (key, fallback, params) => window.OpsCoreI18n?.t(key, params, fallback) || fallback;
  const statusText = value => {
    const keys = {submitted:'statusSubmitted',accepted:'statusAccepted',processing:'statusProcessing',ready_to_ship:'statusReadyToShip',shipped:'statusShipped',delivered:'statusDelivered',cancelled:'statusCancelled',requested:'statusRequested',approved:'statusApproved',rejected:'statusRejected',open:'statusOpen',in_progress:'statusInProgress',waiting_on_customer:'statusWaitingOnCustomer',resolved:'statusResolved',closed:'statusClosed',scheduled:'statusScheduled',confirmed:'statusConfirmed',completed:'statusCompleted',issued:'statusIssued',partially_paid:'statusPartiallyPaid',overdue:'statusOverdue',paid:'statusPaid',void:'statusVoid'};
    const key = keys[String(value || '').toLowerCase()];
    return key ? tr('surfaces.' + key, String(value)) : String(value || '—').replaceAll('_', ' ');
  };
  const priorityText = value => {
    const keys = {low:'priorityLow',normal:'priorityNormal',high:'priorityHigh',urgent:'priorityUrgent'};
    const key = keys[String(value || '').toLowerCase()];
    return key ? tr('surfaces.' + key, String(value)) : String(value || '—');
  };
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
  function surfaceState(root, stateName, detail) {
    const controller = window.OpscSurfaceState;
    if (!controller || typeof controller.setState !== 'function') {
      throw new Error('SURFACE_STATE_CONTROLLER_UNAVAILABLE');
    }
    return controller.setState(root, stateName, detail);
  }
  async function bootstrap() {
    if (!bootstrapToken) return;
    const result = await api('/api/v1/portal/exchange', { method: 'POST', body: JSON.stringify({ token: bootstrapToken }) });
    if (!result?.ok) throw new Error('PORTAL_EXCHANGE_FAILED');
    history.replaceState({}, document.title, location.pathname);
  }
  async function loadLiveJob(id) {
    try {
      const data = await api('/api/v1/portal/work-orders/' + encodeURIComponent(id));
      const liveJob = $('liveJob');
      const heading = document.createElement('b');
      heading.textContent = String(data.workOrder.number ?? '') + ' · ' + String(data.workOrder.title ?? '');
      const status = document.createElement('p');
      status.textContent = 'Status: ' + statusText(data.workOrder.status) +
        ' · Appointment: ' + statusText(data.appointment?.status);
      const evidence = document.createElement('p');
      evidence.textContent = 'Evidence files: ' + String(data.attachments?.length || 0) +
        ' · Sign-offs: ' + String(data.signoffs?.length || 0);
      liveJob.replaceChildren(heading, status, evidence);
    } catch (error) { $('msg').textContent = error.message; }
  }
  async function startPayment(orderId) {
    const message=$('paymentMessage');if(message)message.textContent=tr('surfaces.preparingSecurePayment','Preparing secure payment…');
    try {
      const config=await api('/api/v1/portal/billing/config');
      if(!config.enabled||!config.publishableKey)throw new Error('PAYMENT_PROVIDER_DISABLED');
      if(typeof window.Stripe!=='function')throw new Error('STRIPE_JS_UNAVAILABLE');
      state.stripe=window.Stripe(config.publishableKey);
      const intent=await api('/api/v1/portal/orders/'+encodeURIComponent(orderId)+'/payment-intent',{method:'POST',headers:{'Idempotency-Key':'payment-intent:'+orderId+':'+String(Number(state.currentInvoice.total)-Number(state.currentInvoice.amount_paid))}});
      if(!intent.clientSecret)throw new Error('PAYMENT_CLIENT_SECRET_MISSING');
      state.paymentIntent=intent;
      const mount=$('paymentMount');if(state.stripeCard){try{state.stripeCard.unmount();}catch{}}mount.innerHTML='<div id="stripeCardElement" class="stripe-card-element"></div><button id="confirmStripePayment" class="btn btn--primary" type="button">'+esc(tr('surfaces.confirmCardPayment','Confirm card payment'))+'</button>';
      const elements=state.stripe.elements();
      state.stripeCard=elements.create('card',{hidePostalCode:false});
      state.stripeCard.mount('#stripeCardElement');
      $('confirmStripePayment').addEventListener('click',async()=>{
        const button=$('confirmStripePayment');button.disabled=true;
        try{
          const result=await state.stripe.confirmCardPayment(intent.clientSecret,{payment_method:{card:state.stripeCard}});
          if(result.error)throw new Error(result.error.message||'STRIPE_CONFIRMATION_FAILED');
          if(result.paymentIntent?.status==='succeeded'){
            message.textContent=tr('surfaces.paymentReceivedPendingSettlement','Payment received by Stripe. OpsCore will mark the invoice paid only after the signed settlement webhook is verified.');
            state.stripeCard.unmount();mount.innerHTML='';
            await loadOrders();
          }else message.textContent=tr('surfaces.paymentStatusPending','Payment status: {status}. Settlement is pending the verified webhook.',{status:String(result.paymentIntent?.status||'processing')});
        }catch(error){message.textContent=error.message;button.disabled=false;}
      });
      if(message)message.textContent=tr('surfaces.enterCardDetails','Enter card details below. Payment settlement is confirmed only by the signed Stripe webhook.');
    } catch(error) { if(message)message.textContent=error.message; }
  }
  async function loadOrders() {
    const root = $('portalOrders');
    surfaceState(root, 'loading', { message: tr('surfaces.loadingYourOrders','Loading your orders…') });
    try {
      const orders = await api('/api/v1/portal/orders');
      if (!Array.isArray(orders)) throw new Error('PORTAL_ORDERS_RESPONSE_INVALID');
      if (!orders.length) {
        surfaceState(root, 'empty', { message: tr('surfaces.noOrdersYet','No orders yet.') });
        return;
      }
      root.innerHTML = orders.map(order =>
        '<article class="order-card"><div><strong>' + esc(order.order_number) + '</strong><span class="order-status">' + esc(statusText(order.status)) +
        '</span></div><p>' + esc(order.line_count) + ' line items · ' + new Date(order.created_at).toLocaleString() +
        '</p><strong>' + money(order.total, order.currency) + '</strong><button type="button" class="btn btn--sm" data-view-order="' +
        esc(order.id) + '">'+esc(tr('surfaces.viewOrderAndTracking','View order & tracking'))+'</button></article>'
      ).join('');
      surfaceState(root, 'ready');
    } catch (error) {
      surfaceState(root, 'error', {
        message: tr('surfaces.ordersUnavailable','Orders are unavailable.'),
        code: error.message || 'PORTAL_ORDERS_UNAVAILABLE',
        retry: () => { loadOrders().catch(() => {}); }
      });
    }
  }
  async function viewOrder(id) {
    const root = $('portalOrderDetails');
    surfaceState(root, 'loading', { message: tr('surfaces.loadingOrderDetails','Loading order details…') });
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
      const cancellationPanel='<section class="payment-card"><h4>'+esc(tr('surfaces.orderCancellation','Order cancellation'))+'</h4>'+
        (latestCancellation?'<p>Status: <b>'+esc(statusText(latestCancellation.status))+'</b></p><p>'+esc(latestCancellation.reason)+'</p>'+(latestCancellation.decision_reason?'<p>'+esc(latestCancellation.decision_reason)+'</p>':''):'')+
        (canRequestCancellation?'<label for="cancelReason">'+esc(tr('surfaces.cancellationReason','Why do you need to cancel?'))+'</label><textarea id="cancelReason" rows="3" required maxlength="1000"></textarea><button type="button" class="btn" data-cancel-order="'+esc(id)+'">'+esc(tr('surfaces.requestCancellationReview','Request cancellation review'))+'</button>':'')+
        (data.invoice&&Number(data.invoice.amount_paid)>0?'<p>'+esc(tr('surfaces.refundReviewRequired','Refund review is required before this order can be cancelled.'))+'</p>':'')+'<p id="cancellationMessage" role="status"></p>'+
        (cancellationPending?'<p>'+esc(tr('surfaces.requestAwaitingStaffApproval','Your request is awaiting staff approval.'))+'</p>':'')+'</section>';
      const invoicePanel = data.invoice
        ? '<section class="payment-card"><div class="commerce-head"><div><p class="eyebrow">'+esc(tr('surfaces.invoice','INVOICE'))+'</p><h4>' + esc(data.invoice.number) + ' · ' + esc(statusText(data.invoice.status)) + '</h4></div><strong>' + money(Number(data.invoice.total)-Number(data.invoice.amount_paid), data.invoice.currency) + '</strong></div><p>' + esc(data.invoice.currency) + ' · ' + esc(data.invoice.due_at || 'Due on receipt') + '</p>' +
          (['issued','partially_paid','overdue'].includes(data.invoice.status) && Number(data.invoice.total)>Number(data.invoice.amount_paid) ? '<button type="button" class="btn btn--primary" data-start-payment="' + esc(id) + '">'+esc(tr('surfaces.payInvoiceSecurely','Pay invoice securely'))+'</button><div id="paymentMount"></div><p id="paymentMessage" role="status"></p>' : '') + '</section>'
        : '';
      const packagePanel = (data.packages || []).length
        ? '<h4>'+esc(tr('surfaces.fulfillmentPackages','Fulfillment packages'))+'</h4><div class="package-list">' + data.packages.map(pack =>
          '<article class="shipment-panel"><b>' + esc(pack.package_number) + '</b><span>' + Number(pack.weight_kg) + ' kg · ' +
          pack.lines.map(line => esc(line.sku) + ' × ' + Number(line.quantity)).join(', ') + '</span></article>'
        ).join('') + '</div>'
        : '';
      const trackingUrl = data.shipment ? safeTrackingUrl(data.shipment.tracking_url) : null;
      const shipment = data.shipment
        ? '<div class="shipment-panel"><b>' + esc(data.shipment.carrier) + ' · ' + esc(data.shipment.tracking_number) +
          '</b><span>' + esc(String(data.shipment.shipment_status).replaceAll('_', ' ')) + '</span>' +
          (trackingUrl ? '<a data-shipment-tracking target="_blank" rel="noopener noreferrer">'+esc(tr('surfaces.trackShipment','Track shipment'))+'</a>' : '') + '</div>'
        : '<p class="muted">'+esc(tr('surfaces.shipmentDetailsAfterDispatch','Shipment details will appear here after dispatch.'))+'</p>';
      const notifications = (data.notifications || []).map(notification =>
        '<li class="portal-notification"><strong>' + esc(notification.title) + '</strong><p>' + esc(notification.body) +
        '</p><time>' + new Date(notification.created_at).toLocaleString() + '</time></li>'
      ).join('');
      const notificationPanel = notifications
        ? '<h4>'+esc(tr('surfaces.shipmentNotifications','Shipment notifications'))+'</h4><ul class="portal-notification-list">' + notifications + '</ul>'
        : '';
      root.innerHTML = '<article class="commerce-panel"><div class="commerce-head"><div><p class="eyebrow">'+esc(tr('surfaces.orderDetail','ORDER DETAIL'))+'</p><h3>' +
        esc(order.order_number) + ' · ' + esc(statusText(order.status)) + '</h3></div><strong>' + money(order.total, order.currency) +
        '</strong></div><div class="order-lines">' + lines + '</div>' + packagePanel + '<h4>'+esc(tr('surfaces.deliveryAndTracking','Delivery & tracking'))+'</h4>' + shipment +
        notificationPanel + invoicePanel + cancellationPanel + '<h4>'+esc(tr('surfaces.orderTimeline','Order timeline'))+'</h4><ol class="order-timeline">' + events + '</ol></article>';
      if (trackingUrl) {
        const trackingLink = root.querySelector('[data-shipment-tracking]');
        if (trackingLink) trackingLink.href = trackingUrl.href;
      }
      surfaceState(root, 'ready');
      root.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (error) {
      surfaceState(root, 'error', {
        message: tr('surfaces.orderDetailsUnavailable','Order details are unavailable.'),
        code: error.message || 'PORTAL_ORDER_DETAILS_UNAVAILABLE',
        retry: () => { viewOrder(id).catch(() => {}); }
      });
    }
  }
  async function load() {
    await window.OpsCoreI18n?.ready;
    try {
      await bootstrap();
      const data = await api('/api/v1/portal/overview');
      $('customer').textContent = data.customer.name;
      const portalStats = $('portalStats');
      const workOrderStat = document.createElement('div');
      const workOrderLabel = document.createElement('span');
      workOrderLabel.textContent = tr('surfaces.workOrders', 'Work orders');
      const workOrderCount = document.createElement('strong');
      workOrderCount.textContent = String(data.workOrders.length);
      workOrderStat.append(workOrderLabel, workOrderCount);
      const appointmentStat = document.createElement('div');
      const appointmentLabel = document.createElement('span');
      appointmentLabel.textContent = tr('surfaces.appointments', 'Appointments');
      const appointmentCount = document.createElement('strong');
      appointmentCount.textContent = String(data.appointments.length);
      appointmentStat.append(appointmentLabel, appointmentCount);
      portalStats.replaceChildren(workOrderStat, appointmentStat);
      state.workOrders=data.workOrders||[];
      $('caseWorkOrder').innerHTML='<option value="">'+esc(tr('surfaces.noWorkOrder','No work order'))+'</option>'+state.workOrders.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.number)+' · '+esc(x.title)+'</option>').join('');
      $('workOrders').innerHTML = data.workOrders.map(workOrder =>
        '<article class="notification"><b>' + esc(workOrder.number) + ' — ' + esc(workOrder.title) + '</b>' +
        '<p>' + esc(statusText(workOrder.status)) + ' · ' + esc(priorityText(workOrder.priority)) + ' · ' + esc(workOrder.site_name || 'No site') +
        ' · ' + Number(workOrder.evidence_count || 0) + ' evidence</p><button type="button" data-live-job="' + esc(workOrder.id) +
        '">'+esc(tr('surfaces.viewServiceDetails','View service details'))+'</button></article>'
      ).join('') || '<p>'+esc(tr('surfaces.noWorkOrders','No work orders.'))+'</p>';
      if (data.workOrders[0]) await loadLiveJob(data.workOrders[0].id);
      $('appointments').innerHTML = data.appointments.map(appointment =>
        '<article class="notification"><b>' + esc(appointment.number) + ' — ' + new Date(appointment.start_at).toLocaleString() +
        '</b><p>' + esc(statusText(appointment.status)) + ' · ' + esc(appointment.site_name || 'No site') +
        '</p><button type="button" data-reschedule="' + esc(appointment.id) + '">'+esc(tr('surfaces.requestReschedule','Request reschedule'))+'</button></article>'
      ).join('') || '<p>'+esc(tr('surfaces.noAppointments','No appointments.'))+'</p>';
      await loadOrders();
      await loadCases();
      await loadPortalPreferences();
      await loadPortalDocuments();
    } catch (error) {
      $('msg').textContent = error.message === 'REQUEST_FAILED' || error.message === 'PORTAL_TOKEN_INVALID'
        ? tr('surfaces.customerSessionUnavailable','Your customer session is unavailable. Open the secure invitation link provided by the company.')
        : error.message;
    }
  }



  async function loadPortalDocuments(){
    const docs=await api('/api/v1/portal/documents');
    const root=$('portalDocumentsList');if(!root)return;
    root.innerHTML=docs.length?docs.map(doc=>'<article class="portal-document"><div><b>'+esc(doc.file_name)+'</b><p>'+esc(doc.media_type)+' · '+Number(doc.bytes)+' bytes · SHA-256 '+esc(doc.sha256.slice(0,16))+'…</p></div><a class="btn btn--sm" href="/api/v1/portal/documents/'+encodeURIComponent(doc.id)+'">Download</a></article>').join(''):'<p class="muted">No customer documents uploaded.</p>';
  }
  $('portalDocumentForm')?.addEventListener('submit',async event=>{
    event.preventDefault();const form=event.currentTarget,file=form.elements.namedItem('document').files?.[0];
    if(!file)return;
    const message=$('portalDocumentsMessage'),button=form.querySelector('button');
    if(file.size<=0||file.size>5*1024*1024){message.textContent=tr('surfaces.chooseFileSizeLimit','Choose a file up to 5 MB.');return;}
    const fingerprint=file.name+'|'+file.size+'|'+file.lastModified;if(state.pendingDocumentFingerprint!==fingerprint){state.pendingDocumentFingerprint=fingerprint;state.pendingDocumentKey='portal-document:'+crypto.randomUUID();}
    button.disabled=true;message.textContent=tr('surfaces.uploadingVerifyingDocument','Uploading and verifying file integrity…');
    try{
      const dataUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result||''));reader.onerror=()=>reject(new Error('FILE_READ_FAILED'));reader.readAsDataURL(file);});
      const contentBase64=dataUrl.slice(dataUrl.indexOf(',')+1);
      const ext=file.name.split('.').pop().toLowerCase(),mime={pdf:'application/pdf',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',txt:'text/plain',csv:'text/csv',json:'application/json'}[ext];if(!mime)throw new Error('ATTACHMENT_TYPE_INVALID');
      await api('/api/v1/portal/documents',{method:'POST',headers:{'Idempotency-Key':state.pendingDocumentKey},body:JSON.stringify({fileName:file.name,mediaType:mime,contentBase64})});
      form.reset();state.pendingDocumentKey=null;state.pendingDocumentFingerprint=null;message.textContent=tr('surfaces.documentUploadedVerified','Document uploaded and integrity verified.');await loadPortalDocuments();
    }catch(error){message.textContent=error.message;}
    finally{button.disabled=false;}
  });
  async function loadPortalPreferences(){
    const prefs=await api('/api/v1/portal/preferences');
    const form=$('portalPreferencesForm');if(!form)return;
    for(const [name,value] of Object.entries(prefs)){const field=form.elements.namedItem(name);if(field&&field.type==='checkbox')field.checked=Boolean(value);}
  }
  $('portalPreferencesForm')?.addEventListener('submit',async event=>{
    event.preventDefault();const form=event.currentTarget,body={};
    for(const field of form.querySelectorAll('input[type="checkbox"]'))body[field.name]=field.checked;
    const button=form.querySelector('button');button.disabled=true;
    try{await api('/api/v1/portal/preferences',{method:'PATCH',body:JSON.stringify(body)});$('portalPreferencesMessage').textContent=tr('surfaces.notificationPreferencesSaved','Notification preferences saved.');}
    catch(error){$('portalPreferencesMessage').textContent=error.message;}
    finally{button.disabled=false;}
  });
  async function loadCases() {
    const rows=await api('/api/v1/portal/cases');state.cases=rows;
    $('caseList').innerHTML=rows.map(item=>'<article class="notification"><b>'+esc(item.case_number)+' · '+esc(item.subject)+'</b><p>'+esc(statusText(item.status))+' · '+esc(priorityText(item.priority))+' · '+new Date(item.updated_at).toLocaleString()+'</p><button type="button" data-open-case="'+esc(item.id)+'">'+esc(tr('surfaces.openConversation','Open conversation'))+'</button></article>').join('')||'<p>'+esc(tr('surfaces.noSupportCases','No support cases yet.'))+'</p>';
    if(state.activeCaseId&&rows.some(x=>x.id===state.activeCaseId))await openCase(state.activeCaseId);
  }
  async function openCase(id) {
    const item=await api('/api/v1/portal/cases/'+encodeURIComponent(id));state.activeCaseId=id;
    $('caseDetail').innerHTML='<p><b>'+esc(item.case_number)+' · '+esc(item.subject)+'</b></p><p>Status: '+esc(statusText(item.status))+' · Priority: '+esc(priorityText(item.priority))+'</p><div class="case-messages">'+item.messages.map(m=>'<article class="notification"><b>'+esc(m.sender_type==='customer'?'You':m.sender_type==='staff'?'OpsCore Support':'System')+'</b><p>'+esc(m.body)+'</p><small>'+new Date(m.created_at).toLocaleString()+'</small></article>').join('')+'</div>';
    $('caseReplyForm').hidden=item.status==='closed';
    $('caseReplyBody').value='';
  }
  $('caseForm').addEventListener('submit',async e=>{
    e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;
    try{const values=Object.fromEntries(new FormData(e.target).entries());const created=await api('/api/v1/portal/cases',{method:'POST',headers:{'Idempotency-Key':crypto.randomUUID()},body:JSON.stringify(values)});e.target.reset();state.activeCaseId=created.id;await loadCases();await openCase(created.id);$('msg').textContent=tr('surfaces.supportCaseSubmitted','Support case submitted. Your conversation is available below.');}
    catch(error){$('msg').textContent=error.message;}finally{button.disabled=false;}
  });
  $('caseReplyForm').addEventListener('submit',async e=>{
    e.preventDefault();if(!state.activeCaseId)return;const button=e.target.querySelector('button');button.disabled=true;
    try{await api('/api/v1/portal/cases/'+encodeURIComponent(state.activeCaseId)+'/messages',{method:'POST',headers:{'Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({body:$('caseReplyBody').value})});await openCase(state.activeCaseId);await loadCases();$('msg').textContent=tr('surfaces.replySent','Reply sent.');}
    catch(error){$('msg').textContent=error.message;}finally{button.disabled=false;}
  });
  document.addEventListener('click',event=>{const b=event.target.closest('[data-open-case]');if(b)openCase(b.dataset.openCase).catch(error=>$('msg').textContent=error.message);});
  document.addEventListener('click', async event => {
    const cancel = event.target.closest('[data-cancel-order]');
    if (cancel) {
      const reason = $('cancelReason')?.value?.trim();
      if (!reason) { $('cancelReason')?.focus(); return; }
      cancel.disabled = true;
      try {
        await api('/api/v1/portal/orders/' + encodeURIComponent(cancel.dataset.cancelOrder) + '/cancellation-request', {
          method: 'POST',
          headers: { 'Idempotency-Key': 'cancel-request:' + cancel.dataset.cancelOrder + ':' + crypto.randomUUID() },
          body: JSON.stringify({ reason })
        });
        await viewOrder(cancel.dataset.cancelOrder);
      } catch (error) {
        const status = $('cancellationMessage');
        if (status) status.textContent = error.message;
        cancel.disabled = false;
      }
      return;
    }
    const pay = event.target.closest('[data-start-payment]');
    if (pay) { await startPayment(pay.dataset.startPayment); return; }
    const view = event.target.closest('[data-view-order]');
    if (view) await viewOrder(view.dataset.viewOrder);
  });
  async function reschedule(id) {
    const start = prompt('New start (ISO 8601)');
    const end = prompt('New end (ISO 8601)');
    if (!start || !end) return;
    try {
      await api('/api/v1/portal/appointments/' + encodeURIComponent(id), {
        method: 'PATCH', body: JSON.stringify({ startAt: start, endAt: end })
      });
      await load();
    } catch (error) { $('msg').textContent = error.message; }
  }
  $('refreshOrders')?.addEventListener('click', () => loadOrders());
  document.addEventListener('click', event => {
    const rescheduleButton = event.target.closest('[data-reschedule]');
    if (rescheduleButton) reschedule(rescheduleButton.dataset.reschedule);
    const detailsButton = event.target.closest('[data-live-job]');
    if (detailsButton) loadLiveJob(detailsButton.dataset.liveJob);
  });
  load();
})();
