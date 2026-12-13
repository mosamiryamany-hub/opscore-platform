const qs=new URLSearchParams(location.search);
const bootstrapToken=qs.get('token');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function api(p,o={}){const r=await fetch(p,{...o,credentials:'include',headers:{...(o.body?{'content-type':'application/json'}:{}),...(o.headers||{})}});const d=await r.json().catch(()=>null);if(!r.ok)throw Error(d?.error?.code||'REQUEST_FAILED');return d;}
async function bootstrap(){if(!bootstrapToken)return false;const r=await api('/api/v1/portal/exchange',{method:'POST',body:JSON.stringify({token:bootstrapToken})});if(!r?.ok)throw Error('PORTAL_EXCHANGE_FAILED');history.replaceState({},document.title,location.pathname);return true;}
async function load(){try{if(bootstrapToken)await bootstrap();const d=await api('/api/v1/portal/overview');document.getElementById('customer').textContent=d.customer.name;document.getElementById('workOrders').innerHTML=d.workOrders.map(w=>`<div class="notification"><b>${esc(w.number)} — ${esc(w.title)}</b><p>${esc(w.status)} · ${esc(w.priority)} · ${esc(w.site_name||'No site')} · ${Number(w.evidence_count||0)} evidence</p><button data-live-job="${esc(w.id)}">View live job</button></div>`).join('')||'<p>No work orders.</p>';if(d.workOrders[0])await loadLiveJob(d.workOrders[0].id);document.getElementById('appointments').innerHTML=d.appointments.map(a=>`<div class="notification"><b>${esc(a.number)} — ${new Date(a.start_at).toLocaleString()}</b><p>${esc(a.status)} · ${esc(a.site_name||'No site')}</p><button data-reschedule="${esc(a.id)}">Reschedule</button></div>`).join('')||'<p>No appointments.</p>';}catch(e){document.getElementById('msg').textContent=e.message}}
async function loadLiveJob(id){try{const d=await api('/api/v1/portal/work-orders/'+encodeURIComponent(id));document.getElementById('liveJob').innerHTML=`<b>${esc(d.workOrder.number)} · ${esc(d.workOrder.title)}</b><p>Status: ${esc(d.workOrder.status)} · Appointment: ${esc(d.appointment?.status||'—')}</p><p>Evidence files: ${d.attachments?.length||0} · Sign-offs: ${d.signoffs?.length||0}</p>`}catch(e){document.getElementById('msg').textContent=e.message}}
async function reschedule(id){const start=prompt('New start (ISO 8601)');const end=prompt('New end (ISO 8601)');if(!start||!end)return;try{await api('/api/v1/portal/appointments/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify({startAt:start,endAt:end})});await load()}catch(e){document.getElementById('msg').textContent=e.message}}
document.addEventListener('click',e=>{const b=e.target.closest('[data-reschedule]');if(b)reschedule(b.dataset.reschedule);const j=e.target.closest('[data-live-job]');if(j)loadLiveJob(j.dataset.liveJob)});
load();

const commerceState={catalog:[],cart:new Map(),currency:'USD'};
function money(value,currency='USD'){try{return new Intl.NumberFormat(undefined,{style:'currency',currency}).format(Number(value||0))}catch{return Number(value||0).toFixed(2)+' '+currency}}
function renderCatalog(){
 const root=document.getElementById('catalogGrid');if(!root)return;
 if(!commerceState.catalog.length){root.innerHTML='<p class="empty">No published products match these filters.</p>';return;}
 root.innerHTML=commerceState.catalog.map(p=>{const qty=commerceState.cart.get(p.id)?.quantity||0;return '<article class="catalog-card"><div class="catalog-card__top"><span class="catalog-type">'+esc(p.item_type.replace('_',' '))+'</span><span class="catalog-sector">'+esc(p.sector_code)+'</span></div><h3>'+esc(p.name)+'</h3><p class="catalog-sku">'+esc(p.sku)+' · '+esc(p.category_code)+'</p><p class="catalog-description">'+esc(p.description||'Verified catalog listing')+'</p><div class="catalog-meta"><strong>'+money(p.list_price,p.currency)+'</strong><span>'+(Number(p.available_quantity)>0?esc(p.available_quantity)+' available':'Availability on request')+'</span></div><div class="catalog-actions"><label class="sr-only" for="qty-'+esc(p.id)+'">Quantity for '+esc(p.name)+'</label><input id="qty-'+esc(p.id)+'" type="number" min="1" max="9999" step="1" value="'+(qty||1)+'"><button class="btn btn--primary" data-add-item="'+esc(p.id)+'" type="button">'+(qty?'Update basket':'Add to basket')+'</button></div></article>'}).join('');
}
async function loadCatalog(){
 const q=document.getElementById('catalogSearch')?.value.trim()||'',sector=document.getElementById('catalogSector')?.value||'';
 const p=await api('/api/v1/portal/catalog?'+new URLSearchParams({q,sector}));
 commerceState.catalog=p;
 const select=document.getElementById('catalogSector');
 const sectors=[...new Set(p.map(x=>x.sector_code).filter(Boolean))].sort();
 if(select){const current=select.value;select.innerHTML='<option value="">All sectors</option>'+sectors.map(x=>'<option value="'+esc(x)+'">'+esc(x)+'</option>').join('');if(sectors.includes(current))select.value=current;}
 renderCatalog();
}
function renderCart(){
 const lines=[...commerceState.cart.values()],root=document.getElementById('cartLines');
 document.getElementById('cartCount').textContent=String(lines.reduce((n,x)=>n+x.quantity,0));
 if(!lines.length){root.textContent='Your basket is empty.';document.getElementById('placeOrder').disabled=true;return;}
 root.innerHTML=lines.map(x=>'<div class="cart-line"><span>'+esc(x.name)+' × '+x.quantity+'</span><strong>'+money(x.quantity*x.price,x.currency)+'</strong><button type="button" data-remove-item="'+esc(x.id)+'" aria-label="Remove '+esc(x.name)+'">Remove</button></div>').join('');
 document.getElementById('placeOrder').disabled=false;
}
async function loadOrders(){
 const root=document.getElementById('portalOrders');if(!root)return;
 try{const orders=await api('/api/v1/portal/orders');root.innerHTML=orders.length?orders.map(o=>'<article class="order-card"><div><strong>'+esc(o.order_number)+'</strong><span class="order-status">'+esc(o.status)+'</span></div><p>'+esc(o.line_count)+' line items · '+new Date(o.created_at).toLocaleString()+'</p><strong>'+money(o.total,o.currency)+'</strong><button type="button" class="btn btn--sm" data-view-order="'+esc(o.id)+'">View order & tracking</button></article>').join(''):'<p class="empty">No marketplace orders yet.</p>'}catch(e){root.textContent=e.message}
}
async function viewPortalOrder(id){
 const root=document.getElementById('portalOrderDetails');root.textContent='Loading order details…';
 try{
  const d=await api('/api/v1/portal/orders/'+encodeURIComponent(id)),o=d.order;
  const lines=d.lines.map(x=>'<div class="order-line"><span>'+esc(x.sku)+' · '+esc(x.item_name)+' × '+Number(x.quantity)+'</span><strong>'+money(x.line_total,x.currency)+'</strong></div>').join('');
  const events=d.events.map(x=>'<li><strong>'+esc(String(x.to_status||x.event_type).replaceAll('_',' '))+'</strong><time>'+new Date(x.created_at).toLocaleString()+'</time></li>').join('');
  const shipment=d.shipment?'<div class="shipment-panel"><b>'+esc(d.shipment.carrier)+' · '+esc(d.shipment.tracking_number)+'</b><span>'+esc(d.shipment.shipment_status.replaceAll('_',' '))+'</span>'+(d.shipment.tracking_url?'<a href="'+esc(d.shipment.tracking_url)+'" target="_blank" rel="noopener noreferrer">Track shipment</a>':'')+'</div>':'<p class="muted">Shipment details will appear here once the order is dispatched.</p>';
  root.innerHTML='<article class="commerce-panel"><div class="commerce-head"><div><p class="eyebrow">ORDER DETAIL</p><h3>'+esc(o.order_number)+' · '+esc(o.status)+'</h3></div><strong>'+money(o.total,o.currency)+'</strong></div><div class="order-lines">'+lines+'</div><h4>Delivery & tracking</h4>'+shipment+'<h4>Order timeline</h4><ol class="order-timeline">'+events+'</ol></article>';
  root.scrollIntoView({behavior:'smooth',block:'nearest'});
 }catch(e){root.textContent=e.message;}
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-view-order]');if(b)viewPortalOrder(b.dataset.viewOrder);});
async function loadPortalStats(){
 try{const [overview,orders]=await Promise.all([api('/api/v1/portal/overview'),api('/api/v1/portal/orders')]);const root=document.getElementById('portalStats');root.innerHTML='<div><span>Active work orders</span><strong>'+overview.workOrders.length+'</strong></div><div><span>Appointments</span><strong>'+overview.appointments.length+'</strong></div><div><span>Marketplace orders</span><strong>'+orders.length+'</strong></div>'}catch{}
}
document.addEventListener('click',async e=>{
 const add=e.target.closest('[data-add-item]');if(add){const p=commerceState.catalog.find(x=>x.id===add.dataset.addItem),qty=Number(document.getElementById('qty-'+p.id)?.value);if(!p||!Number.isInteger(qty)||qty<1||qty>9999)return;commerceState.cart.set(p.id,{id:p.id,name:p.name,quantity:qty,price:Number(p.list_price),currency:p.currency});renderCart();}
 const remove=e.target.closest('[data-remove-item]');if(remove){commerceState.cart.delete(remove.dataset.removeItem);renderCatalog();renderCart();}
});
document.getElementById('catalogSearch')?.addEventListener('input',()=>{clearTimeout(window.portalCatalogDebounce);window.portalCatalogDebounce=setTimeout(()=>loadCatalog().catch(e=>document.getElementById('catalogGrid').textContent=e.message),250)});
document.getElementById('catalogSector')?.addEventListener('change',()=>loadCatalog().catch(e=>document.getElementById('catalogGrid').textContent=e.message));
document.getElementById('refreshOrders')?.addEventListener('click',()=>loadOrders());
document.getElementById('placeOrder')?.addEventListener('click',async()=>{
 const button=document.getElementById('placeOrder'),message=document.getElementById('cartMessage');button.disabled=true;message.textContent='Submitting your order securely…';
 try{const lines=[...commerceState.cart.values()].map(x=>({itemId:x.id,quantity:x.quantity}));const currencies=new Set([...commerceState.cart.values()].map(x=>x.currency));if(currencies.size!==1)throw Error('Please place separate orders for different currencies.');
 const result=await api('/api/v1/portal/orders',{method:'POST',headers:{'Idempotency-Key':crypto.randomUUID()},body:JSON.stringify({currency:[...currencies][0],lines,notes:document.getElementById('orderNotes').value})});
 commerceState.cart.clear();renderCart();message.textContent='Order '+result.order_number+' submitted successfully.';await loadOrders();await loadPortalStats();
 }catch(e){message.textContent=e.message;button.disabled=false;}
});
Promise.all([loadCatalog(),loadOrders(),loadPortalStats()]).catch(e=>{document.getElementById('cartMessage').textContent=e.message});
