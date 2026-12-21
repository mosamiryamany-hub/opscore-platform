'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const fs=require('node:fs');
const path=require('node:path');
const FleetTelemetry=require('../src/fleet-telemetry');
function fixture(){
 const db=new DatabaseSync(':memory:');
 db.exec(`
  CREATE TABLE sc_delivery_vehicles(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL,vehicle_code TEXT NOT NULL,status TEXT NOT NULL);
  CREATE TABLE sc_fleet_telemetry_devices(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL,vehicle_id TEXT NOT NULL,device_code TEXT NOT NULL,device_type TEXT NOT NULL,token_sha256 TEXT NOT NULL,status TEXT NOT NULL,registered_by TEXT NOT NULL,last_seen_at TEXT,created_at TEXT NOT NULL,updated_at TEXT NOT NULL,UNIQUE(organization_id,device_code));
  CREATE TABLE sc_fleet_telemetry_events(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL,device_id TEXT NOT NULL,vehicle_id TEXT NOT NULL,event_id TEXT NOT NULL,observed_at TEXT NOT NULL,received_at TEXT NOT NULL,latitude REAL NOT NULL,longitude REAL NOT NULL,accuracy_m REAL NOT NULL,speed_kph REAL,heading_deg REAL,source_provenance TEXT NOT NULL,payload_sha256 TEXT NOT NULL,created_at TEXT NOT NULL,UNIQUE(organization_id,event_id));
  CREATE TABLE sc_delivery_assignments(organization_id TEXT,vehicle_id TEXT,agent_id TEXT,status TEXT);
  CREATE TABLE sc_delivery_agents(id TEXT,organization_id TEXT,user_id TEXT);
  CREATE TABLE audit_log(id TEXT PRIMARY KEY,organization_id TEXT,actor_user_id TEXT,action TEXT,resource_type TEXT,resource_id TEXT,metadata_json TEXT,created_at TEXT,previous_hash TEXT,event_hash TEXT);
 `);
 db.prepare("INSERT INTO sc_delivery_vehicles VALUES('vehicle-a','org-a','VAN-A','active'),('vehicle-b','org-b','VAN-B','active')").run();
 const service=new FleetTelemetry({db,_txDepth:0});
 return {db,service,owner:{organizationId:'org-a',userId:'owner-a',role:'owner'},outsider:{organizationId:'org-b',userId:'owner-b',role:'owner'}};
}
test('fleet telemetry requires tenant-owned active vehicle and issues a one-time device credential',()=>{
 const f=fixture();try{
  const registered=f.service.registerDevice(f.owner,{vehicleId:'vehicle-a',deviceCode:'GPS-001',deviceType:'gps'});
  assert.equal(registered.vehicleId,'vehicle-a');assert.equal(registered.tokenShownOnce,true);assert.ok(registered.deviceToken.length>=40);
  assert.equal(f.service.listDevices(f.owner).length,1);
  const revoked=f.service.revokeDevice(f.owner,registered.id);assert.equal(revoked.status,'revoked');assert.equal(f.service.revokeDevice(f.owner,registered.id).alreadyRevoked,true);assert.throws(()=>f.service.assertDeviceCredential(f.owner,registered.deviceToken),/FLEET_DEVICE_AUTHENTICATION_FAILED/);
  assert.throws(()=>f.service.registerDevice(f.owner,{vehicleId:'vehicle-b',deviceCode:'GPS-OTHER'}),/FLEET_VEHICLE_NOT_FOUND/);
 }finally{f.db.close();}
});
test('fleet telemetry authenticates registered device, validates GPS time/accuracy and replays idempotently',()=>{
 const f=fixture();try{
  const device=f.service.registerDevice(f.owner,{vehicleId:'vehicle-a',deviceCode:'GPS-002'});
  const observedAt=new Date().toISOString();
  const payload={eventId:'event-001',observedAt,latitude:30.05,longitude:31.23,accuracyMeters:8,speedKph:35,headingDeg:90};
  const first=f.service.ingest(f.owner,payload,device.deviceToken);
  assert.equal(first.sourceProvenance,'registered_device_credential');assert.equal(first.idempotentReplay,false);
  const replay=f.service.ingest(f.owner,payload,device.deviceToken);
  assert.equal(replay.idempotentReplay,true);assert.equal(replay.id,first.id);
  assert.throws(()=>f.service.ingest(f.owner,{...payload,latitude:30.06},device.deviceToken),/FLEET_TELEMETRY_IDEMPOTENCY_CONFLICT/);
  assert.throws(()=>f.service.ingest(f.owner,{...payload,eventId:'bad-accuracy',accuracyMeters:null},device.deviceToken),/FLEET_GPS_ACCURACY_INVALID/);
  assert.throws(()=>f.service.ingest(f.owner,{...payload,eventId:'bad-time',observedAt:'2035-01-01T00:00:00.000Z'},device.deviceToken),/FLEET_GPS_TIMESTAMP_OUT_OF_RANGE/);
  assert.throws(()=>f.service.ingest(f.owner,payload,'wrong-device-token'),/FLEET_DEVICE_AUTHENTICATION_FAILED/);
  const secondDevice=f.service.registerDevice(f.owner,{vehicleId:'vehicle-a',deviceCode:'GPS-OTHER'});assert.throws(()=>f.service.ingest(f.owner,payload,secondDevice.deviceToken),/FLEET_TELEMETRY_IDEMPOTENCY_CONFLICT/);
  assert.equal(f.service.listEvents(f.owner).length,1);
 }finally{f.db.close();}
});
test('fleet telemetry event reads are tenant scoped and never expose device token hashes',()=>{
 const f=fixture();try{
  const a=f.service.registerDevice(f.owner,{vehicleId:'vehicle-a',deviceCode:'GPS-003'});
  f.service.ingest(f.owner,{eventId:'tenant-a-event',observedAt:new Date().toISOString(),latitude:30,longitude:31,accuracyMeters:10},a.deviceToken);
  const own=f.service.listEvents(f.owner);assert.equal(own.length,1);assert.equal(own[0].organization_id,undefined);
  assert.equal(f.service.listDevices(f.outsider).length,0);assert.equal(f.service.listEvents(f.outsider).length,0);
  assert.equal(Object.hasOwn(f.service.listDevices(f.owner)[0],'token_sha256'),false);
 }finally{f.db.close();}
});

