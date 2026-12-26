import { loadAuth, hasStoredAuth, notifyAuthExpired } from './auth';
import { clientEventId } from './id';
import * as SecureStore from 'expo-secure-store';
import { validateServerBaseUrl, assertServerOriginChangeAllowed, parseServerInviteLink } from './server-config';
export const MOBILE_VERSION = '0.1.17';
const SERVER_URL_KEY = 'opscore.mobile.serverurl.v1';
let runtimeServerUrl = '';
// Dynamic Base URL (no rebuild): persist an https-origin override in the OS
// secure store. Accepts a raw origin or an opscore://server/<origin> invite
// link (the payload a QR code encodes). Same fail-closed contract as build time.
export async function setServerBaseUrl(input) {
  const origin = validateServerBaseUrl(String(input || '').trim().startsWith('opscore://') ? parseServerInviteLink(String(input)) : String(input || ''));
  let currentOrigin = runtimeServerUrl;
  if (!currentOrigin) {
    try { currentOrigin = await SecureStore.getItemAsync(SERVER_URL_KEY); } catch { currentOrigin = ''; }
  }
  if (!currentOrigin) currentOrigin = String(process.env.EXPO_PUBLIC_API_BASE_URL || '').trim();
  const authenticated = await hasStoredAuth();
  assertServerOriginChangeAllowed(currentOrigin, origin, authenticated);
  await SecureStore.setItemAsync(SERVER_URL_KEY, origin, { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY });
  runtimeServerUrl = origin;
  return origin;
}
export async function loadServerBaseUrl() {
  try {
    const stored = await SecureStore.getItemAsync(SERVER_URL_KEY);
    if (stored) runtimeServerUrl = validateServerBaseUrl(stored);
  } catch (e) { runtimeServerUrl = ''; }
  return runtimeServerUrl;
}
export async function clearServerBaseUrl() {
  await SecureStore.deleteItemAsync(SERVER_URL_KEY);
  runtimeServerUrl = '';
}
export function apiBase() {
  const BASE = runtimeServerUrl || String(process.env.EXPO_PUBLIC_API_BASE_URL || '').trim();
  if (!BASE) throw new Error('API_BASE_URL_NOT_CONFIGURED');
  let parsed;
  try { parsed = new URL(BASE); } catch { throw new Error('API_BASE_URL_INVALID'); }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) throw new Error('API_BASE_URL_MUST_USE_HTTPS');
  if (parsed.pathname !== '/' || parsed.search || parsed.hash) throw new Error('API_BASE_URL_MUST_BE_ORIGIN_ONLY');
  return parsed.origin;
}
async function request(path, options = {}) {
  const authSnapshot = options.authSnapshot || null;
  const portalSession = options.portalSession === true;
  const fetchOptions = { ...options };
  delete fetchOptions.authSnapshot;
  delete fetchOptions.portalSession;
  const base = apiBase();
  const auth = portalSession ? null : (authSnapshot || await loadAuth());
  const headers = {
    'content-type': 'application/json',
    ...options.headers || {}
  };
  if (portalSession) {
    for (const key of Object.keys(headers)) if (key.toLowerCase() === 'authorization') delete headers[key];
  } else if (auth?.token) headers.authorization = `Bearer ${ auth.token }`;
  const method = String(options.method || 'GET').toUpperCase();
  const criticalWrite = /^\/api\/v1\/work-orders\/[^/]+(?:\/transition|\/comments|\/attachments|\/evidence-uploads)?$/.test(path) || /^\/api\/v1\/appointments\/[^/]+$/.test(path) || path === '/api/v1/safety-acknowledgements';
  if (method !== 'GET' && criticalWrite && !headers['Idempotency-Key'] && !headers['idempotency-key'])
    headers['Idempotency-Key'] = clientEventId();
  const controller = new AbortController();
  const externalSignal = options.signal;
  const abortFromExternal = () => controller.abort(externalSignal?.reason);
  if (externalSignal?.aborted) abortFromExternal();
  else externalSignal?.addEventListener?.('abort', abortFromExternal, { once: true });
  const timeoutMs = Number(options.timeoutMs || 15000);
  const timer = setTimeout(() => controller.abort(), Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 15000);
  let r;
  try {
    r = await fetch(`${ base }${ path }`, {
      ...fetchOptions,
      timeoutMs: undefined,
      headers,
      ...(portalSession ? { credentials: 'include', cache: 'no-store' } : {}),
      signal: controller.signal
    });
  } catch (e) {
    if (e?.name === 'AbortError')
      throw new Error('TIMEOUT');
    throw e;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener?.('abort', abortFromExternal);
  }
  const text = await r.text();
  let data = {};
  let invalidJson = false;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    invalidJson = true;
    data = { error: { code: 'INVALID_SERVER_JSON' } };
  }
  if (!r.ok) {
    const e = new Error(data?.error?.code || `HTTP_${ r.status }`);
    e.status = r.status;
    e.data = data;
    e.code = data?.error?.code || null;
    e.details = data?.error?.details || null;
    if (r.status === 401 && !portalSession) {
      // Notify the application once for every API surface, not only network
      // reconnect handlers, so in-screen writes cannot leave an expired session
      // looking authenticated while local mutations continue to queue.
      try { await notifyAuthExpired(); } catch { /* Preserve the original HTTP error. */ }
    }
    throw e;
  }
  if (invalidJson) {
    const e = new Error('INVALID_SERVER_JSON');
    e.status = r.status;
    throw e;
  }
  return data;
}
export const api = {
  oidcConfig: () => request('/api/v1/auth/oidc/config'),
  oidcMobileStart: ({ provider, state, nonce, codeChallenge }) => {
    const q = new URLSearchParams({ provider, state, nonce, codeChallenge });
    return request(`/api/v1/auth/oidc/mobile-start?${q.toString()}`);
  },
  oidcMobileExchange: payload => request('/api/v1/auth/oidc/mobile-exchange', {
    method: 'POST',
    authSnapshot: { token: '' },
    body: JSON.stringify(payload)
  }),

  login: (email, password, organizationId) => request('/api/v1/auth/mobile-login', {
    method: 'POST',
    body: JSON.stringify({
      email,
      password,
      ...(organizationId ? { organizationId } : {})
    })
  }),
  acceptInvitation: (inviteToken, password, name) => request('/api/v1/auth/invitations/accept', {
    method: 'POST',
    body: JSON.stringify({ inviteToken, password, name })
  }),
  logout: () => request('/api/v1/auth/logout', { method: 'POST', timeoutMs: 5000 }),
  me: () => request('/api/v1/me'),
  notifications: () => request('/api/v1/notifications'),
  markNotificationRead: id => request(`/api/v1/notifications/${encodeURIComponent(id)}/read`, { method: 'POST', body: '{}' }),
  contract: () => request(`/api/v1/client-contract?mobileVersion=${ encodeURIComponent(MOBILE_VERSION) }`),
  metrics: () => request('/api/v1/metrics'),
  operationalCodeLookup: code => request(`/api/v1/operational-codes?code=${encodeURIComponent(code)}`),
  workOrders: () => request('/api/v1/work-orders'),
  workOrder: id => request(`/api/v1/work-orders/${ encodeURIComponent(id) }`),
  updateWorkOrder: (id, payload) => request(`/api/v1/work-orders/${ encodeURIComponent(id) }`, {
    method: 'PATCH',
    body: JSON.stringify(payload)
  }),
  transition: (id, toStatus) => request(`/api/v1/work-orders/${ encodeURIComponent(id) }/transition`, {
    method: 'POST',
    body: JSON.stringify({ toStatus })
  }),
  comments: id => request(`/api/v1/work-orders/${ encodeURIComponent(id) }/comments`),
  addComment: (id, body) => request(`/api/v1/work-orders/${ encodeURIComponent(id) }/comments`, {
    method: 'POST',
    body: JSON.stringify({ body })
  }),
  appointments: (params = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ''));
    return request(`/api/v1/appointments${ q.toString() ? `?${ q }` : '' }`);
  },
  appointment: id => request(`/api/v1/appointments/${ encodeURIComponent(id) }`),
  fieldToday: date => request(`/api/v1/field/today${ date ? `?date=${ encodeURIComponent(date) }` : '' }`),
  mapViewport: ({ west, south, east, north, limit = 1000 }) => request(`/api/v1/map/viewport?${new URLSearchParams({ west: String(west), south: String(south), east: String(east), north: String(north), limit: String(Math.min(Math.max(Number(limit) || 1000, 1), 1000)) })}`),
  onMyWay: id => request(`/api/v1/appointments/${ encodeURIComponent(id) }/on-my-way`, {
    method: 'POST',
    headers: { 'Idempotency-Key': clientEventId() }
  }),
  completionPackage: id => request(`/api/v1/work-orders/${ encodeURIComponent(id) }/completion-package`),
  safetyChecklists: () => request('/api/v1/safety-checklists'),
  acknowledgeSafety: payload => request('/api/v1/safety-acknowledgements', {
    method: 'POST',
    body: JSON.stringify(payload)
  }),
  sync: (block, authSnapshot) => request('/api/v1/sync', {
    method: 'POST',
    authSnapshot,
    headers: { 'X-Sync-Block-Id': block?.blockId || '' },
    body: JSON.stringify(block?.events ? block : { blockId: clientEventId(), blockVersion: 1, events: block })
  }),
  doctor: () => request('/api/v1/operations/doctor'),
  timeEntries: (params = {}) => { const q = new URLSearchParams(Object.entries(params).filter(([,v])=>v!==undefined&&v!==null&&v!=='')); return request(`/api/v1/time-entries${q.toString()?`?${q}`:''}`); },
  startTimeEntry: (workOrderId, payload = {}) => request('/api/v1/time-entries/start', { method:'POST', body:JSON.stringify({workOrderId,...payload}) }),
  stopTimeEntry: (id, payload = {}) => request(`/api/v1/time-entries/${encodeURIComponent(id)}/stop`, { method:'POST', body:JSON.stringify(payload) }),
  workOrderTimeSummary: id => request(`/api/v1/work-orders/${encodeURIComponent(id)}/time-summary`),
  syncConflicts: status => request(`/api/v1/sync/conflicts${status?`?status=${encodeURIComponent(status)}`:''}`),
  resolveSyncConflict: (id, payload) => request(`/api/v1/sync/conflicts/${encodeURIComponent(id)}/resolve`, { method:'POST', body:JSON.stringify(payload) }),
  aiStatus: () => request('/api/v1/ai/status'),
  aiWorkOrderSummary: id => request(`/api/v1/ai/work-orders/${encodeURIComponent(id)}/summary`, { method:'POST', body:'{}' }),
  initiateEvidenceUpload: (id, payload, idempotencyKey, authSnapshot) => request(`/api/v1/work-orders/${ encodeURIComponent(id) }/evidence-uploads`, {
    method: 'POST',
    authSnapshot,
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    body: JSON.stringify(payload)
  }),
  putEvidenceUploadChunk: (uploadId, index, contentBase64, authSnapshot) => request(`/api/v1/evidence-uploads/${ encodeURIComponent(uploadId) }/chunks/${ encodeURIComponent(index) }`, {
    method: 'PUT',
    authSnapshot,
    timeoutMs: 60000,
    headers: { 'Idempotency-Key': `${uploadId}:${index}` },
    body: JSON.stringify({ contentBase64 })
  }),
  completeEvidenceUpload: (uploadId, authSnapshot) => request(`/api/v1/evidence-uploads/${ encodeURIComponent(uploadId) }/complete`, {
    method: 'POST',
    authSnapshot,
    timeoutMs: 60000,
    headers: { 'Idempotency-Key': `${uploadId}:complete` },
    body: '{}'
  }),
  attachment: (id, payload, idempotencyKey, authSnapshot) => request(`/api/v1/work-orders/${ encodeURIComponent(id) }/attachments`, {
    method: 'POST',
    authSnapshot,
    headers: idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {},
    body: JSON.stringify(payload)
  }),
  fieldDurationForecast: id => request(`/api/v1/work-orders/${encodeURIComponent(id)}/field-duration-forecast`),
  signoffChallenge: (id, documentSha256) => request(`/api/v1/work-orders/${encodeURIComponent(id)}/signoff-assurance/challenge`, { method:'POST', body:JSON.stringify({documentSha256}) }),
  signoffAssuranceComplete: (id, payload) => request(`/api/v1/work-orders/${encodeURIComponent(id)}/signoff-assurance/complete`, { method:'POST', body:JSON.stringify(payload) }),
  signoffAssurance: (id, payload) => request(`/api/v1/work-orders/${encodeURIComponent(id)}/signoff-assurance`, { method:'POST', body:JSON.stringify(payload) }),
  fieldInvoice: (id, payload) => request(`/api/v1/work-orders/${encodeURIComponent(id)}/field-invoice`, { method:'POST', body:JSON.stringify(payload) }),
  dynamicGeofenceEvaluate: payload => request('/api/v1/geofences/dynamic-evaluate', { method:'POST', body:JSON.stringify(payload) }),
  contactCenterStatus: () => request('/api/v1/contact-center/status'),
  contactCenterLanguages: () => request('/api/v1/contact-center/languages'),
  contactCenterCreateConversation: ({ channel = 'web_chat', languageCode, consentAccepted }) => request('/api/v1/contact-center/conversations', {
    method: 'POST', headers: { 'Idempotency-Key': clientEventId() },
    body: JSON.stringify({ channel, languageCode, consentAccepted: consentAccepted === true })
  }),
  contactCenterSendMessage: (id, content, clientMessageId = 'mobile:' + clientEventId()) => request('/api/v1/contact-center/conversations/' + encodeURIComponent(id) + '/messages', {
    method: 'POST', headers: { 'Idempotency-Key': clientEventId() },
    body: JSON.stringify({ content, clientMessageId })
  }),
  contactCenterRequestHuman: id => request('/api/v1/contact-center/conversations/' + encodeURIComponent(id) + '/handoff', {
    method: 'POST', headers: { 'Idempotency-Key': clientEventId() },
    body: JSON.stringify({ detail: 'Customer requested a human representative.', priority: 'high' })
  }),
  contactCenterHandoffs: (status='open') => request('/api/v1/contact-center/handoffs?status='+encodeURIComponent(status)+'&limit=50'),
  contactCenterConversation: id => request('/api/v1/contact-center/conversations/'+encodeURIComponent(id)),
  contactCenterClaimHandoff: id => request('/api/v1/contact-center/handoffs/'+encodeURIComponent(id)+'/claim',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:'{}'}),
  contactCenterHumanReply: (id,content) => request('/api/v1/contact-center/conversations/'+encodeURIComponent(id)+'/human-reply',{method:'POST',body:JSON.stringify({content,clientMessageId:'human:'+clientEventId()})}),
  contactCenterResolveHandoff: (id,note) => request('/api/v1/contact-center/handoffs/'+encodeURIComponent(id)+'/resolve',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify({note})}),
  contactCenterSupervisorAgents: () => request('/api/v1/contact-center/supervisor/agents'),
  contactCenterSupervisorActivity: () => request('/api/v1/contact-center/supervisor/activity'),
  contactCenterCrmCustomers: query => request('/api/v1/contact-center/crm/customers?query='+encodeURIComponent(query)),
  contactCenterCustomerProfile: id => request('/api/v1/contact-center/conversations/'+encodeURIComponent(id)+'/customer-profile'),
  contactCenterLinkCustomer: (conversationId,customerId) => request('/api/v1/contact-center/conversations/'+encodeURIComponent(conversationId)+'/customer-link',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify({customerId})}),
  contactCenterReassignHandoff: (id,assignedTo,reason) => request('/api/v1/contact-center/handoffs/'+encodeURIComponent(id)+'/reassign',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify({assignedTo,reason})}),
  controlPlaneSnapshot: () => request('/api/v1/control-plane'),
  controlPlaneSetSafeMode: (enabled,reason) => request('/api/v1/control-plane/safe-mode',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify({enabled,reason})}),
  operationsDailyBrief: date => request('/api/v1/operations/daily-brief'+(date?'?date='+encodeURIComponent(date):'')),
  operationsCockpit: () => request('/api/v1/operations/cockpit'),
  controlTower: () => request('/api/v1/control-tower'),
  decisionEngine: () => request('/api/v1/decision-engine'),
  workflows: () => request('/api/v1/workflows'),
  workflowTransitionPreview: (workOrderId,toStatus) => request('/api/v1/work-orders/'+encodeURIComponent(workOrderId)+'/workflow-transition-preview',{method:'POST',body:JSON.stringify({toStatus})}),
  operationalSimulation: scenario => request('/api/v1/autopilot/simulations',{method:'POST',body:JSON.stringify({scenario,rollback:true})}),
  workflowVersions: id => request('/api/v1/workflows/'+encodeURIComponent(id)+'/versions'),
  observabilityPerformance: () => request('/api/v1/observability/performance'),
  valueIntelligence: () => request('/api/v1/value-intelligence'),
  financialSettings: () => request('/api/v1/financial-settings'),
  estimates: status => request('/api/v1/estimates'+(status?'?status='+encodeURIComponent(status):'')),
  platformTwinSnapshots: limit => request('/api/v1/platform/twin/snapshots?limit='+encodeURIComponent(limit||20)),
  platformTwinIntegrity: () => request('/api/v1/platform/twin/integrity'),
  platformTwinCreateSnapshot: () => request('/api/v1/platform/twin/snapshots',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:'{}'}),
  runAiAgent: instruction => request('/api/v1/ai/agent/run',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify({instruction})}),
  autopilotProposals: status => request('/api/v1/autopilot/proposals?limit=50'+(status?'&status='+encodeURIComponent(status):'')),
  approveAutopilotProposal: id => request('/api/v1/autopilot/proposals/'+encodeURIComponent(id)+'/approve',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:'{}'}),
  rejectAutopilotProposal: (id,reason) => request('/api/v1/autopilot/proposals/'+encodeURIComponent(id)+'/reject',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify({reason})}),

  customerDirectory: () => request('/api/v1/customers'),
  issueCustomerPortalAccess: (customerId,ttlHours) => request('/api/v1/portal/access',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify({customerId,ttlHours})}),
  // Customer portal uses its own HttpOnly cookie session; never attach employee auth.
  portalExchange: token => request('/api/v1/portal/exchange', {
    method: 'POST', authSnapshot: { token: '' }, portalSession: true,
    body: JSON.stringify({ token })
  }),
  portalLogout: () => request('/api/v1/portal/logout', { method: 'POST', authSnapshot: { token: '' }, portalSession: true, body: '{}' }),
  portalOverview: () => request('/api/v1/portal/overview', { portalSession: true }),
  portalCatalog: filters => {
    const q = new URLSearchParams(Object.entries(filters || {}).filter(([,v])=>v!==undefined&&v!==null&&v!==''));
    return request('/api/v1/portal/catalog' + (q.toString() ? '?' + q : ''), { portalSession: true });
  },
  portalOrders: () => request('/api/v1/portal/orders', { portalSession: true }),
  portalOrder: id => request('/api/v1/portal/orders/' + encodeURIComponent(id), { portalSession: true }),
  portalRequestOrderCancellation: (id,reason) => request('/api/v1/portal/orders/'+encodeURIComponent(id)+'/cancellation-request',{method:'POST',portalSession:true,headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify({reason})}),
  portalCreateOrder: payload => request('/api/v1/portal/orders', {
    method: 'POST', portalSession: true,
    headers: { 'Idempotency-Key': clientEventId() }, body: JSON.stringify(payload)
  }),
  portalWorkOrder: id => request('/api/v1/portal/work-orders/' + encodeURIComponent(id), { portalSession: true }),
  portalReschedule: (id,payload) => request('/api/v1/portal/appointments/' + encodeURIComponent(id), {
    method: 'PATCH', portalSession: true,
    headers: { 'Idempotency-Key': clientEventId() }, body: JSON.stringify(payload)
  }),
  marketplaceCatalog: filters => {
    const q = new URLSearchParams(Object.entries(filters || {}).filter(([,v])=>v!==undefined&&v!==null&&v!==''));
    return request('/api/v1/marketplace/catalog' + (q.toString() ? '?' + q : ''));
  },
  marketplaceOrders: () => request('/api/v1/marketplace/orders'),
  marketplaceOrder: id => request('/api/v1/marketplace/orders/' + encodeURIComponent(id)),
  marketplaceCreateOrder: payload => request('/api/v1/marketplace/orders', { method:'POST', headers:{'Idempotency-Key':clientEventId()}, body:JSON.stringify(payload) }),
  marketplaceTransitionOrder: (id,payload) => request('/api/v1/marketplace/orders/' + encodeURIComponent(id) + '/transition', { method:'POST', headers:{'Idempotency-Key':clientEventId()}, body:JSON.stringify(payload) }),
  marketplaceRecordOrderPick: (id,payload,idempotencyKey=clientEventId()) => request('/api/v1/marketplace/orders/' + encodeURIComponent(id) + '/picks', { method:'POST', headers:{'Idempotency-Key':idempotencyKey}, body:JSON.stringify(payload) }),
  marketplaceCompleteOrderPicking: (id,payload={}) => request('/api/v1/marketplace/orders/' + encodeURIComponent(id) + '/picking/complete', { method:'POST', headers:{'Idempotency-Key':clientEventId()}, body:JSON.stringify(payload) }),
  marketplaceCompleteOrderPacking: (id,payload) => request('/api/v1/marketplace/orders/' + encodeURIComponent(id) + '/packing/complete', { method:'POST', headers:{'Idempotency-Key':clientEventId()}, body:JSON.stringify(payload) }),
  supplyWarehouses: () => request('/api/v1/supply/warehouses'),
  supplyBins: warehouseId => request('/api/v1/supply/bins' + (warehouseId ? '?warehouseId=' + encodeURIComponent(warehouseId) : '')),
  supplyItems: filters => {
    const q = new URLSearchParams(Object.entries(filters || {}).filter(([,v])=>v!==undefined&&v!==null&&v!==''));
    return request('/api/v1/supply/items' + (q.toString() ? '?' + q : ''));
  },
  supplyCycleCounts: () => request('/api/v1/supply/cycle-counts'),
  supplyCycleCount: id => request('/api/v1/supply/cycle-counts/'+encodeURIComponent(id)),
  supplyCreateCycleCount: payload => request('/api/v1/supply/cycle-counts',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify(payload)}),
  supplyAddCycleCountLine: (id,payload) => request('/api/v1/supply/cycle-counts/'+encodeURIComponent(id)+'/lines',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify(payload)}),
  supplyRecordCycleCountLine: (id,lineId,payload) => request('/api/v1/supply/cycle-counts/'+encodeURIComponent(id)+'/lines/'+encodeURIComponent(lineId),{method:'PATCH',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify(payload)}),
  supplySubmitCycleCount: id => request('/api/v1/supply/cycle-counts/'+encodeURIComponent(id)+'/submit',{method:'POST',headers:{'Idempotency-Key':clientEventId()}}),
  supplyApproveCycleCount: (id,reason) => request('/api/v1/supply/cycle-counts/'+encodeURIComponent(id)+'/approve',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify({reason})}),
  supplyStock: () => request('/api/v1/supply/stock'),
  supplyStockLedger: filters => {
    const q = new URLSearchParams(Object.entries(filters || {}).filter(([,v])=>v!==undefined&&v!==null&&v!==''));
    return request('/api/v1/supply/stock/ledger' + (q.toString() ? '?' + q : ''));
  },
  supplyReservations: filters => {
    const q = new URLSearchParams(Object.entries(filters || {}).filter(([,v])=>v!==undefined&&v!==null&&v!==''));
    return request('/api/v1/supply/stock/reservations' + (q.toString() ? '?' + q : ''));
  },
  supplyAdjustStock: payload => request('/api/v1/supply/stock/adjust', { method:'POST', headers:{'Idempotency-Key':clientEventId()}, body:JSON.stringify(payload) }),
  supplyTransferStock: payload => request('/api/v1/supply/stock/transfer', { method:'POST', headers:{'Idempotency-Key':clientEventId()}, body:JSON.stringify(payload) }),
  supplySuppliers: () => request('/api/v1/supply/suppliers'),
  supplyCreateSupplier: payload => request('/api/v1/supply/suppliers', { method:'POST', headers:{'Idempotency-Key':clientEventId()}, body:JSON.stringify(payload) }),
  supplyPurchaseOrders: () => request('/api/v1/supply/purchase-orders'),
  supplyPurchaseOrder: id => request('/api/v1/supply/purchase-orders/' + encodeURIComponent(id)),
  supplyCreatePurchaseOrder: payload => request('/api/v1/supply/purchase-orders', { method:'POST', headers:{'Idempotency-Key':clientEventId()}, body:JSON.stringify(payload) }),
  supplyApprovePurchaseOrder: id => request('/api/v1/supply/purchase-orders/' + encodeURIComponent(id) + '/approve', { method:'POST', headers:{'Idempotency-Key':clientEventId()}, body:'{}' }),
  supplyReceivePurchaseOrder: (id,payload) => request('/api/v1/supply/purchase-orders/' + encodeURIComponent(id) + '/receive', { method:'POST', headers:{'Idempotency-Key':clientEventId()}, body:JSON.stringify(payload) }),
  supplyWorkOrderParts: id => request('/api/v1/work-orders/'+encodeURIComponent(id)+'/parts'),
  supplyConsumeWorkOrderPart: id => request('/api/v1/work-order-parts/'+encodeURIComponent(id)+'/consume',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:'{}'}),
  supplyReleaseWorkOrderPart: (id,reason) => request('/api/v1/work-order-parts/'+encodeURIComponent(id)+'/release',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify({reason})}),
  supplyReturnWorkOrderPart: (id,reason) => request('/api/v1/work-order-parts/'+encodeURIComponent(id)+'/return',{method:'POST',headers:{'Idempotency-Key':clientEventId()},body:JSON.stringify({reason})}),
  // Control Room is an explicit allowlist of the same read-only sources used by control-room.js.
  controlRoomRead: room => {
    const paths = {
      dispatch: '/api/v1/dispatch-board',
      assurance: '/api/v1/work-orders?limit=100',
      inventory: '/api/v1/inventory',
      field: '/api/v1/field/live-snapshot',
      incident: '/api/v1/security-center',
      tenant: '/api/v1/security/authorization-decisions?limit=100',
      billing: '/api/v1/billing/providers',
      release: '/api/verify/release'
    };
    // These two rooms are first-class entries in backend/web/control-rooms.html.
    // Reuse their existing authenticated API methods rather than inventing routes.
    const readers = {
      contact: () => api.contactCenterHandoffs('open'),
      twin: async () => {
        const [snapshots, integrity] = await Promise.all([
          api.platformTwinSnapshots(20),
          api.platformTwinIntegrity()
        ]);
        return { snapshots, integrity };
      }
    };
    if (Object.prototype.hasOwnProperty.call(readers, room)) return readers[room]();
    if (!Object.prototype.hasOwnProperty.call(paths, room)) throw new Error('CONTROL_ROOM_NOT_ALLOWED');
    return request(paths[room]);
  },
  // Mirrors control-room.js loadAudit() and the tenant-context API handler.
  controlRoomAuditRead: resourceId => {
    const id = String(resourceId || '').trim();
    if (!id || id.length > 256) throw new Error('CONTROL_ROOM_AUDIT_RESOURCE_ID_INVALID');
    return request('/api/v1/audit?resourceId=' + encodeURIComponent(id));
  },
  // Executive Command mirrors the web source register with independent, fail-closed reads.
  executiveCommandSources: async () => {
    const sources = [
      ['dispatch', () => request('/api/v1/dispatch-board')],
      ['contact', () => request('/api/v1/contact-center/handoffs?status=open&limit=50')],
      ['twin', () => request('/api/v1/platform/twin')],
      ['finance', () => request('/api/v1/operations/cockpit?includeFinancialPortfolio=true')],
      ['security', () => request('/api/v1/security-center')],
      ['workflows', () => request('/api/v1/workflows')],
      ['evidence', () => request('/api/v1/autopilot/evidence-center?limit=100')],
      ['integrity', () => request('/api/v1/autopilot/evidence-integrity?limit=50')],
      ['safety', () => request('/api/v1/autopilot/safety-contract?limit=100')],
      ['guardrails', () => request('/api/v1/autopilot/guardrails')],
      ['governance', () => request('/api/v1/organization/governance')],
      ['isolation', () => request('/api/v1/governance/domain-isolation')]
    ];
    const entries = await Promise.all(sources.map(async ([key, load]) => {
      try { return [key, { ok: true, data: await load() }]; }
      catch (error) {
        return [key, { ok: false, status: Number(error?.status) || 0, error: error?.message || 'Source unavailable' }];
      }
    }));
    return Object.fromEntries(entries);
  },
  verifyReleaseProof: () => request('/api/verify/release'),
  verifyDeploymentProof: () => request('/api/verify/deployment'),
  verifyDatabaseSecurityProof: () => request('/api/verify/database-security'),
  runtimeHealthProof: () => request('/api/health'),
  executiveCommandSummary: results => {
    const recordKeys = {
      dispatch: ['appointments','unassigned','items','rows','workOrders'],
      contact: ['items','handoffs','rows'],
      finance: ['rows','items'],
      security: ['incidents','findings','items','rows','alerts'],
      workflows: ['items','workflows','rows'],
      evidence: ['items','entries','records','findings'],
      integrity: ['items','entries','records','findings'],
      safety: ['items','policies','records','results'],
      guardrails: ['items','policies','rows']
    };
    return Object.fromEntries(Object.entries(results || {}).map(([key, result]) => {
      if (!result?.ok) return [key, { ok: false, status: result?.status || 0, error: result?.error || 'Source unavailable', records: null }];
      const data = result.data;
      const keys = recordKeys[key] || [];
      let records = Array.isArray(data) ? data.length : null;
      if (records === null && data && typeof data === 'object') {
        const field = keys.find(name => Array.isArray(data[name]));
        if (field) records = data[field].length;
      }
      return [key, { ok: true, records, data }];
    }));
  }
};
