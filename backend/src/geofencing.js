'use strict';
const crypto=require('node:crypto');
const {id,now}=require('./security');
const {requireRole}=require('./rbac');
const {reduceGeofenceTransition}=require('./geofence-transition-engine');
function clean(v){return String(v??'').trim()}
function parseGeoJsonValue(v){if(v==null)return null;if(typeof v==='string')return JSON.parse(v);if(Buffer.isBuffer(v))return JSON.parse(v.toString('utf8'));return v}
function pointOnSegment(point,a,b){const [x,y]=point,[x1,y1]=a,[x2,y2]=b;const cross=(x-x1)*(y2-y1)-(y-y1)*(x2-x1);if(Math.abs(cross)>1e-12)return false;return x>=Math.min(x1,x2)-1e-12&&x<=Math.max(x1,x2)+1e-12&&y>=Math.min(y1,y2)-1e-12&&y<=Math.max(y1,y2)+1e-12;}
function pointInRing(point,ring){let inside=false;const x=point[0],y=point[1];for(let i=0,j=ring.length-1;i<ring.length;j=i++){if(pointOnSegment(point,ring[j],ring[i]))return true;const xi=ring[i][0],yi=ring[i][1],xj=ring[j][0],yj=ring[j][1];const intersect=((yi>y)!==(yj>y))&&(x<((xj-xi)*(y-yi))/(yj-yi)+xi);if(intersect)inside=!inside;}return inside;}
function orientation(a,b,c){const v=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);return Math.abs(v)<=1e-12?0:v>0?1:-1;}
function segmentsIntersect(a,b,c,d){const o1=orientation(a,b,c),o2=orientation(a,b,d),o3=orientation(c,d,a),o4=orientation(c,d,b);if(o1!==o2&&o3!==o4)return true;return(o1===0&&pointOnSegment(c,a,b))||(o2===0&&pointOnSegment(d,a,b))||(o3===0&&pointOnSegment(a,c,d))||(o4===0&&pointOnSegment(b,c,d));}
function ringArea(ring){let area=0;for(let i=0;i<ring.length-1;i++)area+=ring[i][0]*ring[i+1][1]-ring[i+1][0]*ring[i][1];return area/2;}
function validateRing(ring){if(!Array.isArray(ring)||ring.length<4)throw new Error('GEOFENCE_RING_INVALID');const points=ring.map(pt=>{if(!Array.isArray(pt)||pt.length<2||!Number.isFinite(pt[0])||!Number.isFinite(pt[1])||pt[0]<-180||pt[0]>180||pt[1]<-90||pt[1]>90)throw new Error('GEOFENCE_COORDINATE_INVALID');return [pt[0],pt[1]];});const first=points[0],last=points[points.length-1];if(first[0]!==last[0]||first[1]!==last[1])throw new Error('GEOFENCE_RING_NOT_CLOSED');for(let i=1;i<points.length;i++)if(points[i][0]===points[i-1][0]&&points[i][1]===points[i-1][1])throw new Error('GEOFENCE_RING_DUPLICATE_VERTEX');const edgeCount=points.length-1;for(let i=0;i<edgeCount;i++)for(let j=i+1;j<edgeCount;j++){if(j===i+1||(i===0&&j===edgeCount-1))continue;if(segmentsIntersect(points[i],points[i+1],points[j],points[j+1]))throw new Error('GEOFENCE_RING_SELF_INTERSECTION');}if(Math.abs(ringArea(points))<=1e-12)throw new Error('GEOFENCE_RING_ZERO_AREA');return points;}
function ringsIntersect(a,b){for(let i=0;i<a.length-1;i++)for(let j=0;j<b.length-1;j++)if(segmentsIntersect(a[i],a[i+1],b[j],b[j+1]))return true;return false;}
function normalizeGeo(g){if(!g||g.type!=='Polygon'||!Array.isArray(g.coordinates)||!g.coordinates.length)throw new Error('GEOFENCE_GEOMETRY_INVALID');const coordinates=g.coordinates.map(validateRing),outer=coordinates[0];for(let i=1;i<coordinates.length;i++){const hole=coordinates[i];if(ringsIntersect(outer,hole)||!pointInRing(hole[0],outer))throw new Error('GEOFENCE_HOLE_OUTSIDE_EXTERIOR');for(let j=1;j<i;j++){if(ringsIntersect(coordinates[j],hole)||pointInRing(hole[0],coordinates[j])||pointInRing(coordinates[j][0],hole))throw new Error('GEOFENCE_HOLES_OVERLAP');}}return {type:'Polygon',coordinates};}
function coversPoint(g,[lng,lat]){if(pointInRing([lng,lat],g.coordinates[0])){for(let i=1;i<g.coordinates.length;i++)if(pointInRing([lng,lat],g.coordinates[i]))return false;return true}return false}

