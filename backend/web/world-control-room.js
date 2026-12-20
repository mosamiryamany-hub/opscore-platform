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
  refresh();
  window.setInterval(refresh, 30000);
})();
