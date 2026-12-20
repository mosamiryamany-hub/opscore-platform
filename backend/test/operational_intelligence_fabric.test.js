const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {openDb}=require('../src/db');
const {Store}=require('../src/store');
const config=require('../src/config');
const {tmpDbPath,cleanup}=require('./helpers');

function ctx(boot){return{organizationId:boot.orgId,userId:boot.userId,role:'owner'}}

test('operational intelligence fabric detects every deterministic fault scenario and rolls back cleanly',()=>{
 const dbPath=tmpDbPath('fabric-scenarios');let db;
 try{
  db=openDb(dbPath);const store=new Store(db,{...config,sqlitePath:dbPath});
  const boot=store.bootstrap({orgName:'Fabric Test',email:'fabric@example.test',password:'long-secure-test-password'});
  const c=ctx(boot);
  for(const scenario of ['outbox-backlog','worker-degradation','geofence-anomalies','runtime-failure','capacity-pressure','dependency-outage','cascading-worker-failure']){
    const before=store.detectOperationalFabric(c);
    const persistedBefore=db.prepare('SELECT COUNT(*) n FROM operational_simulation_runs WHERE organization_id=?').get(c.organizationId).n;
    const r=store.simulateOperationalScenario(c,{scenario});
    assert.equal(r.rollback,true);
    assert.match(r.resultSha256,/^[a-f0-9]{64}$/);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM operational_simulation_runs WHERE organization_id=?').get(c.organizationId).n,persistedBefore,'rollback simulation must not persist a run');
    if(scenario==='cascading-worker-failure'){
      assert.equal(r.detected,true);
      assert.equal(r.after.detected.workerDegradation,true);
      assert.equal(r.after.detected.outboxBacklog,true);
      assert.equal(r.after.detected.runtimeFailure,true);
    }else{
      const map={
        'outbox-backlog':'outboxBacklog','worker-degradation':'workerDegradation','geofence-anomalies':'geofenceAnomaly',
        'runtime-failure':'runtimeFailure','capacity-pressure':'capacityPressure','dependency-outage':'dependencyOutage'
      };
      assert.equal(r.after.detected[map[scenario]],true,scenario);
    }
    const after=store.detectOperationalFabric(c);
    assert.equal(after.outboxQueued,before.outboxQueued);
    assert.equal(after.staleProcessingJobs,before.staleProcessingJobs);
    assert.equal(after.geofenceAnomalies.length,before.geofenceAnomalies.length);
    assert.equal(after.runtime.errors,before.runtime.errors);
  }
 }finally{try{db?.close()}catch{}cleanup(fs,dbPath)}
});

test('high-severity MQTT-ingested dynamic geofence alarms feed operational scenario detection',()=>{
 const dbPath=tmpDbPath('fabric-sensor-hazards');let db;
 try{
  db=openDb(dbPath);const store=new Store(db,{...config,sqlitePath:dbPath});
  const boot=store.bootstrap({orgName:'Sensor Hazard Test',email:'sensor-hazard@example.test',password:'long-secure-test-password'});
  const c=ctx(boot);
  const expiresAt=new Date(Date.now()+60*60*1000).toISOString();
  store.recordDynamicGeofenceEvent(c,{source:'mqtt-sensor-gateway',eventType:'hazard',severity:'critical',latitude:30,longitude:31,radiusM:250,reason:'SensorThings high-pressure alarm',sourceEventId:'sensor-alarm-001',expiresAt});
  const signals=store.detectOperationalFabric(c);
  assert.equal(signals.sensorHazards.length,1);
  assert.equal(signals.detected.geofenceAnomaly,true);
  const scenario=store.simulateOperationalScenario(c,{scenario:'geofence-anomalies',geofenceAnomalies:0});
  assert.equal(scenario.detected,true);
  assert.equal(scenario.after.detected.geofenceAnomaly,true);
  const approval=store.evaluateAutopilotPolicy(c,'sensor_geofence_hazard_remediation',{change:1});
  assert.equal(approval.mode,'approve');
  assert.equal(approval.allowed,true);
  assert.equal(approval.approvalRequired,true);
  store.setGuardrailPolicy(c,{actionType:'sensor_geofence_hazard_remediation',mode:'deny'});
  const denied=store.evaluateAutopilotPolicy(c,'sensor_geofence_hazard_remediation',{change:1});
  assert.equal(denied.allowed,false);
  assert.equal(denied.blockedReason,'POLICY_DENY');
  // Store.bootstrap is intentionally a one-time owner setup operation. Create the
  // second tenant through the same low-level fixture pattern used by the isolation
  // contract below, rather than invoking the owner bootstrap flow twice.
  const {id,hashPassword}=require('../src/security');
  const tenantBOrg=id('org'),tenantBUser=id('usr'),createdAt=new Date().toISOString();
  db.prepare('INSERT INTO organizations VALUES (?,?,?)').run(tenantBOrg,'Sensor Hazard Tenant B',createdAt);
  db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(tenantBUser,'sensor-hazard-b@example.test',hashPassword('another-long-secure-test-password'),'active',createdAt);
  db.prepare('INSERT INTO memberships VALUES (?,?,?,?)').run(tenantBUser,tenantBOrg,'owner',createdAt);
  const tenantB={orgId:tenantBOrg,userId:tenantBUser};
  const isolated=store.detectOperationalFabric(ctx(tenantB));
  assert.equal(isolated.sensorHazards.length,0);
  assert.equal(isolated.detected.geofenceAnomaly,false);
  store.recordDynamicGeofenceEvent(c,{source:'mqtt-sensor-gateway-clear',eventType:'clear',severity:'high',latitude:30,longitude:31,radiusM:250,reason:'SensorThings alarm cleared',sourceEventId:'sensor-alarm-001',expiresAt});
  const cleared=store.detectOperationalFabric(c);
  assert.equal(cleared.sensorHazards.length,0);
  assert.equal(cleared.detected.geofenceAnomaly,false);
 }finally{try{db?.close()}catch{}cleanup(fs,dbPath)}
});