function longitudeDeltaDegrees(value){return ((value+540)%360)-180;}
function pointSegmentDistanceMeters(point,a,b){
  const originLat=point[1],cos=Math.max(0.01,Math.cos(originLat*Math.PI/180));
  const xy=coord=>[longitudeDeltaDegrees(coord[0]-point[0])*111320*cos,(coord[1]-originLat)*110574];
  const p=[0,0],v1=xy(a),v2=xy(b),dx=v2[0]-v1[0],dy=v2[1]-v1[1];
  const lengthSquared=dx*dx+dy*dy;
  const t=lengthSquared===0?0:Math.max(0,Math.min(1,((p[0]-v1[0])*dx+(p[1]-v1[1])*dy)/lengthSquared));
  return Math.hypot(p[0]-(v1[0]+t*dx),p[1]-(v1[1]+t*dy));
}
function geofenceBoundaryDistanceMeters(g,point){
  let minimum=Infinity;
  for(const ring of g.coordinates)for(let i=0;i<ring.length-1;i++){
    minimum=Math.min(minimum,pointSegmentDistanceMeters(point,ring[i],ring[i+1]));
  }
  if(!Number.isFinite(minimum))throw new Error('GEOFENCE_BOUNDARY_DISTANCE_INVALID');
  return minimum;
}
function normalizeTransitionConfig(input={}){
  if(!input||typeof input!=='object'||Array.isArray(input))throw new Error('GEOFENCE_TRANSITION_CONFIG_INVALID');
  const config={
    debounceSamples:Number(input.debounceSamples??2),
    debounceMs:Number(input.debounceMs??1000),
    dwellMs:Number(input.dwellMs??5000),
    replayWindow:Number(input.replayWindow??256),
    enterBufferM:Number(input.enterBufferM??10),
    exitBufferM:Number(input.exitBufferM??15)
  };
  if(!Number.isInteger(config.debounceSamples)||config.debounceSamples<1||config.debounceSamples>20||
     !Number.isFinite(config.debounceMs)||config.debounceMs<0||config.debounceMs>3600000||
     !Number.isFinite(config.dwellMs)||config.dwellMs<0||config.dwellMs>86400000||
     !Number.isInteger(config.replayWindow)||config.replayWindow<16||config.replayWindow>4096||
     !Number.isFinite(config.enterBufferM)||config.enterBufferM<0||config.enterBufferM>1000||
     !Number.isFinite(config.exitBufferM)||config.exitBufferM<config.enterBufferM||config.exitBufferM>2000){
    throw new Error('GEOFENCE_TRANSITION_CONFIG_INVALID');
  }
  return config;
}
function attach(Store){const p=Store.prototype;
p.createGeofence=function(ctx,d={}){requireRole(ctx.role,'write');const name=clean(d.name);if(!name||name.length>120)throw new Error('GEOFENCE_NAME_INVALID');let g;try{g=normalizeGeo(typeof d.geometry==='string'?JSON.parse(d.geometry):d.geometry)}catch(e){if(String(e.message).startsWith('GEOFENCE_'))throw e;throw new Error('GEOFENCE_GEOMETRY_INVALID')}const transitionConfig=normalizeTransitionConfig(d.transitionConfig||{}),transitionConfigJson=JSON.stringify(transitionConfig),t=now(),gid=id('geo'),canon=JSON.stringify(g);this.db.prepare('INSERT INTO geofences(id,organization_id,name,geometry_json,enabled,created_by,created_at,updated_at,transition_config_json) VALUES(?,?,?,?,?,?,?,?,?)').run(gid,ctx.organizationId,name,canon,d.enabled===false?0:1,ctx.userId,t,t,transitionConfigJson);return {id:gid,organizationId:ctx.organizationId,name,enabled:d.enabled!==false,geometry:g,transitionConfig,geometrySha256:crypto.createHash('sha256').update(canon).digest('hex'),createdAt:t}};
p.listGeofences=function(ctx){requireRole(ctx.role,'read');return this.db.prepare('SELECT id,name,geometry_json,transition_config_json,enabled,created_at,updated_at FROM geofences WHERE organization_id=? ORDER BY name').all(ctx.organizationId).map(r=>({...r,geometry:JSON.parse(r.geometry_json),transitionConfig:normalizeTransitionConfig(JSON.parse(r.transition_config_json||'{}'))}))};
p.evaluateGeofences=function(ctx,d={}){requireRole(ctx.role,'read');const lng=Number(d.longitude),lat=Number(d.latitude);if(!Number.isFinite(lng)||!Number.isFinite(lat)||lng<-180||lng>180||lat<-90||lat>90)throw new Error('GEOFENCE_POINT_INVALID');const rows=this.db.prepare('SELECT id,name,geometry_json FROM geofences WHERE organization_id=? AND enabled=TRUE ORDER BY name').all(ctx.organizationId);const matches=rows.filter(r=>coversPoint(JSON.parse(r.geometry_json),[lng,lat])).map(r=>({id:r.id,name:r.name,inside:true}));return {schemaVersion:'opscore.geofence.v1',organizationId:ctx.organizationId,point:{longitude:lng,latitude:lat},matches,insideAny:matches.length>0}};
p.assignTechnicianToGeofence=function(ctx,d={}){requireRole(ctx.role,'write');const geofenceId=clean(d.geofenceId),technicianId=clean(d.technicianId);if(!geofenceId||!technicianId)throw new Error('GEOFENCE_ASSIGNMENT_INPUT_INVALID');const g=this.db.prepare('SELECT id FROM geofences WHERE id=? AND organization_id=? AND enabled=TRUE').get(geofenceId,ctx.organizationId);if(!g)throw new Error('GEOFENCE_NOT_FOUND');const u=this.db.prepare('SELECT u.id FROM users u WHERE u.id=? AND EXISTS (SELECT 1 FROM memberships m WHERE m.user_id=u.id AND m.organization_id=? )').get(technicianId,ctx.organizationId);if(!u)throw new Error('TECHNICIAN_NOT_FOUND');this.db.prepare('INSERT OR IGNORE INTO technician_geofences(organization_id,geofence_id,technician_id,created_by,created_at) VALUES(?,?,?,?,?)').run(ctx.organizationId,geofenceId,technicianId,ctx.userId,now());return this.listTechnicianGeofences(ctx,technicianId)};
p.listTechnicianGeofences=function(ctx,technicianId){requireRole(ctx.role,'read');const tid=clean(technicianId||ctx.userId);return this.db.prepare('SELECT g.id,g.name,g.geometry_json FROM technician_geofences tg JOIN geofences g ON g.id=tg.geofence_id AND g.organization_id=tg.organization_id WHERE tg.organization_id=? AND tg.technician_id=? AND g.enabled=TRUE ORDER BY g.name').all(ctx.organizationId,tid).map(r=>({...r,geometry:JSON.parse(r.geometry_json)}))};
p.checkTechnicianWithinGeofence=function(ctx,d={}){requireRole(ctx.role,'read');const technicianId=clean(d.technicianId||ctx.userId);const lng=Number(d.longitude),lat=Number(d.latitude);if(!Number.isFinite(lng)||!Number.isFinite(lat))throw new Error('GEOFENCE_POINT_INVALID');const rows=this.listTechnicianGeofences(ctx,technicianId);const matches=rows.filter(g=>coversPoint(g.geometry,[lng,lat])).map(g=>({id:g.id,name:g.name,inside:true}));return {schemaVersion:'opscore.technician-geofence.v1',organizationId:ctx.organizationId,technicianId,point:{longitude:lng,latitude:lat},matches,insideAny:matches.length>0}};

/**
 * Persist a geofence observation and resulting transitions atomically.
 * Geometry is evaluated server-side; clients cannot assert inside/outside.
 */
p.recordGeofenceObservation=function(ctx,d={}){
  requireRole(ctx.role,'write');
  const geofenceId=clean(d.geofenceId),subjectId=clean(d.subjectId||ctx.userId),sourceEventId=clean(d.eventId||d.sourceEventId);
  const longitude=Number(d.longitude),latitude=Number(d.latitude),observedAt=clean(d.observedAt||d.observed_at);
  if(!geofenceId||!subjectId||!sourceEventId||sourceEventId.length>200||[...sourceEventId].some(character=>{const code=character.charCodeAt(0);return code<32||code===127}))throw new Error('GEOFENCE_OBSERVATION_IDENTITY_INVALID');
  if(!Number.isFinite(longitude)||!Number.isFinite(latitude)||longitude<-180||longitude>180||latitude<-90||latitude>90)throw new Error('GEOFENCE_POINT_INVALID');
  if(subjectId!==ctx.userId&&!['owner','admin','manager'].includes(ctx.role))throw new Error('FORBIDDEN');
  if(!observedAt||!Number.isFinite(Date.parse(observedAt)))throw new Error('GEOFENCE_SAMPLE_TIME_INVALID');
  const db=this.db,postgres=db.engine==='postgres',ownsTransaction=!(Number(this._txDepth)>0);
  if(ownsTransaction)db.exec(postgres?'BEGIN':'BEGIN IMMEDIATE');
  try{
    if(postgres)db.prepare('SELECT pg_advisory_xact_lock(hashtextextended(?,0))').get([ctx.organizationId,geofenceId,subjectId].join(':'));
    const fence=db.prepare('SELECT geometry_json,transition_config_json FROM geofences WHERE id=? AND organization_id=? AND enabled=TRUE').get(geofenceId,ctx.organizationId);
    if(!fence)throw new Error('GEOFENCE_NOT_FOUND');
    const member=db.prepare('SELECT 1 AS present FROM memberships WHERE organization_id=? AND user_id=?').get(ctx.organizationId,subjectId);
    if(!member)throw new Error('TECHNICIAN_NOT_FOUND');
    const geometry=JSON.parse(fence.geometry_json),point=[longitude,latitude];
    const rawInside=coversPoint(geometry,point),boundaryDistanceM=geofenceBoundaryDistanceMeters(geometry,point);
    const prior=db.prepare('SELECT state_json,state_sha256 FROM geofence_transition_states WHERE organization_id=? AND geofence_id=? AND subject_id=?').get(ctx.organizationId,geofenceId,subjectId);
    let state={};
    if(prior){const digest=crypto.createHash('sha256').update(prior.state_json).digest('hex');if(digest!==prior.state_sha256)throw new Error('GEOFENCE_TRANSITION_STATE_HASH_MISMATCH');try{state=JSON.parse(prior.state_json)}catch(_){throw new Error('GEOFENCE_TRANSITION_STATE_CORRUPT')}}
    // Real geometric hysteresis: enter only after clearing the inner buffer;
    // once inside, do not exit until outside beyond the larger outer buffer.
    const transitionConfig=normalizeTransitionConfig(JSON.parse(fence.transition_config_json||'{}'));
    const {enterBufferM,exitBufferM}=transitionConfig;
    const inside=state.inside===true
      ? (rawInside||boundaryDistanceM<=exitBufferM)
      : (rawInside&&boundaryDistanceM>=enterBufferM);
    const reduced=reduceGeofenceTransition({organizationId:ctx.organizationId,geofenceId,subjectId,state,
      config:transitionConfig,
      sample:{eventId:sourceEventId,inside,observedAt}});
    if(!reduced.replayed){
      const stateJson=JSON.stringify(reduced.state),stateSha256=crypto.createHash('sha256').update(stateJson).digest('hex'),timestamp=new Date().toISOString();
      db.prepare('INSERT INTO geofence_transition_states (organization_id,geofence_id,subject_id,state_json,state_sha256,version,created_at,updated_at) VALUES(?,?,?,?,?,1,?,?) ON CONFLICT(organization_id,geofence_id,subject_id) DO UPDATE SET state_json=excluded.state_json,state_sha256=excluded.state_sha256,version=geofence_transition_states.version+1,updated_at=excluded.updated_at')
        .run(ctx.organizationId,geofenceId,subjectId,stateJson,stateSha256,timestamp,timestamp);
      for(const event of reduced.events){
        const payloadJson=JSON.stringify({...event,sourceEventId,point:{longitude,latitude},rawInside,boundaryDistanceM,enterBufferM,exitBufferM});
        const payloadSha256=crypto.createHash('sha256').update(payloadJson).digest('hex');
        db.prepare('INSERT INTO geofence_transition_events (id,organization_id,geofence_id,subject_id,source_event_id,event_type,observed_at,payload_json,payload_sha256,created_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(organization_id,id) DO NOTHING')
          .run(event.eventId,ctx.organizationId,geofenceId,subjectId,sourceEventId,event.type,event.observedAt,payloadJson,payloadSha256,timestamp);
      }
    }
    if(ownsTransaction)db.exec('COMMIT');
    return {schemaVersion:'opscore.geofence-transition-result.v1',organizationId:ctx.organizationId,geofenceId,subjectId,inside,rawInside,boundaryDistanceM,enterBufferM,exitBufferM,replayed:reduced.replayed,state:reduced.state,events:reduced.events};
  }catch(error){if(ownsTransaction){try{db.exec('ROLLBACK')}catch(rollbackError){if(error&&typeof error==='object')error.rollbackError=rollbackError;}}throw error}
};
p.listGeofenceTransitionEvents=function(ctx,d={}){
  requireRole(ctx.role,'read');
  const geofenceId=clean(d.geofenceId);
  const privileged=['owner','admin','manager'].includes(ctx.role);
  let subjectId=clean(d.subjectId||'');
  if(!geofenceId)throw new Error('GEOFENCE_ID_REQUIRED');
  if(!privileged){if(subjectId&&subjectId!==ctx.userId)throw new Error('FORBIDDEN');subjectId=ctx.userId;}
  if(!this.db.prepare('SELECT id FROM geofences WHERE id=? AND organization_id=?').get(geofenceId,ctx.organizationId))throw new Error('GEOFENCE_NOT_FOUND');
  const limit=Math.min(Math.max(Number(d.limit||100)||100,1),500);
  const rows=subjectId
    ? this.db.prepare('SELECT id,event_type,subject_id,source_event_id,observed_at,payload_json,payload_sha256,created_at FROM geofence_transition_events WHERE organization_id=? AND geofence_id=? AND subject_id=? ORDER BY observed_at DESC LIMIT ?').all(ctx.organizationId,geofenceId,subjectId,limit)
    : this.db.prepare('SELECT id,event_type,subject_id,source_event_id,observed_at,payload_json,payload_sha256,created_at FROM geofence_transition_events WHERE organization_id=? AND geofence_id=? ORDER BY observed_at DESC LIMIT ?').all(ctx.organizationId,geofenceId,limit);
  const events=rows.map(row=>{const digest=crypto.createHash('sha256').update(row.payload_json).digest('hex');if(digest!==row.payload_sha256)throw new Error('GEOFENCE_TRANSITION_EVENT_HASH_MISMATCH');let payload;try{payload=JSON.parse(row.payload_json)}catch(_){throw new Error('GEOFENCE_TRANSITION_EVENT_CORRUPT')}return {...row,payload}});
  return {schemaVersion:'opscore.geofence-transition-events.v1',organizationId:ctx.organizationId,geofenceId,count:events.length,events};
};

/** Technician breadcrumb trail — org-scoped GPS points for field path (multi-sector). */
function ensureTrailTable(db){
  if (db.engine === 'postgres') {
    const relation = db.prepare("SELECT pg_catalog.to_regclass('public.technician_location_trail') AS relation").get();
    if (!relation || !relation.relation) {
      throw new Error('TECHNICIAN_LOCATION_TRAIL_SCHEMA_MISSING');
    }
    return;
  }
  db.exec(`CREATE TABLE IF NOT EXISTS technician_location_trail (
    id TEXT PRIMARY KEY,
    organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    technician_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
    longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180),
    accuracy_m REAL CHECK(accuracy_m IS NULL OR accuracy_m >= 0),
    recorded_at TEXT NOT NULL,
    appointment_id TEXT REFERENCES appointments(id) ON DELETE SET NULL,
    work_order_id TEXT REFERENCES work_orders(id) ON DELETE SET NULL,
    source TEXT NOT NULL DEFAULT 'device' CHECK(source IN ('device','checkin','sync')),
    client_event_id TEXT,
    created_at TEXT NOT NULL,
    UNIQUE(organization_id, technician_id, recorded_at, latitude, longitude)
  );
  CREATE INDEX IF NOT EXISTS idx_tech_trail_org_tech_time ON technician_location_trail(organization_id, technician_id, recorded_at);
  CREATE INDEX IF NOT EXISTS idx_tech_trail_org_time ON technician_location_trail(organization_id, recorded_at);`);
}
p.recordTechnicianTrailPoint=function(ctx,d={}){
  requireRole(ctx.role,'write');
  ensureTrailTable(this.db);
  const technicianId=clean(d.technicianId||ctx.userId);
  if(technicianId!==ctx.userId) throw new Error('TECHNICIAN_IDENTITY_MISMATCH');
  const lat=Number(d.latitude), lng=Number(d.longitude);
  if(!Number.isFinite(lat)||!Number.isFinite(lng)||lat<-90||lat>90||lng<-180||lng>180) throw new Error('TRAIL_COORDINATE_INVALID');
  const accuracy=d.accuracyMeters==null&&d.accuracy_m==null?null:Number(d.accuracyMeters??d.accuracy_m);
  if(accuracy!=null&&(!Number.isFinite(accuracy)||accuracy<0)) throw new Error('TRAIL_ACCURACY_INVALID');
  // Tenant membership: technician must belong to session organization.
  const mem=this.db.prepare('SELECT 1 FROM memberships WHERE organization_id=? AND user_id=?').get(ctx.organizationId,technicianId);
  if(!mem) throw new Error('TECHNICIAN_NOT_FOUND');
  const recordedAtInput=clean(d.recordedAt||d.recorded_at||now());
  const timestampDate=recordedAtInput.slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,9})?(?:Z|[+-]\d{2}:\d{2})$/.test(recordedAtInput)||!Number.isFinite(Date.parse(recordedAtInput))||new Date(timestampDate+'T00:00:00Z').toISOString().slice(0,10)!==timestampDate) throw new Error('TRAIL_TIMESTAMP_INVALID');
  const recordedAt=new Date(recordedAtInput).toISOString();
  const appointmentId=clean(d.appointmentId||'')||null;
  const workOrderId=clean(d.workOrderId||'')||null;
  let appointment=null;
  if(appointmentId){
    appointment=this.db.prepare('SELECT id,technician_id,work_order_id FROM appointments WHERE id=? AND organization_id=?').get(appointmentId,ctx.organizationId);
    if(!appointment || appointment.technician_id!==technicianId) throw new Error('NOT_FOUND');
  }
  if(workOrderId){
    const w=this.db.prepare('SELECT id,assigned_to FROM work_orders WHERE id=? AND organization_id=?').get(workOrderId,ctx.organizationId);
    if(!w || (appointment ? appointment.work_order_id!==workOrderId : w.assigned_to!==technicianId)) throw new Error('NOT_FOUND');
  }
  const source=['device','checkin','sync'].includes(clean(d.source)) ? clean(d.source) : 'device';
  const clientEventId=clean(d.clientEventId||d.client_event_id||'')||null;
  if(clientEventId){
    const prior=this.db.prepare('SELECT * FROM technician_location_trail WHERE organization_id=? AND client_event_id=?').get(ctx.organizationId,clientEventId);
    if(prior) return {schemaVersion:'opscore.tech-trail-point.v1',point:prior,idempotentReplay:true};
  }
  const tid=id('trl'), t=now();
  try{
    this.db.prepare('INSERT INTO technician_location_trail(id,organization_id,technician_id,latitude,longitude,accuracy_m,recorded_at,appointment_id,work_order_id,source,client_event_id,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
      .run(tid,ctx.organizationId,technicianId,lat,lng,accuracy,recordedAt,appointmentId,workOrderId,source,clientEventId,t);
  }catch(e){
    // UNIQUE natural key collision → treat as idempotent
    const hit=this.db.prepare('SELECT * FROM technician_location_trail WHERE organization_id=? AND technician_id=? AND recorded_at=? AND latitude=? AND longitude=?').get(ctx.organizationId,technicianId,recordedAt,lat,lng);
    if(hit) return {schemaVersion:'opscore.tech-trail-point.v1',point:hit,idempotentReplay:true};
    throw e;
  }
  return {schemaVersion:'opscore.tech-trail-point.v1',point:this.db.prepare('SELECT * FROM technician_location_trail WHERE id=?').get(tid)};
};
p.listTechnicianTrail=function(ctx,d={}){
  requireRole(ctx.role,'read');
  ensureTrailTable(this.db);
  const requestedTechnicianId=clean(d.technicianId||'');
  const canViewAllTechnicians=['owner','admin','manager'].includes(ctx.role);
  if(!canViewAllTechnicians && requestedTechnicianId && requestedTechnicianId!==ctx.userId){
    // Signed tenant HTTP reads must not turn a cross-technician probe into a
    // transport-level error; return an empty, tenant-safe result when the
    // route explicitly requests silent isolation. Direct store callers retain
    // the FORBIDDEN contract for internal authorization tests.
    if(d.silentForbidden===true) return {schemaVersion:'opscore.tech-trail.v1',organizationId:ctx.organizationId,technicianId:requestedTechnicianId,count:0,points:[]};
    throw new Error('FORBIDDEN');
  }
  const technicianId=canViewAllTechnicians?requestedTechnicianId:ctx.userId;
  const from=clean(d.from||d.since||'');
  const to=clean(d.to||d.until||'');
  const limit=Math.min(Math.max(Number(d.limit||500)||500,1),5000);
  let sql='SELECT * FROM technician_location_trail WHERE organization_id=?';
  const args=[ctx.organizationId];
  if(technicianId){sql+=' AND technician_id=?';args.push(technicianId);}
  if(from){sql+=' AND recorded_at>=?';args.push(from);}
  if(to){sql+=' AND recorded_at<=?';args.push(to);}
  sql+=' ORDER BY recorded_at ASC LIMIT ?';args.push(limit);
  const rows=this.db.prepare(sql).all(...args);
  return {schemaVersion:'opscore.tech-trail.v1',organizationId:ctx.organizationId,technicianId:technicianId||null,count:rows.length,points:rows};
};
p.getTechnicianTrailGeoJSON=function(ctx,d={}){
  const list=this.listTechnicianTrail(ctx,d);
  const byTech={};
  for(const pt of list.points){
    (byTech[pt.technician_id]=byTech[pt.technician_id]||[]).push([Number(pt.longitude),Number(pt.latitude)]);
  }
  const features=Object.entries(byTech).map(([tid,coords])=>({
    type:'Feature',
    properties:{technicianId:tid,pointCount:coords.length},
    geometry: coords.length===1 ? {type:'Point',coordinates:coords[0]} : {type:'LineString',coordinates:coords}
  }));
  return {schemaVersion:'opscore.tech-trail-geojson.v1',type:'FeatureCollection',features,count:list.count};
};

