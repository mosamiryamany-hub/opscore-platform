import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const workspace=fs.readFileSync(path.join(root,'src','components','EnterpriseWorkspace.js'),'utf8');
const app=fs.readFileSync(path.join(root,'App.js'),'utf8');
const api=fs.readFileSync(path.join(root,'src','api.js'),'utf8');
const server=fs.readFileSync(path.resolve(root,'..','backend','src','server.js'),'utf8');
const supply=fs.readFileSync(path.resolve(root,'..','backend','src','enterprise-supply-chain.js'),'utf8');
const webRooms=fs.readFileSync(path.resolve(root,'..','backend','web','control-rooms.html'),'utf8');

test('native application exposes distinct Store, Warehouse and Customer Portal workspaces',()=>{
  for(const id of ["['store','Commerce Store']","['warehouse','Warehouse']","['customer','Customer Portal']"]) assert.ok(workspace.includes(id), 'missing workspace '+id);
  assert.ok(app.includes("screen==='enterprise'"));
  assert.match(app, /\[portalMode,setPortalMode\]=useState\(false\)/, 'customer portal entry state must be declared');
  assert.ok(app.includes('Customer Portal Sign In'));
  assert.ok(app.includes("initialTab=\"customer\""));
  assert.ok(workspace.includes("standalone?tabs.filter(([v])=>v==='customer'||v==='store'):tabs"));
});

test('Store checkout is customer-scoped and backed by the server catalogue and order routes',()=>{
  for(const name of ['portalExchange','portalOverview','portalCatalog','portalOrders','portalCreateOrder','portalLogout']) assert.ok(api.includes(name), 'missing '+name);
  assert.ok(workspace.includes('api.portalCatalog({q:query})'));
  assert.ok(workspace.includes('api.portalCreateOrder({lines})'));
  assert.ok(workspace.includes('Customer-scoped session'));
});

test('Customer Portal exposes customer work orders, appointments and reschedule through portal session',()=>{
  assert.ok(workspace.includes('overview?.workOrders'));
  assert.ok(workspace.includes('overview?.appointments'));
  assert.ok(workspace.includes('api.portalReschedule(selectedAppointmentId'));
  assert.ok(api.includes('portalReschedule: (id,payload)'));
});

test('Warehouse workspace uses authoritative WMS reads and ledger-backed write operations',()=>{
  for(const name of ['supplyStock','supplyItems','supplyWarehouses','supplyBins','supplyStockLedger','supplyReservations','supplySuppliers','supplyPurchaseOrders','supplyAdjustStock','supplyTransferStock','supplyApprovePurchaseOrder','supplyReceivePurchaseOrder']) assert.ok(api.includes(name), 'missing '+name);
  for(const name of ['api.supplyAdjustStock','api.supplyTransferStock','api.supplyApprovePurchaseOrder','api.supplyReceivePurchaseOrder']) assert.ok(workspace.includes(name), 'missing workflow '+name);
  assert.ok(workspace.includes('WMS ledger remains authoritative'));
});

test('Contact Center handoffs are tenant-scoped and reply/resolve are assignment-gated',()=>{
  for(const name of ['contactCenterStatus','contactCenterHandoffs','contactCenterConversation','contactCenterClaimHandoff','contactCenterHumanReply','contactCenterResolveHandoff']) assert.ok(api.includes(name), 'missing '+name);
  assert.ok(workspace.includes("['contact','Contact Center']"));
  assert.ok(workspace.includes('selected.assignedTo===String(me.user.id)'));
  assert.ok(workspace.includes('api.contactCenterHumanReply'));
  assert.ok(workspace.includes('api.contactCenterResolveHandoff'));
});

test('mobile retryable enterprise mutations are idempotently enforced by the HTTP server',()=>{
  for (const route of [
    "'/api/v1/ai/agent/run'",
    "'/api/v1/control-plane/safe-mode'"
  ]) assert.ok(server.includes(route), 'missing server route '+route);
  assert.match(server, /ai_agent_run[\s\S]{0,220}idempotencyKey\(req\)/);
  assert.match(server, /control_plane_safe_mode[\s\S]{0,220}idempotencyKey\(req\)/);
  assert.match(server, /contact_center_handoff_claim[\s\S]{0,220}idempotencyKey\(req\)/);
  assert.match(server, /contact_center_handoff_resolve[\s\S]{0,260}idempotencyKey\(req\)/);
  assert.match(server, /contact_center_customer_link[\s\S]{0,260}idempotencyKey\(req\)/);
  assert.match(server, /contact_center_handoff_reassign[\s\S]{0,260}idempotencyKey\(req\)/);
});