test('fleet telemetry migrations and HTTP routes are tenant-scoped and credential-gated',()=>{
 const root=path.resolve(__dirname,'..');
 const sqlite=fs.readFileSync(path.join(root,'sql/sqlite/115_fleet_telemetry.sql'),'utf8');
 const postgres=fs.readFileSync(path.join(root,'sql/postgres/119_fleet_telemetry.sql'),'utf8');
 const server=fs.readFileSync(path.join(root,'src/server.js'),'utf8');
 const store=fs.readFileSync(path.join(root,'src/store.js'),'utf8');
 const dbSource=fs.readFileSync(path.join(root,'src/db.js'),'utf8');
 const mapClient=fs.readFileSync(path.join(root,'web/dispatcher-map.js'),'utf8');
 const mapHtml=fs.readFileSync(path.join(root,'web/dispatcher-map.html'),'utf8');
 assert.match(sqlite,/UNIQUE\(organization_id,event_id\)/);
 assert.match(sqlite,/source_provenance TEXT NOT NULL CHECK\(source_provenance='registered_device_credential'\)/);
 assert.match(postgres,/ENABLE ROW LEVEL SECURITY/);assert.match(postgres,/FORCE ROW LEVEL SECURITY/);
 assert.match(postgres,/opscore_current_tenant\(\)/);
 assert.match(server,/x-opscore-telemetry-token/);
 assert.match(server,/fleetTelemetry\.assertDeviceCredential/);
 assert.match(server,/deviceTokenFingerprint/);
 assert.match(server,/fleetTelemetry\.listEvents/);
 assert.match(server,/sendWorkOrderRead\(req,res,c,reader\)/);
 assert.match(server,/store\.dispatcherMapWithSiteDistance/);
 assert.match(server,/sendWorkOrderRead\(req,res,c,reader/);
 assert.match(store,/fleetPoints/);assert.match(store,/e\.observed_at>=\?/);assert.match(store,/d\.status='active'/);
 assert.match(mapClient,/function localMapStyle/);assert.doesNotMatch(mapClient,/OpenFreeMap|tiles\.openfreemap\.org/);
 assert.match(mapHtml,/data-external-assets="disabled"/);assert.match(mapHtml,/data-style-url="local"/);
 assert.match(dbSource,/migrate59\(db, storedVersion\)/);
});