function ensureTrackingSessionTable(db){
 if(db.engine==='postgres'){const r=db.prepare("SELECT pg_catalog.to_regclass('public.technician_tracking_sessions') AS relation").get();if(!r||!r.relation)throw new Error('TECHNICIAN_TRACKING_SESSION_SCHEMA_MISSING');return;}
 const r=db.prepare("SELECT 1 AS present FROM sqlite_master WHERE type='table' AND name='technician_tracking_sessions'").get();
 if(!r)throw new Error('TECHNICIAN_TRACKING_SESSION_SCHEMA_MISSING');
}
p.startTechnicianTrackingSession=function(ctx,d={}){
 requireRole(ctx.role,'write');ensureTrackingSessionTable(this.db);
 const purpose=clean(d.purpose),consentVersion=clean(d.consentVersion);if(d.consent!==true||!consentVersion)throw new Error('TRACKING_CONSENT_REQUIRED');if(consentVersion!=='field-location-v1')throw new Error('TRACKING_CONSENT_VERSION_UNSUPPORTED');
 if(!['dispatch','safety','service_execution'].includes(purpose))throw new Error('TRACKING_PURPOSE_INVALID');
 if(d.technicianId&&clean(d.technicianId)!==ctx.userId)throw new Error('TECHNICIAN_IDENTITY_MISMATCH');
 if(!this.db.prepare('SELECT 1 FROM memberships WHERE organization_id=? AND user_id=?').get(ctx.organizationId,ctx.userId))throw new Error('TECHNICIAN_NOT_FOUND');
 const minutes=Number(d.durationMinutes??30);if(!Number.isInteger(minutes)||minutes<5||minutes>720)throw new Error('TRACKING_DURATION_INVALID');
 const t=now(),expiresAt=new Date(Date.parse(t)+minutes*60000).toISOString();
 this.db.prepare("UPDATE technician_tracking_sessions SET status='expired',stopped_at=?,updated_at=? WHERE organization_id=? AND technician_id=? AND status='active' AND expires_at<=?").run(t,t,ctx.organizationId,ctx.userId,t);
 const active=this.db.prepare("SELECT id FROM technician_tracking_sessions WHERE organization_id=? AND technician_id=? AND status='active' AND expires_at>? LIMIT 1").get(ctx.organizationId,ctx.userId,t);if(active)throw new Error('TRACKING_SESSION_ALREADY_ACTIVE');
 const sessionId=id('trk');
 this.db.prepare("INSERT INTO technician_tracking_sessions(id,organization_id,technician_id,purpose,consent_version,consented_at,expires_at,status,stopped_at,stop_reason,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'active',NULL,NULL,?,?)").run(sessionId,ctx.organizationId,ctx.userId,purpose,consentVersion,t,expiresAt,t,t);
 const {audit}=require('./audit');audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'technician_tracking_consent_granted',resourceType:'technician_tracking_session',resourceId:sessionId,metadata:{purpose,durationMinutes:minutes,expiresAt}});
 return {schemaVersion:'opscore.technician-tracking-session.v1',id:sessionId,organizationId:ctx.organizationId,technicianId:ctx.userId,purpose,consentVersion,consentedAt:t,expiresAt,status:'active',trackingMode:'foreground_only'};
};
p.stopTechnicianTrackingSession=function(ctx,d={}){
 requireRole(ctx.role,'write');ensureTrackingSessionTable(this.db);const sessionId=clean(d.sessionId);if(!sessionId)throw new Error('TRACKING_SESSION_ID_REQUIRED');
 const row=this.db.prepare('SELECT * FROM technician_tracking_sessions WHERE id=? AND organization_id=?').get(sessionId,ctx.organizationId);if(!row)throw new Error('TRACKING_SESSION_NOT_FOUND');
 if(row.technician_id!==ctx.userId&&!['owner','admin','manager'].includes(ctx.role))throw new Error('FORBIDDEN');
 if(row.status!=='active')return {schemaVersion:'opscore.technician-tracking-session.v1',id:row.id,status:row.status,replayed:true};
 const t=now(),reason=clean(d.reason||'user_stopped').slice(0,80);this.db.prepare("UPDATE technician_tracking_sessions SET status='stopped',stopped_at=?,stop_reason=?,updated_at=? WHERE id=? AND organization_id=? AND status='active'").run(t,reason,t,sessionId,ctx.organizationId);
 const {audit}=require('./audit');audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'technician_tracking_session_stopped',resourceType:'technician_tracking_session',resourceId:sessionId,metadata:{reason}});
 return {schemaVersion:'opscore.technician-tracking-session.v1',id:sessionId,status:'stopped',stoppedAt:t,replayed:false};
};
p.recordTechnicianTrackingSessionPoint=function(ctx,d={}){
 requireRole(ctx.role,'write');ensureTrackingSessionTable(this.db);ensureTrailTable(this.db);
 const sessionId=clean(d.sessionId),t=now();if(!sessionId)throw new Error('TRACKING_SESSION_ID_REQUIRED');
 const row=this.db.prepare('SELECT * FROM technician_tracking_sessions WHERE id=? AND organization_id=? AND technician_id=?').get(sessionId,ctx.organizationId,ctx.userId);if(!row)throw new Error('TRACKING_SESSION_NOT_FOUND');
 if(row.status!=='active')throw new Error('TRACKING_SESSION_NOT_ACTIVE');
 const nowMs=Date.parse(t);
 if(Date.parse(row.expires_at)<=nowMs){this.db.prepare("UPDATE technician_tracking_sessions SET status='expired',stopped_at=?,updated_at=? WHERE id=? AND organization_id=? AND status='active'").run(t,t,sessionId,ctx.organizationId);throw new Error('TRACKING_SESSION_EXPIRED');}
 const latitude=Number(d.latitude),longitude=Number(d.longitude),accuracy=Number(d.accuracyMeters);
 if(d.latitude==null||d.longitude==null||!Number.isFinite(latitude)||latitude < -90||latitude > 90||!Number.isFinite(longitude)||longitude < -180||longitude > 180)throw new Error('TRAIL_COORDINATE_INVALID');
 if(d.accuracyMeters==null||!Number.isFinite(accuracy)||accuracy<0||accuracy>1000)throw new Error('TRACKING_POINT_ACCURACY_INVALID');
 const recordedAt=clean(d.recordedAt||d.recorded_at||''),recordedMs=Date.parse(recordedAt);
 if(!recordedAt||!Number.isFinite(recordedMs)||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}T/.test(recordedAt))throw new Error('TRAIL_TIMESTAMP_INVALID');
 if(recordedMs>nowMs+60000||recordedMs<nowMs-15*60000)throw new Error('TRACKING_POINT_TIMESTAMP_OUT_OF_RANGE');
 const clientEventId=clean(d.clientEventId||d.client_event_id||'');
 if(!/^[A-Za-z0-9._:-]{1,200}$/.test(clientEventId))throw new Error('TRACKING_POINT_IDEMPOTENCY_KEY_REQUIRED');
 const prior=this.db.prepare('SELECT * FROM technician_location_trail WHERE organization_id=? AND client_event_id=?').get(ctx.organizationId,clientEventId);
 if(prior){
  const same=prior.technician_id===ctx.userId&&Number(prior.latitude)===latitude&&Number(prior.longitude)===longitude&&Number(prior.accuracy_m)===accuracy&&Date.parse(prior.recorded_at)===recordedMs;
  if(!same)throw new Error('TRACKING_POINT_IDEMPOTENCY_CONFLICT');
  return {schemaVersion:'opscore.technician-tracking-point.v1',sessionId,purpose:row.purpose,point:prior,idempotentReplay:true,sourceProvenance:'browser_geolocation_unverified'};
 }
 const saved=this.recordTechnicianTrailPoint(ctx,{...d,technicianId:ctx.userId,accuracyMeters:accuracy,recordedAt:new Date(recordedMs).toISOString(),source:'device',clientEventId});
 return {schemaVersion:'opscore.technician-tracking-point.v1',sessionId,purpose:row.purpose,point:saved.point,idempotentReplay:saved.idempotentReplay===true,sourceProvenance:'browser_geolocation_unverified'};
};
p.listTechnicianTrackingSessions=function(ctx,d={}){
 requireRole(ctx.role,'read');ensureTrackingSessionTable(this.db);const privileged=['owner','admin','manager'].includes(ctx.role);const technicianId=privileged?clean(d.technicianId||''):ctx.userId;
 if(!privileged&&d.technicianId&&clean(d.technicianId)!==ctx.userId)throw new Error('FORBIDDEN');
 const limit=Math.min(Math.max(Number(d.limit||100)||100,1),500);const sql='SELECT id,organization_id,technician_id,purpose,consent_version,consented_at,expires_at,status,stopped_at,stop_reason,created_at,updated_at FROM technician_tracking_sessions WHERE organization_id=?'+(technicianId?' AND technician_id=?':'')+' ORDER BY created_at DESC LIMIT ?';
 const rows=this.db.prepare(sql).all(...(technicianId?[ctx.organizationId,technicianId,limit]:[ctx.organizationId,limit]));return {schemaVersion:'opscore.technician-tracking-sessions.v1',organizationId:ctx.organizationId,count:rows.length,sessions:rows};
};
/**
 * Load operational geofence polygons for role isolation from:
 * 1) technician_geofences assignments (real table)
 * 2) operational_configs key geofence.role_polygons (GeoJSON FeatureCollection, optional)
 * No invented tables — operational_configs + existing geofences only.
 */
