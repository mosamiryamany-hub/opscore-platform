'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {DatabaseSync}=require('node:sqlite');
const {purgeExpired}=require('../src/data-purger');

function fixture(){
  const db=new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE sessions(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL,expires_at TEXT NOT NULL);
    CREATE TABLE technician_location_trail(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL,recorded_at TEXT NOT NULL);
    CREATE TABLE sc_fleet_telemetry_events(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL,observed_at TEXT NOT NULL);
    CREATE TABLE geofence_transition_events(id TEXT PRIMARY KEY,organization_id TEXT NOT NULL,observed_at TEXT NOT NULL);
    CREATE TABLE technician_tracking_sessions(
      id TEXT PRIMARY KEY,organization_id TEXT NOT NULL,status TEXT NOT NULL,
      expires_at TEXT NOT NULL,stopped_at TEXT,stop_reason TEXT,updated_at TEXT NOT NULL
    );
    INSERT INTO sessions VALUES
      ('s-old-a','org-a','2026-01-01T00:00:00.000Z'),
      ('s-old-b','org-b','2026-01-01T00:00:00.000Z');
    INSERT INTO technician_location_trail VALUES
      ('p-old-a','org-a','2026-01-01T00:00:00.000Z'),
      ('p-old-b','org-b','2026-01-01T00:00:00.000Z'),
      ('p-new-a','org-a','2026-12-19T00:00:00.000Z');
    INSERT INTO geofence_transition_events VALUES('geo-old-a','org-a','2026-01-01T00:00:00.000Z'),('geo-old-b','org-b','2026-01-01T00:00:00.000Z'),('geo-new-a','org-a','2026-12-19T00:00:00.000Z');
    INSERT INTO sc_fleet_telemetry_events VALUES('telem-old-a','org-a','2026-01-01T00:00:00.000Z'),('telem-old-b','org-b','2026-01-01T00:00:00.000Z'),('telem-new-a','org-a','2026-12-19T00:00:00.000Z');
    INSERT INTO technician_tracking_sessions VALUES
      ('active-expired-a','org-a','active','2026-12-19T00:00:00.000Z',NULL,NULL,'2026-12-01T00:00:00.000Z'),
      ('stopped-old-a','org-a','stopped','2026-10-01T00:00:00.000Z','2026-10-01T00:00:00.000Z','user_opt_out','2026-10-01T00:00:00.000Z'),
      ('active-b','org-b','active','2026-12-19T00:00:00.000Z',NULL,NULL,'2026-12-01T00:00:00.000Z');
  `);
  return db;
}
test('tenant privacy purge expires and removes only aged records for the selected organization',()=>{
  const db=fixture();
  const previous={DATABASE_ENGINE:process.env.DATABASE_ENGINE,DATABASE_URL:process.env.DATABASE_URL,OPSC_DATABASE_URL:process.env.OPSC_DATABASE_URL};
  delete process.env.DATABASE_ENGINE;delete process.env.DATABASE_URL;delete process.env.OPSC_DATABASE_URL;
  try{
    const result=purgeExpired(db,{organizationId:'org-a',now:'2026-12-20T00:00:00.000Z',locationRetentionDays:30,trackingSessionRetentionDays:30});
    assert.equal(result.locationTrailPoints,1);
    assert.equal(result.trackingSessionsExpired,1);
    assert.equal(result.fleetTelemetryEvents,1);
    assert.equal(result.geofenceTransitionEvents,1);
    assert.equal(result.trackingSessionsPurged,1);
    assert.equal(result.sessions,1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM technician_location_trail WHERE organization_id=?').get('org-b').n,1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE organization_id=?').get('org-b').n,1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM sc_fleet_telemetry_events WHERE organization_id=?').get('org-b').n,1);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM geofence_transition_events WHERE organization_id=?').get('org-b').n,1);
    assert.equal(db.prepare('SELECT status FROM technician_tracking_sessions WHERE id=?').get('active-b').status,'active');
    assert.equal(db.prepare('SELECT status FROM technician_tracking_sessions WHERE id=?').get('active-expired-a').status,'expired');
  }finally{
    for(const [key,value] of Object.entries(previous)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
    db.close();
  }
});
test('PostgreSQL metadata probe errors fail closed instead of silently skipping retention tables',()=>{
  const failure=new Error('simulated PostgreSQL catalog connection failure');
  const db={engine:'postgres',prepare(){return{get(){throw failure;}}}};
  assert.throws(()=>purgeExpired(db,{organizationId:'org-a',now:'2026-12-20T00:00:00.000Z'}),error=>error===failure);
});

test('PostgreSQL tenant retention refuses an unscoped purge before touching rows',()=>{
  let tableProbeCount=0;
  const db={engine:'postgres',prepare(sql){return{get(name){tableProbeCount++;return{name,relation:name==='public.sessions'?'sessions':null};}}}};
  assert.throws(()=>purgeExpired(db,{now:'2026-12-20T00:00:00.000Z'}),/PRIVACY_PURGE_TENANT_REQUIRED/);
  assert.equal(tableProbeCount,1);
});
