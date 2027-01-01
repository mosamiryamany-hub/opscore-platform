'use strict';
function setHeading(id,tag){var el=document.getElementById(id);if(!el||el.tagName.toLowerCase()===tag)return;var next=document.createElement(tag);for(var i=0;i<el.attributes.length;i++){next.setAttribute(el.attributes[i].name,el.attributes[i].value);}while(el.firstChild)next.appendChild(el.firstChild);el.replaceWith(next);}
(()=>{
 const $=id=>document.getElementById(id),esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const tr=(key,fallback,params)=>window.OpsCoreI18n?.t(key,params,fallback)||fallback;
 const statusText=value=>{const keys={draft:'statusDraft',submitted:'statusSubmitted',approved:'statusApproved',rejected:'statusRejected',received:'statusReceived',partially_received:'statusPartiallyReceived',cancelled:'statusCancelled',open:'statusOpen',posted:'statusPosted',active:'statusActive',pending:'statusPending'};const key=keys[String(value||'').toLowerCase()];return key?tr('surfaces.'+key,String(value)):String(value||'—').replaceAll('_',' ');};
 const state={identity:null,warehouses:[],bins:[],items:[],suppliers:[],stock:[],orders:[],cycleCounts:[],activeCycleCount:null};
 function msg(t,kind=''){const el=$('message');el.textContent=t||'';el.className='sc-message '+kind;}
 function surfaceState(root,stateName,detail){const controller=window.OpscSurfaceState;if(!controller||typeof controller.setState!=='function')throw new Error('SURFACE_STATE_CONTROLLER_UNAVAILABLE');return controller.setState(root,stateName,detail);}
 async function api(path,options={}){
  const headers={...(options.body?{'content-type':'application/json'}:{}),...(options.headers||{})};
  if(options.method&&options.method!=='GET'&&!headers['Idempotency-Key'])headers['Idempotency-Key']=crypto.randomUUID();
  const r=await fetch(path,{...options,headers,credentials:'same-origin',cache:'no-store'}),d=await r.json().catch(()=>null);
  if(!r.ok){const e=new Error(d?.error?.code||d?.error?.message||'REQUEST_FAILED');e.status=r.status;throw e;}return d;
 }
 const formData=(form)=>Object.fromEntries(new FormData(form).entries());
 const num=(v)=>v===''||v==null?undefined:Number(v);
 const select=(id,rows,placeholder,labelFn)=>{const el=$(id),old=el.value;el.innerHTML='<option value="">'+esc(placeholder)+'</option>'+rows.map(x=>'<option value="'+esc(x.id)+'">'+esc(labelFn(x))+'</option>').join('');if(rows.some(x=>x.id===old))el.value=old;};
 async function load(){
  const cycleRoot=$('cycleCountList');
  surfaceState(cycleRoot,'loading',{message:'Refreshing tenant-scoped warehouse data…'});
  msg(tr('surfaces.refreshingSupplyData','Refreshing tenant-scoped supply data…'));
  try{
  const [warehouses,bins,items,suppliers,stock,orders,cycleCounts]=await Promise.all([
   api('/api/v1/supply/warehouses'),api('/api/v1/supply/bins'),api('/api/v1/supply/items'),api('/api/v1/supply/suppliers'),api('/api/v1/supply/stock'),api('/api/v1/supply/purchase-orders'),api('/api/v1/supply/cycle-counts')
  ]);
  Object.assign(state,{warehouses,bins,items,suppliers,stock,orders,cycleCounts});
  select('transferItem',items,'Choose item',x=>x.sku+' · '+x.name);select('stockItem',items,'Choose item',x=>x.sku+' · '+x.name);select('offerItem',items,'Choose item',x=>x.sku+' · '+x.name);select('poItem',items,'Choose item',x=>x.sku+' · '+x.name);
  select('stockWarehouse',warehouses,'Choose warehouse',x=>x.warehouse_code+' · '+x.name);select('transferFromWarehouse',warehouses,'Source warehouse',x=>x.warehouse_code+' · '+x.name);select('transferToWarehouse',warehouses,'Destination warehouse',x=>x.warehouse_code+' · '+x.name);select('binWarehouse',warehouses,'Choose warehouse',x=>x.warehouse_code+' · '+x.name);select('receiptWarehouse',warehouses,'Choose warehouse',x=>x.warehouse_code+' · '+x.name);
  select('cycleCountWarehouse',warehouses,'Choose warehouse',x=>x.warehouse_code+' · '+x.name);select('cycleCountItem',items,'Choose item',x=>x.sku+' · '+x.name);  select('offerSupplier',suppliers,'Choose supplier',x=>x.supplier_code+' · '+x.name);select('poSupplier',suppliers,'Choose supplier',x=>x.supplier_code+' · '+x.name);
  select('receiptPo',orders.filter(x=>['approved','partially_received'].includes(x.status)),'Choose approved PO',x=>x.po_number+' · '+x.status);
  render();
  msg(tr('surfaces.supplyDataRefreshed','Supply data refreshed. All records are scoped to {organizationName}.',{organizationName:state.identity?.organization?.name||'the active organization'}),'success');
  }catch(error){
   surfaceState(cycleRoot,'error',{message:tr('surfaces.warehouseDataUnavailable','Warehouse data is unavailable. Try again.'),code:error.message||'WAREHOUSE_DATA_UNAVAILABLE',retry:()=>{load().catch(()=>{});}});
   throw error;
  }
 }
 function render(){
  $('metrics').innerHTML=[[tr('surfaces.warehouses','Warehouses'),state.warehouses.length],[tr('surfaces.inventoryItems','Inventory items'),state.items.length],[tr('surfaces.suppliers','Suppliers'),state.suppliers.length],[tr('surfaces.trackedStockLines','Tracked stock lines'),state.stock.length],[tr('surfaces.openPurchaseOrders','Open purchase orders'),state.orders.filter(x=>!['received','cancelled'].includes(x.status)).length]].map(([k,v])=>'<div class="sc-metric"><span>'+k+'</span><strong>'+v+'</strong></div>').join('');
  $('stockCount').textContent=state.stock.length+' '+tr('surfaces.lines','lines');$('itemCount').textContent=state.items.length+' '+tr('surfaces.items','items');
  $('stockRows').innerHTML=state.stock.length?state.stock.map(x=>'<tr><td><b>'+esc(x.sku)+'</b><small>'+esc(x.item_name)+'</small></td><td>'+esc(x.sector_code)+'</td><td>'+esc(x.warehouse_code)+' / '+esc(x.bin_code||'—')+'</td><td>'+Number(x.on_hand)+'</td><td>'+Number(x.reserved)+'</td><td><b>'+Math.max(0,Number(x.on_hand)-Number(x.reserved))+'</b></td></tr>').join(''):'<tr><td colspan="6">'+esc(tr('surfaces.noStockRecorded','No stock recorded.'))+'</td></tr>';
  $('itemRows').innerHTML=state.items.map(x=>'<tr><td>'+esc(x.sku)+'</td><td><b>'+esc(x.name)+'</b></td><td>'+esc(x.sector_code)+'</td><td>'+esc(x.item_type)+'</td></tr>').join('')||'<tr><td colspan="4">'+esc(tr('surfaces.noInventoryItems','No inventory items.'))+'</td></tr>';
  $('warehouseCards').innerHTML=state.warehouses.map(x=>'<article class="sc-mini-card"><span>'+esc(x.warehouse_code)+'</span><h3>'+esc(x.name)+'</h3><p>'+esc(x.sector_code)+' · '+esc(x.country_code)+' · '+esc(x.timezone)+'</p><strong>'+Number(x.bin_count||0)+' '+tr('surfaces.bins','bins')+' · '+Number(x.stock_units||0)+' '+tr('surfaces.units','units')+'</strong></article>').join('')||'<p class="muted">'+esc(tr('surfaces.noWarehousesRegistered','No warehouses registered.'))+'</p>';
  $('supplierCards').innerHTML=state.suppliers.map(x=>'<article class="sc-mini-card"><span>'+esc(x.supplier_code)+'</span><h3>'+esc(x.name)+'</h3><p>'+esc(x.country_code)+' · '+esc(x.email||tr('surfaces.noEmail','No email'))+'</p><strong>'+Number(x.offered_items||0)+' '+tr('surfaces.activeOffers','active offers')+'</strong></article>').join('')||'<p class="muted">'+esc(tr('surfaces.noSuppliersRegistered','No suppliers registered.'))+'</p>';
  $('purchaseOrders').innerHTML=state.orders.map(x=>'<article class="sc-po"><div><b>'+esc(x.po_number)+'</b><span class="sc-status">'+esc(statusText(x.status))+'</span></div><p>'+esc(x.supplier_name)+' · '+money(x.subtotal,x.currency)+' · '+Number(x.line_count)+' '+tr('surfaces.lines','lines')+'</p><div class="sc-po-actions">'+(['draft','submitted'].includes(x.status)&&['owner','admin'].includes(state.identity?.role)?'<button data-approve-po="'+esc(x.id)+'" class="btn btn--sm">'+esc(tr('surfaces.approve','Approve'))+'</button>':'')+'</div></article>').join('')||'<p class="muted">'+esc(tr('surfaces.noPurchaseOrders','No purchase orders.'))+'</p>';


  renderCycleCountList();
 }
 function money(v,c){try{return new Intl.NumberFormat(undefined,{style:'currency',currency:c||'USD'}).format(Number(v||0))}catch{return Number(v||0).toFixed(2)+' '+(c||'USD')}}
 async function submit(form,path,build=(v)=>v,success='Saved successfully.'){
  const b=form.querySelector('button[type=submit]');b.disabled=true;
  try{await api(path,{method:'POST',body:JSON.stringify(build(formData(form)))});form.reset();msg(success,'success');await load();}
  catch(e){msg(e.message,'error');}finally{b.disabled=false;}
 }
 $('loginForm').addEventListener('submit',async e=>{e.preventDefault();const b=e.target.querySelector('button');b.disabled=true;try{await api('/api/v1/auth/login',{method:'POST',body:JSON.stringify(formData(e.target))});await establish();}catch(err){$('loginMessage').textContent=err.message;}finally{b.disabled=false;}});
 async function establish(){await window.OpsCoreI18n?.ready;try{state.identity=await api('/api/v1/me');$('identity').textContent=(state.identity.organization?.name||'Organization')+' · '+(state.identity.role||'member');$('loginPanel').hidden=true;$('appPanel').hidden=false;setHeading('scLoginTitle','h2');setHeading('scAppTitle','h1');await load();}catch(e){$('loginPanel').hidden=false;$('appPanel').hidden=true;setHeading('scLoginTitle','h1');setHeading('scAppTitle','h2');if(e.status!==401)$('loginMessage').textContent=e.message;}}
 $('itemForm').addEventListener('submit',e=>{e.preventDefault();submit(e.target,'/api/v1/supply/items',v=>({...v,listPrice:0,reorderPoint:Number(v.reorderPoint||0),published:false}), tr('surfaces.inventoryItemCreated','Inventory item created.'))});
 $('warehouseForm').addEventListener('submit',e=>{e.preventDefault();submit(e.target,'/api/v1/supply/warehouses',v=>v,tr('surfaces.warehouseRegistered','Warehouse registered.'))});
 $('binForm').addEventListener('submit',e=>{e.preventDefault();submit(e.target,'/api/v1/supply/bins',v=>({...v,capacityUnits:num(v.capacityUnits)}),tr('surfaces.storageBinCreated','Storage bin created.'))});
 $('supplierForm').addEventListener('submit',e=>{e.preventDefault();submit(e.target,'/api/v1/supply/suppliers',v=>v,tr('surfaces.supplierRegistered','Supplier registered.'))});
 $('offerForm').addEventListener('submit',e=>{e.preventDefault();submit(e.target,'/api/v1/supply/supplier-offers',v=>({...v,unitPrice:Number(v.unitPrice),leadDays:Number(v.leadDays||0),minimumOrderQty:Number(v.minimumOrderQty||1)}),tr('surfaces.supplierOfferPublished','Supplier offer published.'))});
 $('stockForm').addEventListener('submit',e=>{e.preventDefault();submit(e.target,'/api/v1/supply/stock/adjust',v=>({...v,quantityDelta:Number(v.quantityDelta)}),tr('surfaces.stockMovementPosted','Stock movement posted.'))});
 $('transferForm').addEventListener('submit',e=>{e.preventDefault();if(e.target.elements.fromWarehouseId.value===e.target.elements.toWarehouseId.value){msg(tr('surfaces.chooseDifferentWarehouses','Choose two different warehouse locations.'),'error');return;}submit(e.target,'/api/v1/supply/stock/transfer',v=>({...v,quantity:Number(v.quantity)}),tr('surfaces.stockTransferPosted','Stock transferred and both ledger sides posted.'));});
 $('poForm').addEventListener('submit',e=>{e.preventDefault();submit(e.target,'/api/v1/supply/purchase-orders',v=>({...v,lines:[{itemId:v.itemId,quantity:Number(v.quantity),unitCost:Number(v.unitCost)}]}),tr('surfaces.draftPurchaseOrderCreated','Draft purchase order created.'))});
 $('receiptPo').addEventListener('change',async e=>{const id=e.target.value;select('receiptLine',[],tr('surfaces.loadingOrderLines','Loading order lines'),()=>{});if(!id)return;try{const d=await api('/api/v1/supply/purchase-orders/'+encodeURIComponent(id));select('receiptLine',d.lines.filter(x=>Number(x.quantity_received)<Number(x.quantity_ordered)),tr('surfaces.chooseOrderLine','Choose order line'),x=>x.sku+' · '+x.item_name+' · remaining '+(Number(x.quantity_ordered)-Number(x.quantity_received)));}catch(err){msg(err.message,'error')}});
 $('receiptWarehouse').addEventListener('change',e=>{const bins=state.bins.filter(x=>x.warehouse_id===e.target.value);select('receiptBin',bins,tr('surfaces.unassignedBin','Unassigned bin'),x=>x.bin_code+' · '+x.zone)});
 $('receiptForm').addEventListener('submit',async e=>{e.preventDefault();const v=formData(e.target),button=e.target.querySelector('button');button.disabled=true;try{await api('/api/v1/supply/purchase-orders/'+encodeURIComponent(v.poId)+'/receive',{method:'POST',body:JSON.stringify({warehouseId:v.warehouseId,lines:[{poLineId:v.poLineId,quantity:Number(v.quantity),binId:v.binId||null,lotCode:v.lotCode||null,serialNumber:v.serialNumber||null}]})});e.target.reset();msg(tr('surfaces.goodsReceiptPosted','Goods receipt posted and stock ledger updated.'),'success');await load();}catch(err){msg(err.message,'error')}finally{button.disabled=false;}});
 document.addEventListener('click',async e=>{const b=e.target.closest('[data-approve-po]');if(!b)return;b.disabled=true;try{await api('/api/v1/supply/purchase-orders/'+encodeURIComponent(b.dataset.approvePo)+'/approve',{method:'POST',headers:{'Idempotency-Key':crypto.randomUUID()}});msg(tr('surfaces.purchaseOrderApproved','Purchase order approved.'),'success');await load();}catch(err){msg(err.message,'error');b.disabled=false;}});
 const tabButtons=[...document.querySelectorAll('[role="tab"][data-tab]')];
 function activateTab(button,moveFocus=false){
  if(!button||!tabButtons.includes(button))return;
  for(const tab of tabButtons){
   const selected=tab===button;
   tab.classList.toggle('active',selected);
   tab.setAttribute('aria-selected',String(selected));
   tab.tabIndex=selected?0:-1;
  }
  for(const panel of document.querySelectorAll('[role="tabpanel"]')){
   const active=panel.id===button.getAttribute('aria-controls');
   panel.hidden=!active;
   panel.tabIndex=0;
  }
  if(moveFocus)button.focus();
 }
 for(const button of tabButtons){
  button.addEventListener('click',()=>activateTab(button));
  button.addEventListener('keydown',event=>{
   const index=tabButtons.indexOf(button);
   let next=null;
   const rtl=document.documentElement.dir==='rtl';
   if(event.key==='ArrowRight')next=tabButtons[(index+(rtl?-1:1)+tabButtons.length)%tabButtons.length];
   else if(event.key==='ArrowLeft')next=tabButtons[(index+(rtl?1:-1)+tabButtons.length)%tabButtons.length];
   else if(event.key==='Home')next=tabButtons[0];
   else if(event.key==='End')next=tabButtons[tabButtons.length-1];
   if(next){event.preventDefault();activateTab(next,true);}
  });
 }
 activateTab(tabButtons.find(tab=>tab.getAttribute('aria-selected')==='true')||tabButtons[0]);



 function renderCycleCountList(){
  const root=$('cycleCountList');if(!root)return;
  if(!state.cycleCounts.length){surfaceState(root,'empty',{message:tr('surfaces.noCycleCountsYet','No cycle counts yet.')});return;}
  root.innerHTML=state.cycleCounts.map(x=>'<article class="sc-po"><div><b>'+esc(x.count_number)+'</b><span class="sc-status">'+esc(statusText(x.status))+'</span></div><p>'+esc(x.sku)+' · '+esc(x.item_name)+' · '+esc(x.warehouse_code)+' · '+Number(x.counted_line_count||0)+'/'+Number(x.line_count||0)+' '+tr('surfaces.linesCounted','lines counted')+'</p><button class="btn btn--sm" data-open-cycle-count="'+esc(x.id)+'">'+esc(tr('surfaces.openCountSheet','Open count sheet'))+'</button></article>').join('');
  surfaceState(root,'ready');
 }
 async function openCycleCount(id){
  const data=await api('/api/v1/supply/cycle-counts/'+encodeURIComponent(id));state.activeCycleCount=data;
  $('cycleCountTitle').textContent=data.count_number+' · '+data.sku+' · '+data.warehouse_name;
  $('cycleCountStatus').textContent=data.status;
  const tracked=Boolean(Number(data.track_lot)||Number(data.track_serial));
  const lotForm=$('cycleCountLotForm');
  lotForm.hidden=!tracked||data.status!=='draft';
  $('cycleCountLotCodeField').hidden=!Number(data.track_lot);
  $('cycleCountSerialField').hidden=!Number(data.track_serial);
  $('cycleCountLotCode').required=Boolean(Number(data.track_lot));
  $('cycleCountSerialNumber').required=Boolean(Number(data.track_serial));
  select('cycleCountLotBin',state.bins.filter(x=>x.warehouse_id===data.warehouse_id),'Unassigned bin',x=>x.bin_code);
  $('cycleCountLines').innerHTML=data.lines.map(line=>{
   const editable=data.status==='draft';
   const identity=[line.lot_code,line.serial_number].filter(Boolean).join(' / ')||'—';
   const label=(line.bin_code||'unassigned bin')+' '+identity;
   return '<tr><td>'+esc(line.bin_code||tr('surfaces.unassigned','Unassigned'))+'</td><td>'+esc(identity)+'</td><td>'+Number(line.expected_quantity)+'</td><td>'+(editable?'<input aria-label="'+esc(tr('surfaces.countedQuantityFor','Counted quantity for {label}',{label}))+'" type="number" min="0" step="any" data-count-qty="'+esc(line.id)+'" value="'+(line.counted_quantity==null?'':Number(line.counted_quantity))+'">':(line.counted_quantity==null?'—':Number(line.counted_quantity)))+'</td><td>'+(line.variance==null?'—':Number(line.variance))+'</td><td>'+(editable?'<input aria-label="'+esc(tr('surfaces.countNoteFor','Count note for {label}',{label}))+'" maxlength="500" data-count-note="'+esc(line.id)+'" value="'+esc(line.note||'')+'">':esc(line.note||''))+'</td><td>'+(editable?'<button class="btn btn--sm" data-save-count-line="'+esc(line.id)+'">'+esc(tr('surfaces.saveCount','Save count'))+'</button>':'—')+'</td></tr>';
  }).join('')||'<tr><td colspan="7">'+esc(tr('surfaces.noCountLines','No count lines.'))+'</td></tr>';
  $('submitCycleCount').disabled=data.status!=='draft'||data.lines.some(x=>x.counted_quantity==null);
  $('approveCycleCount').disabled=data.status!=='submitted'||!['owner','admin'].includes(state.identity?.role)||data.created_by===state.identity?.user?.id;
 }
 $('cycleCountForm').addEventListener('submit',async e=>{
  e.preventDefault();const button=e.target.querySelector('button');button.disabled=true;
  try{const v=formData(e.target),created=await api('/api/v1/supply/cycle-counts',{method:'POST',body:JSON.stringify(v)});e.target.reset();msg(tr('surfaces.cycleCountCreated','Cycle count sheet created. Enter physical quantities, then submit for independent approval.'),'success');await load();await openCycleCount(created.id);}
  catch(err){msg(err.message,'error');}finally{button.disabled=false;}
 });
 $('cycleCountLotForm').addEventListener('submit',async e=>{
  e.preventDefault();const id=state.activeCycleCount?.id;if(!id)return;
  const button=e.target.querySelector('button');button.disabled=true;
  try{const values=formData(e.target);if(!values.binId)delete values.binId;
   await api('/api/v1/supply/cycle-counts/'+encodeURIComponent(id)+'/lines',{method:'POST',body:JSON.stringify(values)});
   e.target.reset();await openCycleCount(id);msg(tr('surfaces.trackedLineAdded','Tracked lot / serial line added. Count it before submitting.'),'success');
  }catch(err){msg(err.message,'error');}finally{button.disabled=false;}
 });
 document.addEventListener('click',async e=>{
  const open=e.target.closest('[data-open-cycle-count]');if(open){try{await openCycleCount(open.dataset.openCycleCount)}catch(err){msg(err.message,'error')}return;}
  const save=e.target.closest('[data-save-count-line]');if(save){const id=save.dataset.saveCountLine,qty=document.querySelector('[data-count-qty="'+CSS.escape(id)+'"]'),note=document.querySelector('[data-count-note="'+CSS.escape(id)+'"]');save.disabled=true;try{await api('/api/v1/supply/cycle-counts/'+encodeURIComponent(state.activeCycleCount.id)+'/lines/'+encodeURIComponent(id),{method:'PATCH',body:JSON.stringify({countedQuantity:Number(qty.value),note:note.value})});await openCycleCount(state.activeCycleCount.id);msg(tr('surfaces.physicalCountSaved','Physical count saved.'),'success')}catch(err){msg(err.message,'error')}finally{save.disabled=false;}return;}
 });
 $('submitCycleCount').addEventListener('click',async()=>{const id=state.activeCycleCount?.id;if(!id)return;try{await api('/api/v1/supply/cycle-counts/'+encodeURIComponent(id)+'/submit',{method:'POST'});await load();await openCycleCount(id);msg(tr('surfaces.countSubmitted','Count submitted. An independent owner/admin must approve it.'),'success')}catch(err){msg(err.message,'error')}});
 $('approveCycleCount').addEventListener('click',async()=>{const id=state.activeCycleCount?.id;if(!id)return;const reason=prompt(tr('surfaces.approvalReason','Approval reason'));if(reason===null)return;try{await api('/api/v1/supply/cycle-counts/'+encodeURIComponent(id)+'/approve',{method:'POST',body:JSON.stringify({reason})});await load();await openCycleCount(id);msg(tr('surfaces.countApproved','Count approved; variances posted to the inventory ledger.'),'success')}catch(err){msg(err.message,'error')}});
 $('refresh').addEventListener('click',()=>load().catch(e=>msg(e.message,'error')));
 $('logout').addEventListener('click',async()=>{try{await api('/api/v1/auth/logout',{method:'POST'})}finally{location.reload()}});
 establish();
})();