test('guardrails block forbidden actions and causal graph is evidence-linked and tenant scoped',()=>{
 const dbPath=tmpDbPath('fabric-governance');let db;
 try{
  db=openDb(dbPath);const store=new Store(db,{...config,sqlitePath:dbPath});
  const a=store.bootstrap({orgName:'Org A',email:'a@fabric.test',password:'long-secure-test-password'});
  const ca=ctx(a);
  store.setGuardrailPolicy(ca,{actionType:'requeue_stale_worker_jobs',mode:'deny'});
  assert.equal(store.evaluateAutopilotPolicy(ca,'requeue_stale_worker_jobs',{change:1}).allowed,false);
  const sim=store.simulateOperationalScenario(ca,{scenario:'cascading-worker-failure',rollback:false});
  assert.equal(sim.detected,true);
  assert.equal(sim.rollback,false);
  assert.match(sim.resultSha256,/^[a-f0-9]{64}$/);
  const persistedSimulation=db.prepare('SELECT organization_id,mode,result_sha256 FROM operational_simulation_runs WHERE organization_id=?').get(ca.organizationId);
  assert.equal(persistedSimulation.organization_id,ca.organizationId);
  assert.equal(persistedSimulation.mode,'apply');
  assert.equal(persistedSimulation.result_sha256,sim.resultSha256);
  const proposals=store.generateAutopilotProposals(ca,{incidentRef:'FAB-1'});
  assert.equal(proposals.proposals.some(p=>p.actionType==='requeue_stale_worker_jobs'),false);
  assert.ok(proposals.blocked.some(x=>x.actionType==='requeue_stale_worker_jobs'));
  const {id,hashPassword}=require('../src/security');
  const bOrg=id('org'),bUser=id('usr'),t=new Date().toISOString();
  db.prepare('INSERT INTO organizations VALUES (?,?,?)').run(bOrg,'B',t);
  db.prepare('INSERT INTO users VALUES (?,?,?,?,?)').run(bUser,'b@fabric.test',hashPassword('another-long-secure-password'),'active',t);
  db.prepare('INSERT INTO memberships VALUES (?,?,?,?)').run(bUser,bOrg,'owner',t);
  const cb={organizationId:bOrg,userId:bUser,role:'owner'};
  assert.equal(db.prepare('SELECT COUNT(*) n FROM operational_simulation_runs WHERE organization_id=?').get(bOrg).n,0,'another tenant must not see Org A simulation runs');
  const graph=store.buildCausalEvidenceGraph(ca,{incidentRef:'FAB-1'});
  assert.equal(graph.schemaVersion,'opscore.causal-evidence-graph.v1');
  assert.equal(graph.summary.signals>0,true);
  assert.equal(graph.summary.dependencies>0,true);
  const storeB=new Store(db,{...config,sqlitePath:dbPath});
  const graphB=storeB.buildCausalEvidenceGraph(cb,{incidentRef:'FAB-1'});
  assert.equal(graphB.nodes.some(n=>n.type==='signal'),false);
 }finally{try{db?.close()}catch{}cleanup(fs,dbPath)}
});

test('evidence center is read-only, replay package is non-executable, and integrity verifies stored evidence',()=>{
 const dbPath=tmpDbPath('fabric-evidence');let db;
 try{
  db=openDb(dbPath);const store=new Store(db,{...config,sqlitePath:dbPath});
  const boot=store.bootstrap({orgName:'Evidence Test',email:'evidence@example.test',password:'long-secure-test-password'});
  const c=ctx(boot);
  store.simulateOperationalScenario(c,{scenario:'cascading-worker-failure',rollback:false});
  const before=db.prepare('SELECT COUNT(*) n FROM causal_evidence_runs').get().n;
  const graph=store.buildCausalEvidenceGraph(c,{incidentRef:'EVID-1'});
  const center=store.getOperationalEvidenceCenter(c,{incidentRef:'EVID-1'});
  assert.equal(db.prepare('SELECT COUNT(*) n FROM causal_evidence_runs').get().n,before+1);
  assert.equal(center.schemaVersion,'opscore.operational-evidence-center.v1');
  assert.equal(center.evidenceGraph.id,graph.id);
  const replay=store.exportOperationalReplayPackage(c,{incidentRef:'EVID-1',fromAt:new Date(Date.now()-3600000).toISOString(),toAt:new Date(Date.now()+1000).toISOString()});
  assert.equal(replay.replaySafety,'READ_ONLY_DATA_PACKAGE; replaying this package does not execute actions.');
  assert.ok(replay.packageSha256.length===64);
  const integrity=store.verifyOperationalEvidence(c);
  assert.equal(integrity.valid,true);
  const safety=store.evaluateAutopilotSafetyContract(c);
  assert.equal(safety.invariant.includes('No action is executable'),true);
 }finally{try{db?.close()}catch{}cleanup(fs,dbPath)}
});