p.listRoleIsolationPolygons=function(ctx){
  requireRole(ctx.role,'read');
  const assigned=this.listTechnicianGeofences(ctx,ctx.userId);
  let configPolys=[];
  try{
    const row=this.db.prepare("SELECT config_value_json FROM operational_configs WHERE organization_id=? AND status='active' AND config_key='geofence.role_polygons' ORDER BY version DESC LIMIT 1").get(ctx.organizationId);
    if(row){
      const parsed=JSON.parse(row.config_value_json||'{}');
      const features=parsed.type==='FeatureCollection'? (parsed.features||[]) : (Array.isArray(parsed)?parsed:[]);
      for(const f of features){
        const roles=f.properties&&Array.isArray(f.properties.roles)?f.properties.roles:[];
        if(roles.length && !roles.includes(ctx.role) && ctx.role!=='admin' && ctx.role!=='owner') continue;
        if(f.geometry&&f.geometry.type==='Polygon') configPolys.push({id:f.id||f.properties&&f.properties.name||'config',name:(f.properties&&f.properties.name)||'role-polygon',geometry:f.geometry,source:'operational_configs'});
      }
    }
  }catch(_){ /* optional config */ }
  return {
    schemaVersion:'opscore.geo-isolation.v1',
    organizationId:ctx.organizationId,
    role:ctx.role,
    polygons:[
      ...assigned.map(g=>({id:g.id,name:g.name,geometry:g.geometry,source:'technician_geofences'})),
      ...configPolys
    ]
  };
};

