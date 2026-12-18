'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {openDb}=require('../src/db');
const {Store}=require('../src/store');
const config=require('../src/config');
const {tmpDbPath,cleanup}=require('./helpers');

test('world model graph is a bounded tenant read projection over existing source entities',()=>{
 const dbPath=tmpDbPath('world-model-graph');let db;
 try{
  db=openDb(dbPath);const store=new Store(db,{...config,sqlitePath:dbPath});
  const a=store.bootstrap({orgName:'World A',email:'world-a@example.test',password:'long-secure-test-password'});
  const cA={organizationId:a.orgId,userId:a.userId,role:'owner'};
  const stamp=new Date().toISOString();
  db.prepare('INSERT INTO customers(id,organization_id,name,status,created_at,updated_at) VALUES(?,?,?,?,?,?)').run('cust_a',a.orgId,'Customer A','active',stamp,stamp);
  db.prepare('INSERT INTO sites(id,organization_id,customer_id,name,created_at,updated_at) VALUES(?,?,?,?,?,?)').run('site_a',a.orgId,'cust_a','Site A',stamp,stamp);
  db.prepare('INSERT INTO assets(id,organization_id,name,asset_type,status,site_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').run('asset_a',a.orgId,'Pump A','pump','active','site_a',stamp,stamp);
  db.prepare('INSERT INTO assets(id,organization_id,name,asset_type,status,site_id,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)').run('asset_a2',a.orgId,'Pump A2','pump','active','site_a',stamp,stamp);
  db.prepare('INSERT INTO work_orders(id,organization_id,number,title,description,status,priority,customer_id,site_id,assigned_to,asset_id,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run('wo_a',a.orgId,'WO-A','Inspect pump','', 'open','high','cust_a','site_a',a.userId,'asset_a',a.userId,stamp,stamp);
  db.prepare('INSERT INTO appointments(id,organization_id,work_order_id,technician_id,start_at,end_at,status,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)').run('appt_a',a.orgId,'wo_a',a.userId,'2026-12-18T11:00:00.000Z','2026-12-18T12:00:00.000Z','scheduled',a.userId,stamp,stamp);
  const bOrg='org_world_b',bUser='usr_world_b';
  db.prepare('INSERT INTO organizations(id,name,created_at) VALUES(?,?,?)').run(bOrg,'World B',stamp);
  db.prepare('INSERT INTO users(id,email,password_hash,status,created_at) VALUES(?,?,?,?,?)').run(bUser,'world-b@example.test',require('../src/security').hashPassword('another-long-secure-password'),'active',stamp);
  db.prepare('INSERT INTO memberships(user_id,organization_id,role,created_at) VALUES(?,?,?,?)').run(bUser,bOrg,'owner',stamp);
  db.prepare('INSERT INTO assets(id,organization_id,name,asset_type,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run('asset_b',bOrg,'Pump B','pump','active',stamp,stamp);
  const fence=store.createGeofence(cA,{name:'Zone A',geometry:{type:'Polygon',coordinates:[[[31,30],[31.1,30],[31.1,30.1],[31,30.1],[31,30]]] }});
  store.assignTechnicianToGeofence(cA,{geofenceId:fence.id,technicianId:a.userId});
  const graphA=store.worldModelGraph(cA);
  assert.equal(graphA.sourceOfTruth,'existing tenant domain tables; this is a bounded read projection, not a parallel entity store');
  assert.ok(graphA.nodes.some(n=>n.id==='asset:asset_a'));
  assert.ok(graphA.nodes.some(n=>n.id==='work_order:wo_a'));
  assert.ok(graphA.nodes.some(n=>n.id==='appointment:appt_a'));
  assert.ok(graphA.edges.some(e=>e.type==='appointment_for_work_order'));
  assert.ok(graphA.edges.some(e=>e.type==='appointment_assigned_to'));
  assert.ok(graphA.nodes.some(n=>n.id==='geofence:'+fence.id));
  assert.ok(graphA.edges.some(e=>e.type==='asset_located_at_site'));
  assert.ok(graphA.edges.some(e=>e.type==='work_order_for_asset'));
  assert.ok(graphA.edges.some(e=>e.type==='geofence_assigned_to'));
  assert.equal(graphA.nodes.some(n=>n.id==='asset:asset_b'),false);
  const graphB=store.worldModelGraph({organizationId:bOrg,userId:bUser,role:'owner'});
  assert.ok(graphB.nodes.some(n=>n.id==='asset:asset_b'));
  assert.equal(graphB.nodes.some(n=>n.id==='asset:asset_a'),false);
  const limited=store.worldModelGraph(cA,{limit:1});
  assert.equal(limited.truncated,true);
  assert.ok(limited.nodes.length<=6);
 }finally{try{db?.close()}catch{}cleanup(require('node:fs'),dbPath)}
});
