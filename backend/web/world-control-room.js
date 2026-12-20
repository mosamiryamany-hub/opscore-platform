'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const put = (id, value) => { const node = $(id); if (node) node.textContent = String(value); };
  const countPoints = data => Number(data?.map?.pointCount ?? data?.map?.points?.length ?? 0);
  async function refresh() {
    try {
      const response = await fetch('/api/v1/field/live-snapshot', { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } });
      if (!response.ok) throw new Error(response.status === 401 ? 'يلزم تسجيل الدخول لعرض بيانات مؤسستك.' : response.status === 403 ? 'الدور الحالي غير مخول لعرض مؤشرات غرفة التحكم.' : 'تعذر تحميل لقطة العمليات (' + response.status + ').');
      const data = await response.json();
      if (data?.schemaVersion !== 'opscore.live-field-operations.v1') throw new Error('استجابة API غير متوافقة مع عقد غرفة التحكم.');
      put('liveConnection', 'متصل');
      put('liveUpdated', 'آخر تحديث: ' + new Date(data.generatedAt || Date.now()).toLocaleString());
      put('liveTechnicians', countPoints(data));
      put('liveWorkOrders', Number(data.openWorkOrders || 0));
      put('liveHazards', Number(data.dynamicHazardEvents || 0));
      const source = data.source || {};
      put('liveTrackingTruth', 'التتبع المستمر: ' + (source.continuousTracking === true ? 'مفعّل وفق عقد الخادم' : 'غير مفعّل') + ' · تتبع التوصيل: ' + (source.deliveryTracking === true ? 'متاح' : 'غير موصول') + ' · تليماتكس الأسطول: ' + (source.fleetTelemetry === true ? 'متاح' : 'غير موصول') + ' · المصدر الحالي: تسجيلات حضور محفوظة وآثار GPS أمامية منفصلة.');
      $('liveError').hidden = true;
    } catch (error) {
      put('liveConnection', 'غير متاح');
      put('liveUpdated', 'لم يتم تحميل بيانات');
      put('liveTechnicians', '—'); put('liveWorkOrders', '—'); put('liveHazards', '—');
      put('liveTrackingTruth', 'لم يتم تأكيد حالة مصادر التتبع.');
      put('liveError', error.message || 'تعذر الاتصال بخدمة العمليات.'); $('liveError').hidden = false;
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
  window.setInterval(refresh, 30000);
})();