/**
 * Dual gate: organization from ctx + point must fall inside at least one assigned/config polygon
 * when isolation is enforced (any polygon assigned OR config key present with enforce).
 * Admin/owner bypass spatial gate but still org-scoped by caller queries.
 */
p.assertGeoAccess=function(ctx,longitude,latitude,{enforceIfEmpty=false}={}){
  requireRole(ctx.role,'read');
  const lng=Number(longitude), lat=Number(latitude);
  if(!Number.isFinite(lng)||!Number.isFinite(lat)||lng<-180||lng>180||lat<-90||lat>90)
    throw Object.assign(new Error('GEOFENCE_POINT_INVALID'),{status:422});
  if(ctx.role==='admin'||ctx.role==='owner')
    return {allow:true,bypassed:true,role:ctx.role,point:{longitude:lng,latitude:lat}};
  const pack=this.listRoleIsolationPolygons(ctx);
  if(!pack.polygons.length){
    if(enforceIfEmpty){
      const e=new Error('GEO_SCOPE_EMPTY'); e.status=403; throw e;
    }
    return {allow:true,enforced:false,point:{longitude:lng,latitude:lat},matches:[]};
  }
  const matches=pack.polygons.filter(g=>coversPoint(g.geometry,[lng,lat]));
  if(!matches.length){
    const e=new Error('GEO_SCOPE_FORBIDDEN');
    e.status=403;
    e.details={point:{longitude:lng,latitude:lat},polygonCount:pack.polygons.length};
    throw e;
  }
  return {allow:true,enforced:true,point:{longitude:lng,latitude:lat},matches:matches.map(m=>({id:m.id,name:m.name,source:m.source}))};
};

