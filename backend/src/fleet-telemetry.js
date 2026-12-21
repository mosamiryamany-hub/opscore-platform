'use strict';
const crypto=require('node:crypto');
const {requireRole}=require('./rbac');
const {audit}=require('./audit');
const id=prefix=>prefix+'_'+crypto.randomBytes(12).toString('hex');
const now=()=>new Date().toISOString();
const clean=(value,max=200)=>{const out=String(value??'').trim();if(!out||out.length>max)throw new Error('FLEET_TELEMETRY_INPUT_INVALID');return out;};
const digest=value=>crypto.createHash('sha256').update(String(value)).digest('hex');
class FleetTelemetry {
  constructor(store){if(!store?.db)throw new Error('DATABASE_REQUIRED');this.store=store;this.db=store.db;}
  atomic(fn){
    const depth=Number(this.store._txDepth||0),outer=depth===0,postgres=this.db.engine==='postgres';
    if(outer)this.db.exec(postgres?'BEGIN':'BEGIN IMMEDIATE');
    this.store._txDepth=depth+1;
    try{const result=fn();this.store._txDepth=Math.max(0,Number(this.store._txDepth||1)-1);if(outer)this.db.exec('COMMIT');return result;}
    catch(error){this.store._txDepth=Math.max(0,Number(this.store._txDepth||1)-1);if(outer){try{this.db.exec('ROLLBACK');}catch(rollbackError){throw new AggregateError([error,rollbackError],'Fleet telemetry transaction failed and rollback also failed',{cause:error});}}throw error;}
  }
  manager(ctx){return ['owner','admin','manager'].includes(ctx.role);}
  assertDeviceCredential(ctx,deviceToken){
    requireRole(ctx.role,'write');
    const token=clean(deviceToken,256),tokenHash=digest(token);
    const device=this.db.prepare("SELECT id,vehicle_id,token_sha256,status FROM sc_fleet_telemetry_devices WHERE organization_id=? AND token_sha256=?").get(ctx.organizationId,tokenHash);
    if(!device||device.status!=='active')throw new Error('FLEET_DEVICE_AUTHENTICATION_FAILED');
    const expected=Buffer.from(device.token_sha256,'hex'),actual=Buffer.from(tokenHash,'hex');
    if(expected.length!==actual.length||!crypto.timingSafeEqual(expected,actual))throw new Error('FLEET_DEVICE_AUTHENTICATION_FAILED');
    if(!this.manager(ctx)){
      const assigned=this.db.prepare("SELECT 1 AS ok FROM sc_delivery_assignments a JOIN sc_delivery_agents da ON da.id=a.agent_id AND da.organization_id=a.organization_id WHERE a.organization_id=? AND a.vehicle_id=? AND da.user_id=? AND a.status NOT IN ('delivered','returned','cancelled')").get(ctx.organizationId,device.vehicle_id,ctx.userId);
      if(!assigned)throw new Error('FLEET_DEVICE_VEHICLE_FORBIDDEN');
    }
    return device;
  }
  registerDevice(ctx,data={}){
    requireRole(ctx.role,'write');if(!this.manager(ctx))throw new Error('FORBIDDEN');
    const vehicleId=clean(data.vehicleId,100),deviceCode=clean(data.deviceCode,64).toUpperCase(),deviceType=clean(data.deviceType||'gps',24).toLowerCase();
    if(!/^[A-Z0-9][A-Z0-9_-]{1,63}$/.test(deviceCode))throw new Error('FLEET_DEVICE_CODE_INVALID');
    if(!['gps','obd','can','mobile_gateway','other'].includes(deviceType))throw new Error('FLEET_DEVICE_TYPE_INVALID');
    return this.atomic(()=>{
      const vehicle=this.db.prepare("SELECT id FROM sc_delivery_vehicles WHERE id=? AND organization_id=? AND status='active'").get(vehicleId,ctx.organizationId);
      if(!vehicle)throw new Error('FLEET_VEHICLE_NOT_FOUND');
      if(this.db.prepare('SELECT id FROM sc_fleet_telemetry_devices WHERE organization_id=? AND device_code=?').get(ctx.organizationId,deviceCode))throw new Error('FLEET_DEVICE_CODE_EXISTS');
      const deviceId=id('ftdev'),token=crypto.randomBytes(32).toString('base64url'),tokenHash=digest(token),stamp=now();
      this.db.prepare("INSERT INTO sc_fleet_telemetry_devices(id,organization_id,vehicle_id,device_code,device_type,token_sha256,status,registered_by,created_at,updated_at) VALUES(?,?,?,?,?,?,'active',?,?,?)")
        .run(deviceId,ctx.organizationId,vehicleId,deviceCode,deviceType,tokenHash,ctx.userId,stamp,stamp);
      audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'fleet_telemetry_device_registered',resourceType:'fleet_telemetry_device',resourceId:deviceId,metadata:{vehicleId,deviceCode,deviceType}});
      return {id:deviceId,organizationId:ctx.organizationId,vehicleId,deviceCode,deviceType,status:'active',deviceToken:token,tokenShownOnce:true,createdAt:stamp};
    });
  }
  revokeDevice(ctx,deviceId){
    requireRole(ctx.role,'write');if(!this.manager(ctx))throw new Error('FORBIDDEN');
    const target=clean(deviceId,100);
    return this.atomic(()=>{
      const row=this.db.prepare('SELECT id,vehicle_id,status FROM sc_fleet_telemetry_devices WHERE id=? AND organization_id=?').get(target,ctx.organizationId);
      if(!row)throw new Error('FLEET_DEVICE_NOT_FOUND');
      if(row.status==='revoked')return {id:row.id,vehicleId:row.vehicle_id,status:'revoked',alreadyRevoked:true};
      const stamp=now();
      this.db.prepare("UPDATE sc_fleet_telemetry_devices SET status='revoked',updated_at=? WHERE id=? AND organization_id=? AND status='active'").run(stamp,target,ctx.organizationId);
      audit(this.db,{organizationId:ctx.organizationId,actorUserId:ctx.userId,action:'fleet_telemetry_device_revoked',resourceType:'fleet_telemetry_device',resourceId:target,metadata:{vehicleId:row.vehicle_id}});
      return {id:row.id,vehicleId:row.vehicle_id,status:'revoked',alreadyRevoked:false};
    });
  }
  ingest(ctx,data={},deviceToken){
    requireRole(ctx.role,'write');
    const token=clean(deviceToken,256),eventId=clean(data.eventId||data.event_id,200);
    const latitude=Number(data.latitude),longitude=Number(data.longitude),accuracy=Number(data.accuracyMeters);
    if(data.latitude==null||data.longitude==null||!Number.isFinite(latitude)||latitude < -90||latitude > 90||!Number.isFinite(longitude)||longitude < -180||longitude > 180)throw new Error('FLEET_GPS_COORDINATES_INVALID');
    if(data.accuracyMeters==null||!Number.isFinite(accuracy)||accuracy<0||accuracy>1000)throw new Error('FLEET_GPS_ACCURACY_INVALID');
    const speed=data.speedKph==null?null:Number(data.speedKph),heading=data.headingDeg==null?null:Number(data.headingDeg);
    if(speed!==null&&(!Number.isFinite(speed)||speed<0||speed>350))throw new Error('FLEET_GPS_SPEED_INVALID');
    if(heading!==null&&(!Number.isFinite(heading)||heading<0||heading>360))throw new Error('FLEET_GPS_HEADING_INVALID');
    const observed=String(data.observedAt||data.observed_at||''),observedMs=Date.parse(observed),received=now(),receivedMs=Date.parse(received);
    if(!observed||!Number.isFinite(observedMs)||!/^\d{4}-\d\d-\d\dT/.test(observed))throw new Error('FLEET_GPS_TIMESTAMP_INVALID');
    if(observedMs>receivedMs+60000||observedMs<receivedMs-24*60*60*1000)throw new Error('FLEET_GPS_TIMESTAMP_OUT_OF_RANGE');
    const canonical={eventId,observedAt:new Date(observedMs).toISOString(),latitude,longitude,accuracyMeters:accuracy,speedKph:speed,headingDeg:heading};
    const payloadHash=digest(JSON.stringify(canonical));
    return this.atomic(()=>{
      const device=this.assertDeviceCredential(ctx,token);
      const prior=this.db.prepare('SELECT id,payload_sha256,device_id,vehicle_id FROM sc_fleet_telemetry_events WHERE organization_id=? AND event_id=?').get(ctx.organizationId,eventId);
      if(prior){if(prior.payload_sha256!==payloadHash||prior.device_id!==device.id||prior.vehicle_id!==device.vehicle_id)throw new Error('FLEET_TELEMETRY_IDEMPOTENCY_CONFLICT');return {id:prior.id,eventId,vehicleId:device.vehicle_id,idempotentReplay:true,sourceProvenance:'registered_device_credential'};}
      const eventIdDb=id('ftevt');
      this.db.prepare("INSERT INTO sc_fleet_telemetry_events(id,organization_id,device_id,vehicle_id,event_id,observed_at,received_at,latitude,longitude,accuracy_m,speed_kph,heading_deg,source_provenance,payload_sha256,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,'registered_device_credential',?,?)")
        .run(eventIdDb,ctx.organizationId,device.id,device.vehicle_id,eventId,canonical.observedAt,received,latitude,longitude,accuracy,speed,heading,payloadHash,received);
      this.db.prepare('UPDATE sc_fleet_telemetry_devices SET last_seen_at=?,updated_at=? WHERE id=? AND organization_id=?').run(received,received,device.id,ctx.organizationId);
      return {id:eventIdDb,eventId,vehicleId:device.vehicle_id,observedAt:canonical.observedAt,receivedAt:received,sourceProvenance:'registered_device_credential',payloadSha256:payloadHash,idempotentReplay:false};
    });
  }
  listDevices(ctx){
    requireRole(ctx.role,'read');
    if(this.manager(ctx))return this.db.prepare('SELECT id,vehicle_id,device_code,device_type,status,last_seen_at,created_at,updated_at FROM sc_fleet_telemetry_devices WHERE organization_id=? ORDER BY device_code LIMIT 500').all(ctx.organizationId);
    return this.db.prepare("SELECT DISTINCT d.id,d.vehicle_id,d.device_code,d.device_type,d.status,d.last_seen_at,d.created_at,d.updated_at FROM sc_fleet_telemetry_devices d JOIN sc_delivery_assignments a ON a.vehicle_id=d.vehicle_id AND a.organization_id=d.organization_id JOIN sc_delivery_agents da ON da.id=a.agent_id AND da.organization_id=a.organization_id WHERE d.organization_id=? AND da.user_id=? AND a.status NOT IN ('delivered','returned','cancelled') ORDER BY d.device_code LIMIT 500").all(ctx.organizationId,ctx.userId);
  }
  listEvents(ctx,data={}){
    requireRole(ctx.role,'read');const limit=Math.min(Math.max(Number(data.limit||100)||100,1),500),vehicleId=data.vehicleId?clean(data.vehicleId,100):null;
    if(this.manager(ctx))return this.db.prepare('SELECT id,device_id,vehicle_id,event_id,observed_at,received_at,latitude,longitude,accuracy_m,speed_kph,heading_deg,source_provenance,payload_sha256 FROM sc_fleet_telemetry_events WHERE organization_id=?'+(vehicleId?' AND vehicle_id=?':'')+' ORDER BY observed_at DESC LIMIT ?').all(...(vehicleId?[ctx.organizationId,vehicleId,limit]:[ctx.organizationId,limit]));
    return this.db.prepare("SELECT e.id,e.device_id,e.vehicle_id,e.event_id,e.observed_at,e.received_at,e.latitude,e.longitude,e.accuracy_m,e.speed_kph,e.heading_deg,e.source_provenance,e.payload_sha256 FROM sc_fleet_telemetry_events e JOIN sc_delivery_assignments a ON a.vehicle_id=e.vehicle_id AND a.organization_id=e.organization_id JOIN sc_delivery_agents da ON da.id=a.agent_id AND da.organization_id=a.organization_id WHERE e.organization_id=? AND da.user_id=? AND a.status NOT IN ('delivered','returned','cancelled')"+(vehicleId?' AND e.vehicle_id=?':'')+' ORDER BY e.observed_at DESC LIMIT ?').all(...(vehicleId?[ctx.organizationId,ctx.userId,vehicleId,limit]:[ctx.organizationId,ctx.userId,limit]));
  }
}
module.exports=FleetTelemetry;
