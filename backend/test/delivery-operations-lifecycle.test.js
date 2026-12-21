'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const path = require('node:path');
const DeliveryOperations = require('../src/delivery-operations');
const migration = fs.readFileSync(path.join(__dirname, '../sql/sqlite/113_delivery_operations.sql'), 'utf8');
function fixture() {
  const db = new DatabaseSync(':memory:');
  db.exec(`PRAGMA foreign_keys = ON;
    CREATE TABLE organizations(id TEXT PRIMARY KEY);
    CREATE TABLE users(id TEXT PRIMARY KEY);
    CREATE TABLE memberships(user_id TEXT NOT NULL, organization_id TEXT NOT NULL, role TEXT NOT NULL, PRIMARY KEY(user_id,organization_id));
    CREATE TABLE customers(id TEXT PRIMARY KEY, organization_id TEXT NOT NULL, name TEXT NOT NULL);
    CREATE TABLE sc_customer_orders(id TEXT PRIMARY KEY, organization_id TEXT NOT NULL, customer_id TEXT NOT NULL, order_number TEXT NOT NULL, status TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE(organization_id,id));
    CREATE TABLE sc_shipments(id TEXT PRIMARY KEY, organization_id TEXT NOT NULL, order_id TEXT NOT NULL, carrier TEXT, tracking_number TEXT, tracking_url TEXT, shipment_status TEXT NOT NULL, shipped_at TEXT, delivered_at TEXT, updated_at TEXT NOT NULL, UNIQUE(organization_id,id), FOREIGN KEY(organization_id,order_id) REFERENCES sc_customer_orders(organization_id,id));
    CREATE TABLE sc_customer_order_events(id TEXT PRIMARY KEY, organization_id TEXT NOT NULL, order_id TEXT NOT NULL, event_type TEXT NOT NULL, from_status TEXT, to_status TEXT NOT NULL, actor_type TEXT NOT NULL, actor_user_id TEXT NOT NULL, note TEXT NOT NULL, metadata_json TEXT NOT NULL, created_at TEXT NOT NULL);
    CREATE TABLE audit_log(id TEXT PRIMARY KEY, organization_id TEXT, actor_user_id TEXT, action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT, metadata_json TEXT NOT NULL, created_at TEXT NOT NULL, previous_hash TEXT NOT NULL, event_hash TEXT NOT NULL);
  `);
  db.exec(migration);
  db.prepare('INSERT INTO organizations(id) VALUES(?),(?)').run('org-a','org-b');
  db.prepare('INSERT INTO users(id) VALUES(?),(?),(?)').run('owner-a','courier-a','outsider-b');
  db.prepare('INSERT INTO memberships(user_id,organization_id,role) VALUES(?,?,?),(?,?,?),(?,?,?)').run('owner-a','org-a','owner','courier-a','org-a','member','outsider-b','org-b','member');
  db.prepare('INSERT INTO customers(id,organization_id,name) VALUES(?,?,?)').run('customer-a','org-a','Test customer');
  for (const [id, number] of [['order-a','ORD-A'],['order-b','ORD-B']]) db.prepare("INSERT INTO sc_customer_orders(id,organization_id,customer_id,order_number,status,updated_at) VALUES(?, 'org-a','customer-a',?,'shipped','2026-12-20T10:00:00.000Z')").run(id,number);
  for (const [id, order] of [['shipment-a','order-a'],['shipment-b','order-b']]) db.prepare("INSERT INTO sc_shipments(id,organization_id,order_id,carrier,tracking_number,shipment_status,shipped_at,updated_at) VALUES(?,'org-a',?,'OpsCore','TRACK-'||?,'in_transit','2026-12-20T10:00:00.000Z','2026-12-20T10:00:00.000Z')").run(id,order,id);
  const store = { db, _txDepth: 0 };
  return { db, api: new DeliveryOperations(store), owner:{organizationId:'org-a',userId:'owner-a',role:'owner'}, courier:{organizationId:'org-a',userId:'courier-a',role:'member'}, outsider:{organizationId:'org-b',userId:'outsider-b',role:'member'} };
}
test('delivery lifecycle: create courier and vehicle, prevent duplicate assignment, accept/pick up/fail/retry/deliver idempotently', () => {
  const f=fixture(); try {
    const agent=f.api.createAgent(f.owner,{userId:'courier-a',agentCode:'CR-01',displayName:'Courier One'});
    const vehicle=f.api.createVehicle(f.owner,{vehicleCode:'VAN-01',plateNumber:'ABC 123',vehicleType:'van',maxLoadKg:900});
    assert.equal(agent.user_id,'courier-a'); assert.equal(vehicle.vehicle_code,'VAN-01');
    assert.deepEqual(f.api.listVehicles(f.courier).map(row=>row.id),[]);
    assert.deepEqual(f.api.listVehicles(f.outsider),[]);
    assert.deepEqual(f.api.listVehicles(f.owner).map(row=>row.id),[vehicle.id]);
    const assignment=f.api.assignShipment(f.owner,'shipment-a',{agentId:agent.id,vehicleId:vehicle.id});
    assert.equal(assignment.assignment.status,'assigned');
    assert.deepEqual(f.api.listVehicles(f.courier).map(row=>row.id),[vehicle.id]);
    assert.throws(()=>f.api.assignShipment(f.owner,'shipment-a',{agentId:agent.id,vehicleId:vehicle.id}),/DELIVERY_ASSIGNMENT_ACTIVE/);
    const accepted=f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'accepted'},'accept-a');
    const eventCount=accepted.events.length;
    const replay=f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'accepted'},'accept-a');
    assert.equal(replay.events.length,eventCount); assert.equal(replay.assignment.status,'accepted');
    assert.throws(()=>f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'cancelled'},'accept-a'),/DELIVERY_IDEMPOTENCY_CONFLICT/);
    f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'picked_up'},'pickup-a');
    f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'in_transit'},'transit-a');
    f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'failed',failureReason:'Customer unavailable'},'failed-a');
    assert.throws(()=>f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'failed',failureReason:'Different reason'},'failed-a'),/DELIVERY_IDEMPOTENCY_CONFLICT/);
    assert.equal(f.db.prepare('SELECT shipment_status FROM sc_shipments WHERE id=?').get('shipment-a').shipment_status,'exception');
    f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'in_transit'},'retry-a');
    const delivered=f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'delivered'},'delivered-a');
    assert.equal(delivered.assignment.status,'delivered');
    assert.equal(f.db.prepare('SELECT shipment_status FROM sc_shipments WHERE id=?').get('shipment-a').shipment_status,'delivered');
    assert.equal(f.db.prepare('SELECT status FROM sc_customer_orders WHERE id=?').get('order-a').status,'delivered');
    assert.ok(delivered.events.some(e=>e.event_type==='failed')); assert.ok(delivered.events.some(e=>e.event_type==='in_transit')); assert.ok(delivered.events.some(e=>e.event_type==='delivered'));
  } finally { f.db.close(); }
});
test('delivery lifecycle: failed shipment can be returned and tenant/courier reads stay isolated', () => {
  const f=fixture(); try {
    const agent=f.api.createAgent(f.owner,{userId:'courier-a',agentCode:'CR-02',displayName:'Courier Two'});
    const assignment=f.api.assignShipment(f.owner,'shipment-b',{agentId:agent.id});
    f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'accepted'},'accept-b');
    f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'picked_up'},'pickup-b');
    f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'in_transit'},'transit-b');
    f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'failed',failureReason:'Address issue'},'failed-b');
    const returned=f.api.transitionAssignment(f.courier,assignment.assignment.id,{targetStatus:'returned'},'returned-b');
    assert.equal(returned.assignment.status,'returned');
    assert.equal(f.db.prepare('SELECT shipment_status FROM sc_shipments WHERE id=?').get('shipment-b').shipment_status,'exception');
    assert.throws(()=>f.api.details(f.outsider,assignment.assignment.id),error=>error.code==='DELIVERY_ASSIGNMENT_NOT_FOUND'&&error.status===404);
    assert.deepEqual(f.api.listShipments(f.outsider),[]);
    assert.throws(()=>f.api.details({...f.courier,userId:'another-courier'},assignment.assignment.id),error=>error.code==='DELIVERY_ASSIGNMENT_NOT_FOUND'&&error.status===404);
    assert.throws(()=>f.api.details(f.owner,'missing-assignment'),error=>error.code==='DELIVERY_ASSIGNMENT_NOT_FOUND'&&error.status===404);
    assert.throws(()=>f.api.createAgent(f.courier,{userId:'courier-a',agentCode:'NOPE',displayName:'Not allowed'}),/FORBIDDEN/);
    assert.throws(()=>f.db.prepare('UPDATE sc_delivery_events SET event_type=? WHERE assignment_id=?').run('changed',assignment.assignment.id),/SC_DELIVERY_EVENT_IMMUTABLE/);
    assert.throws(()=>f.db.prepare('DELETE FROM sc_delivery_events WHERE assignment_id=?').run(assignment.assignment.id),/SC_DELIVERY_EVENT_IMMUTABLE/);
    assert.ok(f.db.prepare('SELECT COUNT(*) AS count FROM audit_log WHERE organization_id=?').get('org-a').count>=7);
  } finally { f.db.close(); }
});

test('delivery transaction uses PostgreSQL-compatible BEGIN and rolls back on failure', () => {
  const statements=[];
  const store={_txDepth:0,db:{engine:'postgres',exec(sql){statements.push(sql);}}};
  const api=new DeliveryOperations(store);
  assert.equal(api.atomic(()=> 'committed'),'committed');
  assert.deepEqual(statements,['BEGIN','COMMIT']);
  statements.length=0;
  assert.throws(()=>api.atomic(()=>{throw new Error('forced failure');}),/forced failure/);
  assert.deepEqual(statements,['BEGIN','ROLLBACK']);
  assert.equal(store._txDepth,0);
});