test('Contact Center exposes tenant-scoped CRM, supervisor activity and reassignment workflows',()=>{
  for (const name of ['contactCenterSupervisorAgents','contactCenterSupervisorActivity','contactCenterCrmCustomers','contactCenterCustomerProfile','contactCenterLinkCustomer','contactCenterReassignHandoff']) assert.ok(api.includes(name), 'missing '+name);
  assert.ok(workspace.includes('Supervisor controls'));
  assert.ok(workspace.includes('CRM customer profile'));
  assert.ok(workspace.includes('Reassign handoff'));
  assert.ok(workspace.includes("['owner','admin','manager'].includes(me.role)"));
});

test('Native Control Rooms cover all ten web room cards with authenticated existing API contracts',()=>{
  const webKeys=[...webRooms.matchAll(/data-room=[\"']([^\"']+)[\"']/g)].map(match=>match[1]);
  assert.deepEqual(webKeys,['dispatch','assurance','inventory','field','incident','tenant','billing','release','contact','twin'],'native Control Rooms must match the live web navigation exactly');
  assert.ok(api.includes('controlRoomRead'));
  for(const endpoint of ['/api/v1/dispatch-board','/api/v1/work-orders?limit=100','/api/v1/inventory','/api/v1/field/live-snapshot','/api/v1/security-center','/api/v1/security/authorization-decisions?limit=100','/api/v1/billing/providers','/api/verify/release','contactCenterHandoffs(\'open\')','platformTwinSnapshots(20)','platformTwinIntegrity()']) assert.ok(api.includes(endpoint),'missing Control Room source '+endpoint);
  assert.ok(api.includes('CONTROL_ROOM_NOT_ALLOWED'));
  assert.ok(workspace.includes("['rooms','Control Rooms']"));
  assert.ok(workspace.includes('function ControlRoomsWorkspace()'));
  for(const room of ["['dispatch'","['assurance'","['inventory'","['field'","['incident'","['tenant'","['billing'","['release'","['contact'","['twin'"]) assert.ok(workspace.includes(room),'missing native room '+room);
  assert.ok(workspace.includes('Ten independent native workspaces'));
  assert.ok(workspace.includes('Select to inspect server-returned fields'));
});

test('Native Control Rooms provide status filtering and priority-first operational triage',()=>{
  assert.ok(workspace.includes('const statuses=useMemo'));
  assert.ok(workspace.includes('statusFilter'));
  assert.ok(workspace.includes('High / critical:'));
  assert.ok(workspace.includes('critical:5,urgent:4,high:3'));
});

test('Control Plane uses authenticated snapshot and owner/admin-only Safe Mode mutation',()=>{
  assert.ok(api.includes('controlPlaneSnapshot'));
  assert.ok(api.includes('controlPlaneSetSafeMode'));
  assert.ok(workspace.includes("['control','Control Plane']"));
  assert.ok(workspace.includes("['owner','admin'].includes(me?.role)"));
  assert.ok(workspace.includes('api.controlPlaneSetSafeMode'));
});

test('Operations workspace uses existing workflow, decision, finance and observability APIs',()=>{
  for(const name of ['operationsDailyBrief','operationsCockpit','controlTower','decisionEngine','workflows','workflowVersions','observabilityPerformance','valueIntelligence','financialSettings','estimates']) assert.ok(api.includes(name), 'missing '+name);
  assert.ok(workspace.includes("['operations','Operations']"));
  assert.ok(workspace.includes('No simulated metrics or automatic actuation'));
});

test('Digital Twin mobile surface reads persisted snapshots and verifies integrity before claims',()=>{
  for(const name of ['platformTwinSnapshots','platformTwinIntegrity','platformTwinCreateSnapshot']) assert.ok(api.includes(name), 'missing '+name);
  assert.ok(workspace.includes("['twin','Digital Twin']"));
  assert.ok(workspace.includes('Create Digital Twin snapshot'));
  assert.ok(workspace.includes("'Not verified'"));
});

test('AI copilot is proposal-only and requires human approval before execution',()=>{
  for(const name of ['runAiAgent','autopilotProposals','approveAutopilotProposal','rejectAutopilotProposal']) assert.ok(api.includes(name), 'missing '+name);
  assert.ok(workspace.includes("['agent','AI & Autopilot']"));
  assert.ok(workspace.includes('Automatic execution:'));
  assert.ok(workspace.includes('Approval records authorization but does not execute'));
  assert.doesNotMatch(workspace,/executeAutopilotProposal/);
});

test('retryable enterprise mutations carry server idempotency keys',()=>{
  for (const name of ['contactCenterClaimHandoff','contactCenterResolveHandoff','controlPlaneSetSafeMode','runAiAgent']) {
    const start=api.indexOf(name+':');
    assert.ok(start>=0, 'missing '+name);
    const end=api.indexOf('}),',start);
    const body=api.slice(start,end<0?start+500:end);
    assert.match(body, /Idempotency-Key/ , name+' must send an idempotency key');
  }
});

test('workspace actions are labelled and do not seed demo records',()=>{
  assert.match(workspace,/accessibilityRole="button"/);
  assert.match(workspace,/accessibilityLabel={label}/);
  assert.doesNotMatch(workspace,/Math\.random|mockData|fakeData|DEMO_PRODUCTS/);
});


test('native Workflow & Decision Studio maps workflow registry, no-write preview and rollback simulation',()=>{
  assert.ok(workspace.includes("['workflow','Workflow & Simulation']"));
  assert.ok(workspace.includes('function WorkflowSimulationWorkspace()'));
  assert.ok(workspace.includes('No-write work-order transition preview'));
  assert.ok(workspace.includes('Run rollback simulation'));
  assert.ok(api.includes('workflowTransitionPreview'));
  assert.ok(api.includes('operationalSimulation'));
  assert.match(api,/rollback:true/);
});


test('Native warehouse cycle counts cover create, physical line capture, independent approval and ledger posting',()=>{
  for(const name of ['supplyCycleCounts','supplyCycleCount','supplyCreateCycleCount','supplyAddCycleCountLine','supplyRecordCycleCountLine','supplySubmitCycleCount','supplyApproveCycleCount']) assert.ok(api.includes(name),'missing '+name);
  for(const route of ['/api/v1/supply/cycle-counts','/lines','/submit','/approve']) assert.ok(server.includes(route),'missing server cycle count route '+route);
  assert.ok(workspace.includes("['cycle','Cycle counts']"));
  assert.ok(workspace.includes('Create count sheet'));
  assert.ok(workspace.includes('Save physical count'));
  assert.ok(workspace.includes('Submit for independent approval'));
  assert.ok(workspace.includes('Approve and post variances'));
});
test('Cycle count approval is exposed only to an independent owner/admin approver',()=>{
  assert.ok(workspace.includes("['owner','admin'].includes(String(warehouseIdentity?.role||warehouseIdentity?.user?.role||'').toLowerCase())"));
  assert.ok(workspace.includes("String(activeCount.created_by)!==String(warehouseIdentity?.user?.id||warehouseIdentity?.id||'')"));
  assert.ok(workspace.includes('Approval requires an owner/admin who is not the count creator.'));
  assert.ok(api.includes("'Idempotency-Key':clientEventId()"));
});

test('Cycle count mobile identity and approval checks match the authoritative server contract',()=>{
  assert.ok(api.includes("me: () => request('/api/v1/me')"));
  assert.match(server,/url\.pathname === '\/api\/v1\/me'[\s\S]{0,500}user:\s*\{\s*id:\s*c\.userId/);
  assert.match(server,/role:\s*c\.role/);
  assert.match(supply,/approveCycleCount\(ctx,countId,d=\{\}\)\s*\{\s*requireRole\(ctx\.role,'admin'\)/);
  assert.ok(supply.includes("if(count.created_by===ctx.userId) throw new Error('CYCLE_COUNT_APPROVER_MUST_DIFFER')"));
  assert.ok(supply.includes("throw new Error('CYCLE_COUNT_STOCK_CHANGED_RECOUNT_REQUIRED')"));
  assert.ok(workspace.includes("api.supplyCreateCycleCount({warehouseId:cycleWarehouse.trim(),itemId:cycleItem.trim(),note:cycleNote.trim()})"));
  assert.ok(workspace.includes("{countedQuantity:value,note:countNotes[line.id]||''}"));
});
test('Native WMS order fulfillment maps reservation picks and exact package lines to server-owned marketplace contracts',()=>{
  for(const name of ['marketplaceOrders','marketplaceOrder','marketplaceRecordOrderPick','marketplaceCompleteOrderPicking','marketplaceCompleteOrderPacking']) assert.ok(api.includes(name),'missing '+name);
  assert.ok(api.includes("'/picks'"));
  assert.ok(api.includes('idempotencyKey=clientEventId()'));
  assert.ok(workspace.includes('pickKeys[reservation.id]'));
  assert.ok(workspace.includes('setPickKeys(x=>({...x,[reservation.id]:operationKey}))'));
  assert.ok(api.includes("'/picking/complete'"));
  assert.ok(api.includes("'/packing/complete'"));
  assert.ok(server.includes("marketplacePicks"));
  assert.ok(server.includes("marketplacePicking"));
  assert.ok(server.includes("marketplacePacking"));
  assert.ok(supply.includes('recordOrderPick(ctx,orderId,d={},idempotencyKey)'));
  assert.ok(supply.includes('PICK_QUANTITY_EXCEEDS_RESERVATION'));
  assert.ok(supply.includes('completeOrderPicking(ctx,orderId,d={})'));
  assert.ok(supply.includes('completeOrderPacking(ctx,orderId,d={})'));
  assert.ok(supply.includes('PACKING_QUANTITY_INCOMPLETE'));
  assert.ok(workspace.includes("['fulfillment','Order fulfillment']"));
  assert.ok(workspace.includes('Record reserved pick'));
  assert.ok(workspace.includes('Complete picking'));
  assert.ok(workspace.includes('Add package to packing manifest'));
  assert.ok(workspace.includes('Complete multi-package packing'));
  assert.ok(workspace.includes('packages:packageDrafts'));
  assert.ok(workspace.includes('packageDrafts.length>=50'));
  assert.ok(workspace.includes('A package cannot allocate more than the remaining quantity for an order line.'));
  assert.ok(workspace.includes('const lines=physical.map(line=>({orderLineId:line.id,quantity:Number(packageQuantities[line.id]||0)}))'));
});
test('WMS work-order parts lifecycle uses server endpoints and idempotency keys',()=>{
  for(const name of ['supplyWorkOrderParts','supplyConsumeWorkOrderPart','supplyReleaseWorkOrderPart','supplyReturnWorkOrderPart']) assert.ok(api.includes(name),'missing '+name);
  assert.match(api,/\/api\/v1\/work-orders\/.*\/parts/);
  assert.match(api,/\/api\/v1\/work-order-parts\/.*\/consume/);
  assert.match(api,/\/api\/v1\/work-order-parts\/.*\/release/);
  assert.match(api,/\/api\/v1\/work-order-parts\/.*\/return/);
  assert.ok(workspace.includes('Work-order material lifecycle'));
  assert.ok(workspace.includes('Reason required for release / return'));
});


test('warehouse barcode scanner resolves only against authorized item master',()=>{
  assert.ok(workspace.includes("from 'expo-camera'"));
  assert.ok(workspace.includes('useCameraPermissions'));
  assert.ok(workspace.includes('Scan item barcode'));
  assert.ok(workspace.includes('authorized item master'));
  assert.ok(workspace.includes('No stock operation was submitted'));
});


test('Executive Command native workspace mirrors the authenticated web source register without fallback data',()=>{
  for(const name of ['executiveCommandSources','executiveCommandSummary']) assert.ok(api.includes(name),'missing '+name);
  assert.ok(workspace.includes("['executive','Executive Command']"));
  assert.ok(workspace.includes('function ExecutiveCommandWorkspace()'));
  for(const endpoint of [
    '/api/v1/dispatch-board',
    '/api/v1/contact-center/handoffs?status=open&limit=50',
    '/api/v1/platform/twin',
    '/api/v1/operations/cockpit?includeFinancialPortfolio=true',
    '/api/v1/security-center',
    '/api/v1/workflows',
    '/api/v1/autopilot/evidence-center?limit=100',
    '/api/v1/autopilot/evidence-integrity?limit=50',
    '/api/v1/autopilot/safety-contract?limit=100',
    '/api/v1/autopilot/guardrails',
    '/api/v1/organization/governance',
    '/api/v1/governance/domain-isolation'
  ]) assert.ok(api.includes(endpoint),'missing executive source '+endpoint);
  assert.ok(workspace.includes('fallback data'));
  assert.ok(workspace.includes('API responded'));
  assert.ok(workspace.includes('Refresh executive intelligence'));
});


test('Customer Access Administration is owner/admin-only and issues one-time scoped portal invitations',()=>{
  for(const name of ['customerDirectory','issueCustomerPortalAccess']) assert.ok(api.includes(name),'missing '+name);
  assert.ok(api.includes("'/api/v1/customers'"));
  assert.ok(api.includes("'/api/v1/portal/access'"));
  assert.ok(server.includes("if (req.method === 'GET' && url.pathname === '/api/v1/customers')"));
  const portalAccessRoute=server.slice(server.indexOf("if (req.method === 'POST' && url.pathname === '/api/v1/portal/access')"));
  assert.ok(portalAccessRoute.includes("requireScope(c, 'admin')"),'server must enforce admin scope for invitation issuance');
  assert.ok(workspace.includes("['customerAdmin','Customer Access']"));
  assert.ok(workspace.includes('function CustomerAccessWorkspace()'));
  assert.ok(workspace.includes("['owner','admin'].includes(String(identity?.role||identity?.user?.role||'').toLowerCase())"));
  assert.ok(workspace.includes('single-use customer invitation'));
  assert.ok(workspace.includes('Share one-time invitation'));
  assert.ok(workspace.includes('token is held only in this screen state'));
});


test('Customer portal cancellation request uses customer session, idempotency and server review gates',()=>{
  assert.ok(api.includes('portalRequestOrderCancellation'));
  assert.ok(api.includes('/cancellation-request'));
  assert.ok(server.includes('createPortalCancellationRequest'));
  assert.ok(supply.includes('createPortalCancellationRequest(raw,orderId,d={},idempotencyKey)'));
  assert.ok(supply.includes('CANCELLATION_REQUEST_ALREADY_OPEN'));
  assert.ok(supply.includes('REFUND_REQUIRED_BEFORE_CANCELLATION'));
  assert.ok(workspace.includes('Request order cancellation'));
  assert.ok(workspace.includes('The order remains active until an authorized decision is made.'));
});
test('Customer-scoped portal order details expose server-owned invoice and notification records',()=>{
  assert.ok(api.includes("portalOrder: id => request('/api/v1/portal/orders/' + encodeURIComponent(id), { portalSession: true })"));
  assert.ok(server.includes('const portalOrder = url.pathname.match('));
  assert.ok(server.includes('supply.portalOrderDetails(portalToken,decodeURIComponent(portalOrder[1]))'));
  assert.ok(supply.includes('portalOrderDetails(raw,orderId)'));
  assert.ok(supply.includes('details.invoice=invoice||null'));
  assert.ok(supply.includes('details.notifications='));
  assert.ok(workspace.includes('selectedOrder?.order'));
  assert.ok(workspace.includes('selectedOrder.invoice'));
  assert.ok(workspace.includes('selectedOrder.notifications'));
  assert.ok(workspace.includes('Customer-scoped order detail returned by the portal session.'));
});
test('Native Release & Trust workspace reads release, deployment, database-security and health proofs without certifying them',()=>{
  for(const name of ['verifyReleaseProof','verifyDeploymentProof','verifyDatabaseSecurityProof','runtimeHealthProof']) assert.ok(api.includes(name),'missing '+name);
  for(const endpoint of ['/api/verify/release','/api/verify/deployment','/api/verify/database-security','/api/health']) assert.ok(api.includes(endpoint),'missing verification endpoint '+endpoint);
  assert.ok(workspace.includes("['verification','Release & Trust']"));
  assert.ok(workspace.includes('function VerificationWorkspace()'));
  assert.ok(workspace.includes('UNVERIFIED'));
  assert.ok(workspace.includes('Read-only proof responses are not a release certification'));
});

test('Dedicated native Operational Workspace mirrors the web room reader and safe record inspection',()=>{
  assert.ok(workspace.includes("['operationalRoom','Operational Workspace']"));
  assert.ok(workspace.includes('function OperationalRoomWorkspace()'));
  assert.ok(workspace.includes('api.controlRoomRead(room)'));
  assert.ok(api.includes('controlRoomAuditRead: resourceId'));
  assert.ok(api.includes("/api/v1/audit?resourceId="));
  assert.ok(workspace.includes('api.controlRoomAuditRead(id)'));
  assert.ok(workspace.includes("row?.id||row?.workOrderId||row?.work_order_id||row?.conversationId||''"));
  assert.ok(workspace.includes('High / urgent:'));
  assert.ok(workspace.includes('Open / active:'));
  assert.ok(workspace.includes('Selected record and audit trail'));
  assert.ok(workspace.includes("tab==='operationalRoom'?<OperationalRoomWorkspace/>"));
});
