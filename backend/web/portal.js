'use strict';
(() => {
  const qs = new URLSearchParams(location.search);
  const bootstrapToken = qs.get('token');
  const $ = id => document.getElementById(id);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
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
  async function loadLiveJob(id) {
    try {
      const data = await api('/api/v1/portal/work-orders/' + encodeURIComponent(id));
      $('liveJob').innerHTML = '<b>' + esc(data.workOrder.number) + ' · ' + esc(data.workOrder.title) + '</b>' +
        '<p>Status: ' + esc(data.workOrder.status) + ' · Appointment: ' + esc(data.appointment?.status || '—') + '</p>' +
        '<p>Evidence files: ' + (data.attachments?.length || 0) + ' · Sign-offs: ' + (data.signoffs?.length || 0) + '</p>';
    } catch (error) { $('msg').textContent = error.message; }
  }
  async function load() {
    try {
      await bootstrap();
      const data = await api('/api/v1/portal/overview');
      $('customer').textContent = data.customer.name;
      $('portalStats').innerHTML =
        '<div><span>Work orders</span><strong>' + data.workOrders.length + '</strong></div>' +
        '<div><span>Appointments</span><strong>' + data.appointments.length + '</strong></div>';
      $('workOrders').innerHTML = data.workOrders.map(workOrder =>
        '<article class="notification"><b>' + esc(workOrder.number) + ' — ' + esc(workOrder.title) + '</b>' +
        '<p>' + esc(workOrder.status) + ' · ' + esc(workOrder.priority) + ' · ' + esc(workOrder.site_name || 'No site') +
        ' · ' + Number(workOrder.evidence_count || 0) + ' evidence</p><button type="button" data-live-job="' + esc(workOrder.id) +
        '">View service details</button></article>'
      ).join('') || '<p>No work orders.</p>';
      if (data.workOrders[0]) await loadLiveJob(data.workOrders[0].id);
      $('appointments').innerHTML = data.appointments.map(appointment =>
        '<article class="notification"><b>' + esc(appointment.number) + ' — ' + new Date(appointment.start_at).toLocaleString() +
        '</b><p>' + esc(appointment.status) + ' · ' + esc(appointment.site_name || 'No site') +
        '</p><button type="button" data-reschedule="' + esc(appointment.id) + '">Request reschedule</button></article>'
      ).join('') || '<p>No appointments.</p>';
    } catch (error) {
      $('msg').textContent = error.message === 'REQUEST_FAILED' || error.message === 'PORTAL_TOKEN_INVALID'
        ? 'Your customer session is unavailable. Open the secure invitation link provided by the company.'
        : error.message;
    }
  }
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
  document.addEventListener('click', event => {
    const rescheduleButton = event.target.closest('[data-reschedule]');
    if (rescheduleButton) reschedule(rescheduleButton.dataset.reschedule);
    const detailsButton = event.target.closest('[data-live-job]');
    if (detailsButton) loadLiveJob(detailsButton.dataset.liveJob);
  });
  load();
})();