/**
 * Filter work-order / appointment candidates by site coordinates against role polygons.
 * Expects rows with site_longitude/site_latitude or longitude/latitude.
 */
p.filterByGeoScope=function(ctx,rows){
  if(!Array.isArray(rows)||!rows.length) return rows;
  if(ctx.role==='admin'||ctx.role==='owner') return rows;
  const pack=this.listRoleIsolationPolygons(ctx);
  if(!pack.polygons.length) return rows;
  return rows.filter(r=>{
    const lng=Number(r.site_longitude??r.longitude??r.lng);
    const lat=Number(r.site_latitude??r.latitude??r.lat);
    if(!Number.isFinite(lng)||!Number.isFinite(lat)) return false;
    return pack.polygons.some(g=>coversPoint(g.geometry,[lng,lat]));
  });
};

/**
 * Dynamic geo-grid / bounding-box query (org-scoped).
 * Filters sites + appointment check-ins + trail points to visible viewport only.
 * Uses parameterized range predicates (R-Tree friendly when spatial indexes exist on lat/lon).
 */
p.listMapViewport=function(ctx,d={}){
  requireRole(ctx.role,'read');
  const bbox=Array.isArray(d.bbox)?d.bbox:null;
  const west=Number(d.west??d.minLng??(bbox?bbox[0]:undefined));
  const south=Number(d.south??d.minLat??(bbox?bbox[1]:undefined));
  const east=Number(d.east??d.maxLng??(bbox?bbox[2]:undefined));
  const north=Number(d.north??d.maxLat??(bbox?bbox[3]:undefined));
  if(![west,south,east,north].every(Number.isFinite))
    throw Object.assign(new Error('VIEWPORT_BBOX_INVALID'),{status:422});
  if(west<-180||east>180||south<-90||north>90||west>=east||south>=north)
    throw Object.assign(new Error('VIEWPORT_BBOX_INVALID'),{status:422});
  const limit=Math.min(Math.max(Number(d.limit||500)||500,1),2000);
  const sites=this.db.prepare(
    `SELECT id,name,latitude,longitude,customer_id,address FROM sites
     WHERE organization_id=? AND latitude IS NOT NULL AND longitude IS NOT NULL
       AND longitude>=? AND longitude<=? AND latitude>=? AND latitude<=?
     ORDER BY name LIMIT ?`
  ).all(ctx.organizationId, west, east, south, north, limit);
  const checkins=this.db.prepare(
    `SELECT a.id appointment_id,a.technician_id,a.checkin_latitude latitude,a.checkin_longitude longitude,
            a.checkin_accuracy_m accuracy_m,a.checked_in_at,a.work_order_id,a.status
     FROM appointments a
     WHERE a.organization_id=? AND a.checkin_latitude IS NOT NULL AND a.checkin_longitude IS NOT NULL
       AND a.checkin_longitude>=? AND a.checkin_longitude<=? AND a.checkin_latitude>=? AND a.checkin_latitude<=?
     ORDER BY a.checked_in_at DESC LIMIT ?`
  ).all(ctx.organizationId, west, east, south, north, limit);
  ensureTrailTable(this.db);
  const trail=this.db.prepare(
    `SELECT id,technician_id,latitude,longitude,accuracy_m,recorded_at,work_order_id
     FROM technician_location_trail
     WHERE organization_id=? AND longitude>=? AND longitude<=? AND latitude>=? AND latitude<=?
     ORDER BY recorded_at DESC LIMIT ?`
  ).all(ctx.organizationId, west, east, south, north, limit);
  let spatialFeatures = null;
  if (this.db.engine === 'postgres' && d.includeSpatialFeatures === true) {
    const spatialRows = this.db.prepare(
      `SELECT id,entity_type,entity_id,feature_key,
              public.ST_AsGeoJSON(geom)::jsonb AS geometry,
              properties,observed_at,updated_at
         FROM opscore_security.spatial_features_in_viewport(?,?,?,?,?)`
    ).all(west, south, east, north, Math.min(limit, 1000));
    spatialFeatures = spatialRows.map(row => ({
      id: row.id,
      entityType: row.entity_type,
      entityId: row.entity_id,
      featureKey: row.feature_key,
      geometry: parseGeoJsonValue(row.geometry),
      properties: parseGeoJsonValue(row.properties),
      observedAt: row.observed_at,
      updatedAt: row.updated_at
    }));
  }
  // Optional geo-scope filter for non-admin
  let payload={sites,checkins,trail};
  if (spatialFeatures !== null) payload.spatialFeatures = spatialFeatures;
  if(ctx.role!=='admin'&&ctx.role!=='owner'){
    const pack=this.listRoleIsolationPolygons(ctx);
    if(pack.polygons.length){
      const inside=(lng,lat)=>pack.polygons.some(g=>coversPoint(g.geometry,[lng,lat]));
      payload={
        sites:sites.filter(s=>inside(Number(s.longitude),Number(s.latitude))),
        checkins:checkins.filter(c=>inside(Number(c.longitude),Number(c.latitude))),
        trail:trail.filter(t=>inside(Number(t.longitude),Number(t.latitude))),
        ...(spatialFeatures !== null ? {spatialFeatures:spatialFeatures.filter(feature =>
          feature.geometry?.type === 'Point' && pack.polygons.some(g => coversPoint(g.geometry, feature.geometry.coordinates))
        )} : {})
      };
    }
  }
  return {
    schemaVersion:'opscore.map-viewport.v1',
    organizationId:ctx.organizationId,
    bbox:{west,south,east,north},
    counts:{sites:payload.sites.length,checkins:payload.checkins.length,trail:payload.trail.length,...(Array.isArray(payload.spatialFeatures)?{spatialFeatures:payload.spatialFeatures.length}:{})},
    ...payload
  };
};

}
module.exports={attach,normalizeGeo,coversPoint};
