'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const put = (id, value) => { const node = $(id); if (node) node.textContent = String(value); };
  const rowsFrom = data => {
    if (Array.isArray(data)) return data;
    for (const key of ['items','records','rows','results','technicians','workOrders','escalations','payload']) {
      if (Array.isArray(data?.[key])) return data[key];
    }
    return [];
  };
  async function readJson(url) {
    const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(response.status === 401 ? 'يلزم تسجيل الدخول.' : response.status === 403 ? 'الدور الحالي غير مخول.' : 'تعذر تحميل ' + url + ' (' + response.status + ').');
    return data;
  }
  async function refresh() {
    try {
      const snapshot = await readJson('/api/v1/field/live-snapshot');
      const map = snapshot?.map;
      const pointCount = Array.isArray(map) ? map.length : Array.isArray(map?.points) ? map.points.length : Number.isFinite(Number(map?.pointCount)) ? Number(map.pointCount) : null;
      put('liveTechnicians', pointCount === null ? '—' : pointCount);
      put('liveWorkOrders', Number.isFinite(Number(snapshot?.openWorkOrders)) ? Number(snapshot.openWorkOrders) : '—');
      put('liveHazards', Number.isFinite(Number(snapshot?.dynamicHazardEvents)) ? Number(snapshot.dynamicHazardEvents) : '—');
      put('liveConnection', 'متصل');
      put('liveUpdated', 'آخر تحقق: ' + (snapshot.generatedAt ? new Date(snapshot.generatedAt).toLocaleString() : new Date().toLocaleString()));
      const source = snapshot?.source || {};
      put('liveTrackingTruth', 'مصدر المواقع: ' + (source.positions || 'غير محدد') + '. التتبع المستمر: ' + (source.continuousTracking === true ? 'مفعّل وفق سياسة الجلسة' : 'غير مفعّل') + '. تتبع التوصيل: ' + (source.deliveryTracking === true ? 'متاح' : 'غير موصول') + '. تليماتكس الأسطول: ' + (source.fleetTelemetry === true ? 'متاح' : 'غير موصول') + '. لا يتم الادعاء بوجود بث GPS مستمر.');
      const errorNode = $('liveError');
      if (errorNode) { errorNode.textContent = pointCount === null ? 'لقطة العمليات وصلت، لكن بنية نقاط الخريطة غير معروفة؛ لم يُعرض رقم تقديري.' : ''; errorNode.hidden = pointCount !== null; }
    } catch (error) {
      ['liveTechnicians','liveWorkOrders','liveHazards'].forEach(id => put(id, '—'));
      put('liveConnection', 'غير متاح');
      put('liveUpdated', 'لم يتم تحميل بيانات');
      const errorNode = $('liveError');
      if (errorNode) { errorNode.textContent = error.message || 'تعذر تحميل لقطة العمليات الميدانية.'; errorNode.hidden = false; }
      put('liveTrackingTruth', 'لم تصل لقطة تشغيل موثقة؛ لا يتم عرض بيانات بديلة أو افتراض وجود تتبع حي.');
    }
  }

  const trackingState = { sessionId: null, busy: false };
  const trackingMessage = (message, error = false) => { const node = $('trackingSessionState'); if (node) { node.textContent = message; node.style.color = error ? '#ffb4b4' : '#b9cadd'; } };
  const trackingBusy = busy => { trackingState.busy = busy; ['trackingStart','trackingPoint','trackingStop'].forEach(id => { const node = $(id); if (node) node.disabled = busy || (id === 'trackingStart' ? !!trackingState.sessionId : !trackingState.sessionId); }); };
  const requestId = () => (window.crypto && typeof window.crypto.randomUUID === 'function') ? window.crypto.randomUUID() : 'trk-' + Date.now() + '-' + Math.random().toString(16).slice(2);
  async function trackingRequest(url, method, payload) { const response = await fetch(url, { method, credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json', 'content-type': 'application/json', 'Idempotency-Key': requestId() }, body: JSON.stringify(payload) }); const data = await response.json().catch(() => ({})); if (!response.ok) throw new Error(data.error || data.message || ('تعذر تنفيذ الطلب (' + response.status + ').')); return data; }
  $('trackingStart')?.addEventListener('click', async () => {
    if (trackingState.busy || trackingState.sessionId) return;
    if (!$('trackingConsent')?.checked) { trackingMessage('يجب تحديد الموافقة الصريحة قبل بدء الجلسة.', true); return; }
    trackingBusy(true);
    try { const data = await trackingRequest('/api/v1/technicians/tracking-sessions', 'POST', { consent: true, consentVersion: 'field-location-v1', purpose: $('trackingPurpose').value, durationMinutes: Number($('trackingDuration').value) }); trackingState.sessionId = data.id || data.session?.id || data.payload?.id || null; if (!trackingState.sessionId) throw new Error('استجابة بدء الجلسة لا تحتوي على معرّف صالح.'); $('trackingConsent').checked = false; $('trackingPoint').disabled = false; $('trackingStop').disabled = false; $('trackingStart').disabled = true; const expiry=data.expiresAt || data.payload?.expiresAt; trackingMessage('الجلسة نشطة' + (expiry ? ' حتى ' + new Date(expiry).toLocaleString() : '') + '. لن يُرسل الموقع إلا عند ضغطك على «تسجيل موقعي الآن».'); }
    catch (error) { trackingMessage(error.message || 'تعذر بدء الجلسة.', true); }
    finally { trackingBusy(false); if (trackingState.sessionId) $('trackingStart').disabled = true; }
  });
  $('trackingPoint')?.addEventListener('click', () => {
    if (!trackingState.sessionId || trackingState.busy) return;
    if (!navigator.geolocation) { trackingMessage('المتصفح لا يدعم تحديد الموقع.', true); return; }
    trackingBusy(true); trackingMessage('بانتظار إذن الموقع وتحديد نقطة واحدة…');
    navigator.geolocation.getCurrentPosition(async position => { try { const point=position.coords; await trackingRequest('/api/v1/technicians/tracking-sessions/' + encodeURIComponent(trackingState.sessionId) + '/points', 'POST', { sessionId: trackingState.sessionId, latitude: point.latitude, longitude: point.longitude, accuracyMeters: point.accuracy, recordedAt: new Date(position.timestamp || Date.now()).toISOString(), clientEventId: requestId() }); trackingMessage('تم تسجيل نقطة واحدة بمبادرتك عند ' + new Date().toLocaleTimeString() + '. لا يوجد إرسال آخر حتى تضغط مجددًا.'); } catch (error) { trackingMessage(error.message || 'تعذر تسجيل النقطة.', true); } finally { trackingBusy(false); } }, error => { trackingBusy(false); trackingMessage(error.code === 1 ? 'لم تمنح إذن الموقع؛ لم يتم إرسال أي نقطة.' : 'تعذر تحديد الموقع؛ لم يتم إرسال أي نقطة.', true); }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
  });
  $('trackingStop')?.addEventListener('click', async () => { if (!trackingState.sessionId || trackingState.busy) return; trackingBusy(true); try { await trackingRequest('/api/v1/technicians/tracking-sessions/' + encodeURIComponent(trackingState.sessionId) + '/stop', 'POST', { sessionId: trackingState.sessionId, reason: 'user_opt_out' }); trackingState.sessionId = null; $('trackingStart').disabled = false; $('trackingPoint').disabled = true; $('trackingStop').disabled = true; trackingMessage('تم إيقاف الجلسة. لن تُرسل أي نقاط أخرى.'); } catch (error) { trackingMessage(error.message || 'تعذر إيقاف الجلسة.', true); } finally { trackingBusy(false); if (!trackingState.sessionId) { $('trackingPoint').disabled = true; $('trackingStop').disabled = true; } } });


  $('fieldDispatchPlanForm')?.addEventListener('submit', async event => {
    event.preventDefault();
    const id = $('fieldDispatchWorkOrderId')?.value.trim();
    const status = $('fieldDispatchPlanStatus');
    const result = $('fieldDispatchPlanResult');
    const button = event.currentTarget.querySelector('button[type="submit"]');
    if (!id) return;
    if (button) button.disabled = true;
    if (status) status.textContent = 'جارٍ حساب المرشحين ضمن مستأجرك…';
    if (result) result.replaceChildren();
    try {
      const plan = await readJson('/api/v1/work-orders/' + encodeURIComponent(id) + '/dispatch-candidates?plan=true');
      const list = document.createElement('ol');
      const candidates = Array.isArray(plan.candidates) ? plan.candidates : [];
      candidates.forEach(candidate => {
        const item = document.createElement('li');
        item.textContent = (candidate.technicianId || 'فني غير محدد') + ' · درجة المطابقة: ' + candidate.compositeScore + ' · المهارات: ' + candidate.skillScore + ' · المسافة: ' + (candidate.distanceKm == null ? 'غير معروفة' : candidate.distanceKm + ' كم') + ' · المواعيد النشطة: ' + (candidate.activeAppointments ?? 'غير معروف');
        list.appendChild(item);
      });
      if (result) {
        const note = document.createElement('p');
        note.textContent = 'الحالة: ' + plan.status + ' · التنفيذ التلقائي: ' + (plan.automaticExecution === true ? 'مسموح' : 'موقوف') + ' · موافقة بشرية مطلوبة: ' + (plan.humanApprovalRequired === true ? 'نعم' : 'غير محدد') + ' · مخزون الفني: ' + (plan.inventoryReadiness?.technicianFieldStock || 'غير متحقق');
        result.append(note, list);
      }
      if (status) status.textContent = candidates.length ? 'تم حساب ' + candidates.length + ' مرشح. لم يتغير أي تعيين.' : 'لا يوجد مرشح مؤهل حسب البيانات المتاحة؛ لم يتغير أي تعيين.';
    } catch (error) {
      if (status) status.textContent = error.message || 'تعذر حساب خطة التوزيع.';
      if (result) result.textContent = 'لم يتم تغيير التعيينات أو عرض توصية بديلة.';
    } finally {
      if (button) button.disabled = false;
    }
  });

  const deliveryStatus = (message, error = false) => { const node=$('deliveryLiveStatus'); if(node){node.textContent=message;node.style.color=error?'#ffb4b4':'#b9cadd';} };
  const renderDeliveryRows = (id, rows, fields, empty) => {
    const node=$(id); if(!node)return;
    const list=document.createElement('ul'); list.style.paddingInlineStart='20px';
    if(!rows.length){const li=document.createElement('li');li.textContent=empty;list.appendChild(li);}
    rows.forEach(row=>{const li=document.createElement('li');li.style.margin='7px 0';li.textContent=fields.map(([key,label])=>label+': '+(row[key]??'—')).join(' · ');list.appendChild(li);});
    node.replaceChildren(list);
  };
  async function deliveryRequest(url, method='GET', payload) {
    const headers={accept:'application/json'};
    const options={method,credentials:'same-origin',cache:'no-store',headers};
    if(method!=='GET'){headers['content-type']='application/json';headers['Idempotency-Key']=requestId();options.body=JSON.stringify(payload||{});}
    const response=await fetch(url,options);const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.error||data.message||('تعذر تنفيذ الطلب ('+response.status+').'));
    return data;
  }
  async function refreshDelivery() {
    try {
      const [agents,vehicles,shipments]=await Promise.all([
        deliveryRequest('/api/v1/delivery/agents'),
        deliveryRequest('/api/v1/delivery/vehicles'),
        deliveryRequest('/api/v1/delivery/shipments')
      ]);
      const a=Array.isArray(agents)?agents:(agents.items||agents.agents||[]);
      const v=Array.isArray(vehicles)?vehicles:(vehicles.items||vehicles.vehicles||[]);
      const sh=Array.isArray(shipments)?shipments:(shipments.items||shipments.shipments||[]);
      renderDeliveryRows('deliveryAgents',a,[['display_name','المندوب'],['agent_code','الكود'],['status','الحالة'],['user_id','عضوية المستخدم']],'لا توجد سجلات مندوبين متاحة لهذه الجلسة.');
      renderDeliveryRows('deliveryVehicles',v,[['vehicle_code','المركبة'],['plate_number','اللوحة'],['vehicle_type','النوع'],['status','الحالة']],'لا توجد مركبات متاحة وفق صلاحيات الجلسة والإسنادات الحالية.');
      renderDeliveryRows('deliveryShipments',sh,[['shipment_id','الشحنة'],['shipment_status','حالة الشحنة'],['assignment_id','الإسناد'],['assignment_status','حالة الإسناد'],['courier_name','المندوب']],'لا توجد شحنات متاحة لهذه الجلسة.');
      deliveryStatus('تم تحديث قوائم التوصيل من API المؤسسي · '+new Date().toLocaleString());
    } catch(error) {
      ['deliveryAgents','deliveryVehicles','deliveryShipments'].forEach(id=>{const node=$(id);if(node)node.textContent='غير متاح — لم تُعرض بيانات بديلة.';});
      deliveryStatus(error.message||'تعذر تحميل بيانات التوصيل.',true);
    }
  }
  async function refreshFleetTelemetry(){
    try{
      const [devices,events]=await Promise.all([
        deliveryRequest('/api/v1/fleet/telemetry/devices'),
        deliveryRequest('/api/v1/fleet/telemetry/events?limit=50')
      ]);
      const d=Array.isArray(devices)?devices:(devices.items||devices.devices||[]);
      const e=Array.isArray(events)?events:(events.items||events.events||[]);
      renderEventRows('fleetTelemetryDevices',d,[['device_code','الجهاز'],['device_type','النوع'],['vehicle_id','المركبة'],['status','الحالة'],['last_seen_at','آخر اتصال']],'لا توجد أجهزة تليماتكس مسجلة لهذه الجلسة.');
      renderEventRows('fleetTelemetryEvents',e,[['event_id','الحدث'],['vehicle_id','المركبة'],['observed_at','وقت الرصد'],['latitude','خط العرض'],['longitude','خط الطول'],['accuracy_m','الدقة بالمتر'],['source_provenance','مصدر الثقة']],'لا توجد أحداث GPS موثقة من أجهزة مسجلة.');
      const node=$('fleetTelemetryStatus');if(node)node.textContent='الأجهزة: '+d.length+' · أحداث GPS: '+e.length+' · '+new Date().toLocaleString();
    }catch(error){
      ['fleetTelemetryDevices','fleetTelemetryEvents'].forEach(id=>{const node=$(id);if(node)node.textContent='غير متاح — لم تُعرض بيانات بديلة.';});
      const node=$('fleetTelemetryStatus');if(node)node.textContent=error.message||'تعذر تحميل بيانات التليماتكس.';
    }
  }
  $('fleetTelemetryRevokeForm')?.addEventListener('submit',async event=>{
    event.preventDefault();const form=event.currentTarget,button=form.querySelector('button[type="submit"]');
    if(button)button.disabled=true;
    try{
      await deliveryRequest('/api/v1/fleet/telemetry/devices/'+encodeURIComponent($('fleetTelemetryRevokeId').value.trim())+'/revoke','POST',{});
      form.reset();$('fleetTelemetryToken').textContent='تم إلغاء الاعتماد؛ لا تستخدم الرمز السابق.';
      const node=$('fleetTelemetryStatus');if(node)node.textContent='تم إلغاء اعتماد الجهاز وتسجيل العملية في سجل التدقيق.';
      await refreshFleetTelemetry();
    }catch(error){const node=$('fleetTelemetryStatus');if(node)node.textContent=error.message||'تعذر إلغاء اعتماد الجهاز.';}
    finally{if(button)button.disabled=false;}
  });
  $('fleetTelemetryDeviceForm')?.addEventListener('submit',async event=>{
    event.preventDefault();const form=event.currentTarget,button=form.querySelector('button[type="submit"]');
    if(button)button.disabled=true;
    try{
      const data=await deliveryRequest('/api/v1/fleet/telemetry/devices','POST',{
        vehicleId:$('fleetTelemetryVehicle').value.trim(),
        deviceCode:$('fleetTelemetryDeviceCode').value.trim(),
        deviceType:$('fleetTelemetryDeviceType').value
      });
      $('fleetTelemetryToken').textContent=data.deviceToken||data.payload?.deviceToken||'لم تُرجع الخدمة اعتمادًا جديدًا؛ لا تعِد التسجيل قبل فحص الجهاز.';
      form.reset();await refreshFleetTelemetry();
      const node=$('fleetTelemetryStatus');if(node)node.textContent='تم تسجيل الجهاز. انسخ الاعتماد الظاهر مرة واحدة إلى بوابة الجهاز الآمنة.';
    }catch(error){const node=$('fleetTelemetryStatus');if(node)node.textContent=error.message||'تعذر تسجيل الجهاز.';}
    finally{if(button)button.disabled=false;}
  });
  async function submitDeliveryForm(event,url,payload,success) {
    event.preventDefault();const form=event.currentTarget;const button=form.querySelector('button[type="submit"]');
    if(button)button.disabled=true;
    try { await deliveryRequest(url,'POST',payload);deliveryStatus(success);form.reset();await refreshDelivery(); }
    catch(error){deliveryStatus(error.message||'تعذر تنفيذ العملية.',true);}
    finally{if(button)button.disabled=false;}
  }
  $('deliveryAgentForm')?.addEventListener('submit',event=>submitDeliveryForm(event,'/api/v1/delivery/agents',{
    userId:$('deliveryAgentUser').value.trim(),agentCode:$('deliveryAgentCode').value.trim(),displayName:$('deliveryAgentName').value.trim(),phone:$('deliveryAgentPhone').value.trim()||null
  },'تم إنشاء المندوب عبر API؛ يتم تحديث القوائم.'));
  $('deliveryVehicleForm')?.addEventListener('submit',event=>submitDeliveryForm(event,'/api/v1/delivery/vehicles',{
    vehicleCode:$('deliveryVehicleCode').value.trim(),plateNumber:$('deliveryPlate').value.trim(),vehicleType:$('deliveryVehicleType').value,maxLoadKg:$('deliveryCapacity').value.trim()||null
  },'تم إنشاء المركبة عبر API؛ يتم تحديث القوائم.'));
  $('deliveryAssignForm')?.addEventListener('submit',event=>submitDeliveryForm(event,'/api/v1/delivery/shipments/'+encodeURIComponent($('deliveryShipmentId').value.trim())+'/assign',{
    agentId:$('deliveryAssignAgent').value.trim(),vehicleId:$('deliveryAssignVehicle').value.trim()||null
  },'تم إرسال طلب الإسناد؛ يتم تحديث القوائم.'));
  $('deliveryTransitionForm')?.addEventListener('submit',event=>submitDeliveryForm(event,'/api/v1/delivery/assignments/'+encodeURIComponent($('deliveryAssignmentId').value.trim())+'/transition',{
    targetStatus:$('deliveryTargetStatus').value,failureReason:$('deliveryFailureReason').value.trim()||undefined
  },'تم إرسال انتقال الحالة؛ يتم تحديث القوائم.'));
  const geospatialStatus=(message,error=false)=>{const node=$('geospatialStatus');if(node){node.textContent=message;node.style.color=error?'#ffb4b4':'#b9cadd';}};
  const renderEventRows=(id,rows,fields,empty)=>{
    const node=$(id);if(!node)return;const list=document.createElement('ul');list.style.paddingInlineStart='20px';
    if(!rows.length){const li=document.createElement('li');li.textContent=empty;list.appendChild(li);}
    rows.forEach(row=>{const li=document.createElement('li');li.style.margin='7px 0';li.textContent=fields.map(([key,label])=>label+': '+(row[key]??'—')).join(' · ');list.appendChild(li);});
    node.replaceChildren(list);
  };
  async function refreshResourcePanel(id,url,fields,label){
    try{
      const data=await deliveryRequest(url);
      const rows=Array.isArray(data)?data:(data.items||data.records||data.rows||data.results||data.technicians||data.workOrders||data.customers||data.sites||data.assets||data.warehouses||[]);
      renderEventRows(id,rows,fields,'لا توجد سجلات '+label+' متاحة لهذه الجلسة.');
      return {label,count:rows.length,ok:true};
    }catch(error){
      const node=$(id);if(node)node.textContent='غير متاح ('+(error.message||'خطأ اتصال')+') — لم تُعرض بيانات بديلة.';
      return {label,ok:false,error:error.message||'غير متاح'};
    }
  }
  async function refreshResources(){
    const results=await Promise.all([
      refreshResourcePanel('resourceTechnicians','/api/v1/technicians',[['display_name','الفني'],['name','الاسم'],['status','الحالة'],['id','المعرّف']],'الفنيين'),
      refreshResourcePanel('resourceWorkOrders','/api/v1/work-orders?limit=50',[['number','الأمر'],['title','العنوان'],['status','الحالة'],['priority','الأولوية']],'أوامر العمل'),
      refreshResourcePanel('resourceCustomers','/api/v1/customers',[['name','العميل'],['status','الحالة'],['id','المعرّف']],'العملاء'),
      refreshResourcePanel('resourceSites','/api/v1/sites',[['name','الموقع'],['address','العنوان'],['id','المعرّف']],'المواقع'),
      refreshResourcePanel('resourceAssets','/api/v1/assets',[['name','الأصل'],['asset_type','النوع'],['status','الحالة'],['id','المعرّف']],'الأصول'),
      refreshResourcePanel('resourceWarehouses','/api/v1/supply/warehouses',[['name','المخزن'],['warehouse_code','الكود'],['status','الحالة'],['id','المعرّف']],'المخازن')
    ]);
    const ok=results.filter(x=>x.ok).length;
    const node=$('resourceLiveStatus');
    if(node){node.textContent='المصادر المتاحة: '+ok+'/'+results.length+' · '+new Date().toLocaleString();node.style.color=ok===results.length?'#9be7d2':'#ffd18a';}
  }
  async function refreshGeospatial(){
    try{
      const zones=await deliveryRequest('/api/v1/geofences');
      const list=Array.isArray(zones)?zones:(zones.items||zones.geofences||[]);
      renderEventRows('geofenceList',list,[['name','المنطقة'],['id','المعرّف'],['enabled','مفعّلة']],'لا توجد مناطق جغرافية مرئية لهذه الجلسة.');
      geospatialStatus('تم تحميل '+list.length+' منطقة من API المؤسسة.');
    }catch(error){$('geofenceList').textContent='غير متاح — لم تُعرض بيانات بديلة.';geospatialStatus(error.message||'تعذر تحميل المناطق.',true);}
    try{
      const items=await deliveryRequest('/api/v1/escalations');
      const rows=Array.isArray(items)?items:(items.items||items.escalations||[]);
      renderEventRows('escalationList',rows,[['id','المعرّف'],['title','العنوان'],['status','الحالة'],['severity','الخطورة']],'لا توجد تصعيدات متاحة.');
    }catch(error){$('escalationList').textContent='غير متاح — لم تُعرض بيانات بديلة.';geospatialStatus(error.message||'تعذر تحميل التصعيدات.',true);}
  }
  async function refreshGeofenceEvents(){
    const fenceId=$('geofenceQueryId')?.value.trim();if(!fenceId){geospatialStatus('أدخل معرّف المنطقة لتحميل سجل انتقالاتها.',true);return;}
    try{
      const data=await deliveryRequest('/api/v1/geofences?view=transitions&geofenceId='+encodeURIComponent(fenceId)+'&limit=100');
      const rows=Array.isArray(data.events)?data.events:[];
      renderEventRows('geofenceEvents',rows,[['event_type','الحدث'],['subject_id','الموضوع'],['observed_at','وقت الرصد'],['source_event_id','مصدر الحدث']],'لا توجد انتقالات محفوظة لهذه المنطقة.');
      geospatialStatus('تم تحميل '+rows.length+' انتقالًا مع التحقق من سلامة بصمة الحدث.');
    }catch(error){$('geofenceEvents').textContent='غير متاح — لم تُعرض بيانات بديلة.';geospatialStatus(error.message||'تعذر تحميل انتقالات المنطقة.',true);}
  }
  $('geofenceEventsRefresh')?.addEventListener('click',refreshGeofenceEvents);
  $('geofenceCreateForm')?.addEventListener('submit',async event=>{
    event.preventDefault();
    const form=event.currentTarget,button=form.querySelector('button[type="submit"]');
    if(button)button.disabled=true;
    try{
      let geometry;
      try{geometry=JSON.parse($('geofenceCreateGeometry').value);}
      catch(_){throw new Error('صيغة GeoJSON غير صالحة.');}
      if(!geometry||!['Polygon','MultiPolygon'].includes(geometry.type)||!Array.isArray(geometry.coordinates))throw new Error('يجب إدخال GeoJSON من نوع Polygon أو MultiPolygon.');
      await deliveryRequest('/api/v1/geofences','POST',{name:$('geofenceCreateName').value.trim(),geometry,enabled:true});
      geospatialStatus('تم حفظ المنطقة عبر API المؤسسة. يتم تحديث القائمة.');
      form.reset();
      await refreshGeospatial();
    }catch(error){geospatialStatus(error.message||'تعذر حفظ المنطقة الجغرافية.',true);}
    finally{if(button)button.disabled=false;}
  });
  $('escalationEvaluate')?.addEventListener('click',async()=>{
    const button=$('escalationEvaluate');if(button)button.disabled=true;
    try{
      await deliveryRequest('/api/v1/escalations/evaluate','POST',{});
      geospatialStatus('اكتمل تقييم إشارات التصعيد من محرك OpsCore. يتم تحديث السجل.');
      await refreshGeospatial();
    }catch(error){geospatialStatus(error.message||'تعذر تقييم التصعيدات.',true);}
    finally{if(button)button.disabled=false;}
  });
  async function mutateEscalation(action){
    const id=$('escalationId')?.value.trim();if(!id){geospatialStatus('أدخل معرّف التصعيد أولًا.',true);return;}
    try{await deliveryRequest('/api/v1/escalations/'+encodeURIComponent(id)+'/'+action,'POST',{});geospatialStatus(action==='acknowledge'?'تم إرسال طلب الإقرار.':'تم إرسال طلب الحل.');await refreshGeospatial();}
    catch(error){geospatialStatus(error.message||'تعذر تحديث التصعيد.',true);}
  }
  $('escalationAcknowledge')?.addEventListener('click',()=>mutateEscalation('acknowledge'));
  $('escalationResolve')?.addEventListener('click',()=>mutateEscalation('resolve'));
  $('routePlanForm')?.addEventListener('submit',async event=>{
    event.preventDefault();
    const status=$('routePlanStatus'),result=$('routePlanResult'),button=event.currentTarget.querySelector('button[type="submit"]');
    if(button)button.disabled=true;
    if(status)status.textContent='جارٍ التحقق من إعداد OSRM المملوك وحساب المسار…';
    if(result)result.textContent='لم تكتمل النتيجة بعد.';
    try{
      const coordinates=[
        {lat:Number($('routeOriginLat').value),lon:Number($('routeOriginLon').value)},
        {lat:Number($('routeDestinationLat').value),lon:Number($('routeDestinationLon').value)}
      ];
      const data=await deliveryRequest('/api/v1/routes/osrm','POST',{profile:$('routeProfile').value,coordinates});
      const distanceKm=(Number(data.distanceMeters)/1000).toFixed(2);
      const etaMinutes=Math.ceil(Number(data.durationSeconds)/60);
      const points=Array.isArray(data.geometry?.coordinates)?data.geometry.coordinates.length:0;
      if(status)status.textContent='تم حساب المسار من '+(data.provider||'مصدر غير محدد')+'.';
      if(result)result.textContent='المسافة: '+distanceKm+' كم · ETA تقديري: '+etaMinutes+' دقيقة · مصدر الزمن: '+(data.etaSource||'غير محدد')+' · نقاط المسار: '+points+' · Live Traffic: '+(data.liveTraffic?.available===true?'متاح':'غير متاح؛ لا يُدّعى وجود بيانات حركة مباشرة')+'.';
    }catch(error){
      if(status)status.textContent=error.message||'تعذر حساب المسار.';
      if(result)result.textContent='لم يتم عرض مسار بديل أو تقدير وهمي. تحقق من إعداد OSRM_PROVIDER_OWNED وقائمة المضيفين المسموح بها.';
    }finally{if(button)button.disabled=false;}
  });

  async function restoreTrackingSession() {
    try {
      const response = await fetch('/api/v1/technicians/tracking-sessions?technicianId=self&limit=20', { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } });
      if (!response.ok) { if (response.status !== 401 && response.status !== 403) trackingMessage('تعذر استعادة حالة جلسة الموقع (' + response.status + ').', true); return; }
      const data = await response.json();
      const active = (Array.isArray(data.sessions) ? data.sessions : []).find(session => session.status === 'active' && Date.parse(session.expires_at || session.expiresAt || 0) > Date.now());
      if (!active) return;
      trackingState.sessionId = active.id;
      $('trackingStart').disabled = true; $('trackingPoint').disabled = false; $('trackingStop').disabled = false;
      const expiry = active.expires_at || active.expiresAt;
      trackingMessage('تم استعادة جلستك النشطة (' + active.purpose + ')' + (expiry ? ' حتى ' + new Date(expiry).toLocaleString() : '') + '. يمكنك تسجيل نقطة يدويًا أو إيقاف الجلسة.');
    } catch (error) { trackingMessage('تعذر استعادة جلسة الموقع: ' + (error.message || 'خطأ اتصال'), true); }
  }

  restoreTrackingSession();
  refresh();
  refreshDelivery();
  refreshFleetTelemetry();
  refreshGeospatial();
  refreshResources();
  window.setInterval(refresh, 30000);
  window.setInterval(refreshDelivery, 30000);
  window.setInterval(refreshFleetTelemetry, 30000);
  window.setInterval(refreshGeospatial, 60000);
  window.setInterval(refreshResources, 60000);
})();
