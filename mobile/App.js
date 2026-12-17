import React,{useEffect,useState} from 'react';
import {Alert,AppState,FlatList,Image,Linking,RefreshControl,SafeAreaView,ScrollView,StatusBar,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as Network from 'expo-network';
import {api,apiBase,loadServerBaseUrl,setServerBaseUrl} from './src/api';
import {saveAuth,loadAuth,clearAuth,hasProtectedAuth,lockAuth,setAuthExpiredHandler} from './src/auth';
import LoginGate from './src/components/LoginGate';
import BiometricUnlock from './src/components/BiometricUnlock';
import CommandDashboard from './src/components/CommandDashboard';
import NotificationsCenter from './src/components/NotificationsCenter';
import MissionRoom from './src/components/MissionRoom';
import NativeMapScreen from './src/components/NativeMapScreen';
import EnterpriseWorkspace from './src/components/EnterpriseWorkspace';
import {setLocalScope,getLocalScope,enqueue,failedEvents,getMissionCache,initDb,pendingAll,retryFailed,saveMissionCache,evidenceEnqueue,evidenceSetStatus,evidenceList,getSyncScopeState,getOtherSyncScopeCounts,clearSyncAuthRequired,clearSyncForbidden,markSyncAuthRequired,markSyncForbidden} from './src/db';
import {createServerScopedSyncScope} from './src/sync-scope';
import {clientEventId} from './src/id';
import {flushQueue} from './src/sync';
import {requireOsLocalBiometricGate} from './src/signoff-assurance';
import {sha256Hex,runLocalCryptoSelfTest} from './src/local-crypto';
const C={bg:'#04060F',card:'#0B1324',ink:'#F0F6FC',muted:'#8B949E',primary:'#4DE2FF',green:'#4DFFA6',amber:'#FFD166',red:'#FF6B8A',line:'#26334A'};
function Btn({title,onPress,kind='primary',disabled=false}){return <TouchableOpacity accessibilityRole="button" accessibilityLabel={title} accessibilityState={{disabled:Boolean(disabled)}} disabled={disabled} onPress={onPress} style={[S.btn,kind==='secondary'&&S.secondary,disabled&&S.disabled]}><Text style={[S.btnText,kind==='secondary'&&{color:C.ink}]}>{title}</Text></TouchableOpacity>}
function Pill({text,color=C.primary}){return <View style={[S.pill,{backgroundColor:`${color}18`}]}><Text style={{color,fontWeight:'800',fontSize:12}}>{text}</Text></View>}
function Mission(props){return <MissionRoom {...props}/>}
function WorkOrderDetail({item,onBack,onRefresh,appointment:initialAppointment}){const[detail,setDetail]=useState(item),[comment,setComment]=useState(''),[busy,setBusy]=useState(false),[photo,setPhoto]=useState(null),[evidenceRows,setEvidenceRows]=useState([]),[loc,setLoc]=useState(null),[appointment,setAppointment]=useState(initialAppointment),[pkg,setPkg]=useState(null),[syncing,setSyncing]=useState(false),[tracking,setTracking]=useState(false),[trackingError,setTrackingError]=useState(''),[checklists,setChecklists]=useState([]),[safetyDone,setSafetyDone]=useState(false),[safetyAnswers,setSafetyAnswers]=useState({});const load=async()=>{try{const [wo,appts,p,sc]=await Promise.all([api.workOrder(item.id),api.appointments({}),api.completionPackage(item.id),api.safetyChecklists().catch(()=>[])]);setDetail(wo);setPkg(p);setChecklists(sc||[]);setSafetyDone(Boolean(p?.safety?.length));setEvidenceRows(await evidenceList(item.id));if(!appointment)setAppointment((appts||[]).find(a=>a.work_order_id===item.id&&['scheduled','confirmed','en_route'].includes(a.status))||null)}catch(e){Alert.alert('Load failed',e.message)}};useEffect(()=>{load();return()=>{if(watchRef.current){watchRef.current.remove();watchRef.current=null}}},[]);const watchRef=React.useRef(null);const queue=async(operation,payload,entityId=item.id)=>{await enqueue({clientEventId:clientEventId(),operation,entityId,payload,createdAt:new Date().toISOString()});setSyncing(true);try{const out=await flushQueue();return out}finally{setSyncing(false)}};const onMyWay=async()=>{if(!appointment)return Alert.alert('No appointment','This job has no appointment for you.');try{await api.onMyWay(appointment.id);await load();onRefresh?.();}catch(e){if(e.status>=500||!e.status){try{await queue('appointment_on_my_way',{},appointment.id);Alert.alert('Queued','The action was saved locally.')}catch(qe){Alert.alert('Queue failed',qe.message)}}else Alert.alert('Failed',e.message)}};const stopTracking=async()=>{if(watchRef.current){watchRef.current.remove();watchRef.current=null}setTracking(false)};const startTracking=async()=>{if(!appointment)return Alert.alert('No appointment','This job has no appointment for you.');if(watchRef.current)return;setTrackingError('');const p=await Location.requestForegroundPermissionsAsync();if(p.status!=='granted'){setTrackingError('Location permission was denied.');return Alert.alert('Location required','Allow location to start live field tracking.')}try{const current=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});setLoc(current);watchRef.current=await Location.watchPositionAsync({accuracy:Location.Accuracy.High,timeInterval:15000,distanceInterval:25},async l=>{setLoc(l);try{await queue('technician_trail',{appointmentId:appointment.id,workOrderId:item.id,latitude:l.coords.latitude,longitude:l.coords.longitude,accuracyMeters:l.coords.accuracy??null,recordedAt:new Date(l.timestamp||Date.now()).toISOString()},item.id);await flushQueue()}catch(e){setTrackingError(e.message||'GPS point queued locally')}});setTracking(true)}catch(e){setTrackingError(e.message||'GPS unavailable');Alert.alert('GPS unavailable',e.message||'The device did not return a location.')}};const checkin=async()=>{const p=await Location.requestForegroundPermissionsAsync();if(p.status!=='granted')return Alert.alert('Location required','Allow location to check in.');const l=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});setLoc(l);if(!appointment)return Alert.alert('No appointment','The job must be assigned to you first.');try{await queue('appointment_checkin',{appointmentId:appointment.id,latitude:l.coords.latitude,longitude:l.coords.longitude,accuracyMeters:l.coords.accuracy??null},appointment.id);await load();onRefresh?.();}catch(e){Alert.alert('Saved locally','Sync will retry when the connection returns.')}};const update=async(status)=>{if(status==='completed'&&checklists.length&&!safetyDone)return Alert.alert('Safety checklist','Complete the configured safety checklist before completing this work order.');setBusy(true);try{if(status==='completed'){try{const digest=await sha256Hex(JSON.stringify(detail));const challenge=await api.signoffChallenge(item.id,digest);const gate=await requireOsLocalBiometricGate({challengeId:challenge.challengeId,challenge:challenge.challenge,documentSha256:digest});await api.signoffAssuranceComplete(item.id,gate)}catch(e){return Alert.alert('Secure confirmation required',e.message||'The device could not complete the server-bound local authentication gate.')}}await api.transition(item.id,status);if(['completed','cancelled'].includes(status))await stopTracking();await load();onRefresh?.()}catch(e){try{await queue('status_update',{status})}catch{} }finally{setBusy(false)}};const takePhoto=async()=>{const p=await ImagePicker.requestCameraPermissionsAsync();if(p.status!=='granted')return Alert.alert('Camera required','Allow camera to capture evidence.');const r=await ImagePicker.launchCameraAsync({base64:true,quality:.65,mediaTypes:['images']});if(r.canceled)return;const x=r.assets[0];setPhoto({uri:x.uri});const fileName=`field-${Date.now()}.jpg`;const localId=clientEventId();try{await evidenceEnqueue({id:localId,workOrderId:item.id,fileName,mediaType:'image/jpeg',contentBase64:x.base64});try{await flushQueue()}catch{}await load();const saved=(await evidenceList(item.id)).find(row=>row.id===localId);if(saved?.status==='committed'){Alert.alert('Evidence','Uploaded and integrity-checked (status: committed).')}else if(saved?.status==='failed'){Alert.alert('Evidence upload blocked',saved.last_error||'The server rejected this evidence. Retry is available from this work order.')}else{Alert.alert('Evidence queued','Evidence is encrypted in local storage and will retry when the connection is available.')}}catch(le){Alert.alert('Evidence not saved',le.message)}};const choosePhoto=async()=>{try{const r=await ImagePicker.launchImageLibraryAsync({base64:true,quality:.65,mediaTypes:['images'],allowsMultipleSelection:false});if(r.canceled)return;const x=r.assets?.[0];if(!x?.base64)throw new Error('IMAGE_PICKER_DID_NOT_RETURN_IMAGE_DATA');const mediaType=x.mimeType==='image/png'?'image/png':'image/jpeg';const extension=mediaType==='image/png'?'png':'jpg';const fileName=x.fileName||`field-gallery-${Date.now()}.${extension}`;const localId=clientEventId();await evidenceEnqueue({id:localId,workOrderId:item.id,fileName,mediaType,contentBase64:x.base64});try{await flushQueue()}catch{}await load();const saved=(await evidenceList(item.id)).find(row=>row.id===localId);if(saved?.status==='committed'){Alert.alert('Evidence','Selected image uploaded and integrity-checked (status: committed).')}else if(saved?.status==='failed'){Alert.alert('Evidence upload blocked',saved.last_error||'The server rejected this evidence. Retry is available from this work order.')}else{Alert.alert('Evidence queued','Selected image is encrypted in local storage and will retry when the connection is available.')}}catch(e){Alert.alert('Image not saved',e.message||'The selected image could not be saved as evidence.')}};const addComment=async()=>{if(!comment.trim())return;try{await api.addComment(item.id,comment.trim())}catch{try{await queue('comment',{body:comment.trim()})}catch{}}setComment('');await load()};const acknowledgeSelectedSafety=async()=>{if(!checklists.length)return;const c=checklists[0];const missing=c.items.filter(x=>x.required&&safetyAnswers[x.id]===undefined);if(missing.length)return Alert.alert('Safety','Confirm every required item before continuing.');try{const answers=c.items.map(x=>({itemId:x.id,value:safetyAnswers[x.id]===true}));await api.acknowledgeSafety({checklistId:c.id,workOrderId:item.id,answers});setSafetyDone(true);await load();Alert.alert('Safety','Safety checklist acknowledged.')}catch(e){Alert.alert('Safety blocked',e.message)}};return <ScrollView contentContainerStyle={S.pad}><Btn title="← Back" kind="secondary" onPress={onBack}/><View style={S.card}><Text style={S.h1}>{detail.number}</Text><Text style={S.cardTitle}>{detail.title}</Text><Text style={S.body}>{detail.description||'No description'}</Text>{appointment?<Text style={S.sub}>Appointment · {appointment.status}</Text>:<Text style={S.error}>No appointment assigned.</Text>}<View style={S.row}><Pill text={detail.status}/><Pill text={detail.priority} color={detail.priority==='urgent'?C.red:C.primary}/></View></View><View style={S.card}><Text style={S.cardTitle}>Safety</Text><Text style={S.body}>{checklists.length?`${checklists[0].name} · ${safetyDone?'Acknowledged':'Required before completion'}`:'No active safety checklist configured by this organization.'}</Text>{checklists.length&&!safetyDone?(<View style={{marginTop:8}}>{checklists[0].items.map(x=><TouchableOpacity key={x.id} accessibilityRole="checkbox" accessibilityLabel={x.label} accessibilityState={{checked:safetyAnswers[x.id]===true}} onPress={()=>setSafetyAnswers(a=>({...a,[x.id]:a[x.id]===true?false:true}))} style={[S.safetyItem,safetyAnswers[x.id]===true&&S.safetyItemDone]}><Text style={{fontWeight:'800'}}>{safetyAnswers[x.id]===true?'✓':'○'} {x.label}{x.required?' *':''}</Text></TouchableOpacity>)}<Btn title="Submit safety checklist" kind="secondary" onPress={acknowledgeSelectedSafety}/></View>):null}</View><View style={S.card}><Text style={S.cardTitle}>Field mission</Text><Text style={S.body}>Navigate with the device map app; OpsCore remains the operational source of truth.</Text><Btn title="Navigate" kind="secondary" onPress={async()=>{const lat=detail.site_latitude,lon=detail.site_longitude;if(lat==null||lon==null)return Alert.alert('Location unavailable','This site has no coordinates.');const url=`geo:${lat},${lon}?q=${lat},${lon}`;try{await Linking.openURL(url)}catch{await Linking.openURL(`https://maps.google.com/?q=${lat},${lon}`)}}}/><View style={S.rowWrap}><Btn title="On my way" onPress={onMyWay} disabled={busy||!appointment}/><Btn title="GPS check-in" kind="secondary" onPress={checkin} disabled={!appointment}/>{tracking?<Btn title="Stop live GPS" kind="secondary" onPress={stopTracking}/>:<Btn title="Start live GPS" kind="secondary" onPress={startTracking} disabled={!appointment}/>}<Btn title="Evidence" kind="secondary" onPress={takePhoto}/><Btn title="Choose image" kind="secondary" onPress={choosePhoto}/><Btn title="In progress" kind="secondary" onPress={()=>update('in_progress')} disabled={busy}/><Btn title="Completed" onPress={()=>update('completed')} disabled={busy}/></View>{syncing?<Text style={S.sub}>Syncing…</Text>:null}{tracking?<Text style={S.success}>Live GPS tracking active · foreground only · 15s/25m updates</Text>:null}{trackingError?<Text style={S.error}>{trackingError}</Text>:null}{loc?<Text style={S.success}>GPS captured: {loc.coords.latitude.toFixed(6)}, {loc.coords.longitude.toFixed(6)}</Text>:null}{photo?<Image source={{uri:photo.uri}} style={S.photo}/>:null}{evidenceRows?.length?<View style={{marginTop:10,gap:8}}>{evidenceRows.map(r=><View key={r.id} style={S.row}><View style={{flex:1}}><Text style={S.sub}>{r.file_name} · {r.status}</Text>{r.last_error?<Text style={S.error}>{r.last_error}</Text>:null}</View>{r.status==='failed'?<Btn title="Retry upload" kind="secondary" onPress={async()=>{try{await evidenceSetStatus(r.id,'queued');await flushQueue();await load()}catch(e){Alert.alert('Retry failed',e.message)}}}/>:null}</View>)}</View>:null}</View><View style={S.card}><Text style={S.cardTitle}>Completion package</Text><Text style={S.body}>Evidence {pkg?.attachments?.length||0} · Parts {pkg?.parts?.length||0} · Sign-offs {pkg?.signoffs?.length||0}</Text><Text style={S.body}>Audit events {pkg?.audit?.length||0}</Text></View><View style={S.card}><Text style={S.cardTitle}>Field note</Text><TextInput multiline placeholder="What happened on site?" value={comment} onChangeText={setComment} style={[S.input,{height:90}]}/><Btn title="Add note" onPress={addComment}/></View></ScrollView>}
function SyncCenter({online}){
  const[rows,setRows]=useState([]),[failed,setFailed]=useState([]),[conflicts,setConflicts]=useState([]),[conflictError,setConflictError]=useState(''),[busy,setBusy]=useState(false),[scopeState,setScopeState]=useState({state:'ready'}),[legacyCounts,setLegacyCounts]=useState({queued:0,failed:0,evidence:0});const[cryptoBusy,setCryptoBusy]=useState(false),[cryptoStatus,setCryptoStatus]=useState(null);
  const legacyTotal=legacyCounts.queued+legacyCounts.failed+legacyCounts.evidence;
  const testLocalCrypto=async()=>{setCryptoBusy(true);setCryptoStatus(null);try{const result=await runLocalCryptoSelfTest();setCryptoStatus({ok:true,message:`AES-256-GCM + SHA-256 passed · ${result.cryptoVersion}`})}catch(error){setCryptoStatus({ok:false,message:error.message||'Device cryptography self-test failed.'})}finally{setCryptoBusy(false)}};
  const load=async()=>{
    const [queued,deadLetters,gate,legacy]=await Promise.all([pendingAll(),failedEvents(),getSyncScopeState(),getOtherSyncScopeCounts(getLocalScope())]);
    setRows(queued);setFailed(deadLetters);setScopeState(gate);setLegacyCounts(legacy);
    try{
      const open=await api.syncConflicts('open');
      setConflicts(Array.isArray(open)?open:[]);
      setConflictError('');
    }catch(error){
      setConflicts([]);
      setConflictError(error.status===401?'Authentication required to read server conflicts.':error.status===403?'Your role cannot read server conflicts.':error.message||'Conflict list unavailable.');
    }
  };
  useEffect(()=>{load().catch(()=>{});const t=setInterval(()=>{load().catch(()=>{})},3000);return()=>clearInterval(t)},[]);
  const retry=async(id)=>{setBusy(true);try{await retryFailed(id);await flushQueue();await load()}catch(e){Alert.alert('Retry failed',e.message)}finally{setBusy(false)}};
  const resumeForbidden=async()=>{setBusy(true);try{await clearSyncForbidden(undefined,true);await flushQueue()}catch(e){Alert.alert('Sync retry blocked',e.message)}finally{await load();setBusy(false)}};
  const resolveConflict=async(conflict,action)=>{
    if(action==='retry'&&conflict.error_code==='SYNC_IDEMPOTENCY_CONFLICT')return;
    setBusy(true);
    try{
      await api.resolveSyncConflict(conflict.id,{
        action,
        note:action==='retry'?'Explicit operator retry from mobile Sync Center':'Acknowledged after operator review in mobile Sync Center'
      });
      await load();
    }catch(error){
      Alert.alert(action==='retry'?'Conflict retry failed':'Conflict acknowledgement failed',error.message||'The server did not confirm the action.');
    }finally{setBusy(false)}
  };
  const confirmConflictRetry=conflict=>Alert.alert(
    'Retry conflicted action?',
    'The server will attempt this original operation once more. Review the operation and error first. No payload merge is performed by this action.',
    [
      {text:'Cancel',style:'cancel'},
      {text:'Retry action',style:'destructive',onPress:()=>resolveConflict(conflict,'retry')}
    ]
  );
  return <ScrollView contentContainerStyle={S.pad}>
    <View style={S.syncHero}><Text style={S.syncEyebrow}>DATA ASSURANCE / OFFLINE-FIRST</Text><Text style={S.syncHeroTitle}>Evidence & sync</Text><Text style={S.syncHeroCopy}>Your field changes remain encrypted on this device until the server confirms each operation. Conflicts and blocked events stay visible for deliberate review.</Text><View style={S.syncHeroFooter}><View style={[S.syncLiveDot,{backgroundColor:online?C.green:C.red}]}/><Text style={S.syncLiveText}>{online?'NETWORK AVAILABLE':'OFFLINE · QUEUE PRESERVED'}</Text><Text style={S.syncScope}>{scopeState.state==='ready'?'CURRENT ACCOUNT SCOPE':String(scopeState.state||'').toUpperCase()}</Text></View></View>
    <View style={S.syncMetrics}><View style={S.syncMetric}><Text style={S.syncMetricValue}>{rows.length}</Text><Text style={S.syncMetricLabel}>PENDING</Text></View><View style={S.syncMetric}><Text style={[S.syncMetricValue,{color:C.red}]}>{failed.length}</Text><Text style={S.syncMetricLabel}>FAILED</Text></View><View style={S.syncMetric}><Text style={[S.syncMetricValue,{color:C.amber}]}>{conflicts.length}</Text><Text style={S.syncMetricLabel}>CONFLICTS</Text></View><View style={S.syncMetric}><Text style={S.syncMetricValue}>{legacyTotal}</Text><Text style={S.syncMetricLabel}>PRESERVED</Text></View></View>
    <View style={S.card}><Text style={S.cardTitle}>Device encryption self-test</Text><Text style={S.body}>Run a non-persistent AES-256-GCM encryption/decryption round-trip and SHA-256 known-vector check using this device's secure key.</Text><Btn title={cryptoBusy?'Testing device crypto…':'Test device encryption'} kind="secondary" disabled={cryptoBusy} onPress={testLocalCrypto}/>{cryptoStatus?<Text style={cryptoStatus.ok?S.success:S.error}>{cryptoStatus.message}</Text>:null}</View>
    {legacyTotal>0?<View style={S.card}><Text style={S.cardTitle}>Offline work saved under another server or account</Text><Text style={S.error}>{legacyCounts.queued} queued actions · {legacyCounts.failed} failed actions · {legacyCounts.evidence} pending evidence belong to a previous server/account scope or an older app version without a recorded server origin. They remain preserved and are intentionally excluded from the current automatic sync scope. Keep this app data intact and recover these records only after the original server and account are confirmed.</Text></View>:null}
    {scopeState.state==='auth_required'?<View style={S.card}><Text style={S.cardTitle}>Authentication required</Text><Text style={S.body}>Sign in again using the same user and organization. Encrypted queued actions and evidence are preserved and will not replay under a different identity.</Text></View>:null}
    {scopeState.state==='forbidden'?<View style={S.card}><Text style={S.cardTitle}>Access denied — sync paused</Text><Text style={S.body}>The signed-in account lacks permission for at least one queued operation. Ask an organization administrator to restore the required permission, then retry explicitly. Nothing was discarded.</Text><Btn title={busy?'Checking…':'Retry after access is restored'} kind="secondary" disabled={busy||!online} onPress={resumeForbidden}/></View>:null}
    {conflictError?<View style={S.card}><Text style={S.cardTitle}>Server conflict list unavailable</Text><Text style={S.error}>{conflictError}</Text></View>:null}
    {conflicts.length?<View style={S.card}><Text style={S.cardTitle}>Server conflicts requiring review</Text><Text style={S.body}>Only safe conflict metadata is shown. The original operation payload is not rendered in the mobile UI.</Text></View>:null}
    {conflicts.map(conflict=><View style={S.card} key={conflict.id}>
      <View style={S.row}><View style={{flex:1}}><Text style={S.cardTitle}>{conflict.operation||'Operation'} · {conflict.entity_id||'Unknown record'}</Text><Text style={S.sub}>{conflict.error_code||'SYNC_CONFLICT'} · {conflict.client_event_id||conflict.id}</Text></View><Pill text="Open conflict" color={C.red}/></View>
      {conflict.error_code==='SYNC_IDEMPOTENCY_CONFLICT'?<Text style={S.error}>Retry is prohibited by the server for idempotency conflicts. Review the source event and acknowledge only after the record is reconciled.</Text>:<Text style={S.body}>Review this failed server operation. Retry is explicit and may apply the original operation; it does not merge local and server versions.</Text>}
      <View style={S.rowWrap}>
        {conflict.error_code!=='SYNC_IDEMPOTENCY_CONFLICT'?<Btn title={busy?'Working…':'Retry on server'} disabled={busy||!online||scopeState.state!=='ready'} kind="secondary" onPress={()=>confirmConflictRetry(conflict)}/>:null}
        <Btn title="Acknowledge" disabled={busy||!online||scopeState.state!=='ready'} kind="secondary" onPress={()=>resolveConflict(conflict,'acknowledge')}/>
      </View>
    </View>)}
    {rows.map(r=><View style={S.card} key={r.client_event_id}><View style={S.row}><View style={{flex:1}}><Text style={S.cardTitle}>{r.operation}</Text><Text style={S.sub}>{r.client_event_id}</Text></View><Pill text={r.last_error?'Retrying':'Pending'} color={r.last_error?C.red:C.amber}/></View>{r.last_error?<Text style={S.error}>{r.last_error}</Text>:null}</View>)}
    {failed.map(r=><View style={S.card} key={`failed-${r.client_event_id}`}><View style={S.row}><View style={{flex:1}}><Text style={S.cardTitle}>{r.operation} · Failed</Text><Text style={S.sub}>{r.client_event_id}</Text></View><Pill text="Blocked" color={C.red}/></View><Text style={S.error}>{r.last_error}</Text><Btn title={busy?'Working…':'Retry this event'} kind="secondary" disabled={busy||!online||scopeState.state!=='ready'} onPress={()=>retry(r.client_event_id)}/></View>)}
    {!rows.length&&!failed.length&&!conflicts.length&&!conflictError&&!legacyTotal&&<View style={S.card}><Text style={S.cardTitle}>All changes synchronized</Text><Text style={S.body}>No local operations are waiting for the server and no server conflicts are open.</Text></View>}
  </ScrollView>
}

export default function App(){
 const[auth,setAuth]=useState(null),[me,setMe]=useState(null),[mission,setMission]=useState(null),[screen,setScreen]=useState('command'),[selected,setSelected]=useState(null),[selectedAppt,setSelectedAppt]=useState(null),[online,setOnline]=useState(true),[hasSavedAuth,setHasSavedAuth]=useState(false),[portalMode,setPortalMode]=useState(false);
 const load=async()=>{
  try{
   const m=await api.me();const storedAuth=await loadAuth();
   if(!storedAuth||String(m?.user?.id||'')!==storedAuth.userId||String(m?.organization?.id||'')!==storedAuth.organizationId){const mismatch=new Error('MOBILE_AUTH_SCOPE_MISMATCH');mismatch.status=401;throw mismatch;}
   await clearSyncAuthRequired(getLocalScope(),true);
   const contract=await api.contract();
   if(!contract.compatibility?.compatible||contract.schemaVersion!=='opscore.client-contract.v1'||contract.fieldTodayVersion!=='opscore.field-today.v1'||contract.syncVersion!=='opscore.sync.v1')throw new Error('CLIENT_CONTRACT_MISMATCH');
   setMe(m);
   const d=await api.fieldToday();
   if(d.contractVersion!=='opscore.client-contract.v1'||d.schemaVersion!=='opscore.field-today.v1')throw new Error('FIELD_CONTRACT_MISMATCH');
   setMission(d);await saveMissionCache(d);setOnline(true);
  }catch(e){
   if(e.message==='CLIENT_CONTRACT_MISMATCH'||e.message==='FIELD_CONTRACT_MISMATCH'||e.status===401||e.status===403)throw e;
   let cached=null;
   try{cached=await getMissionCache();}catch{Alert.alert('Offline cache unavailable','The local mission cache could not be authenticated and will not be displayed. Reconnect to refresh it.');}
   if(cached)setMission(cached);setOnline(false);
  }
 };
 const activateSession=async a=>{
  const scope=createServerScopedSyncScope(apiBase(),a.userId,a.organizationId);
  setLocalScope(scope);setAuth(a);setHasSavedAuth(Boolean(a.biometricEnabled));setMe({user:a.user,organization:a.organization,role:a.role});
  try{
   await load();
   try{await flushQueue();}catch(e){
    if(e.status===401){await markSyncAuthRequired('SESSION_EXPIRED',scope);await clearAuth();setAuth(null);setMe(null);setHasSavedAuth(false);throw e;}
    if(e.status===403){await markSyncForbidden('ACCESS_FORBIDDEN',scope);setScreen('sync');Alert.alert('Access denied','You are signed in, but the server denied one or more queued actions. The queue was preserved and replay is paused.');return;}
    setOnline(false);
   }
  }catch(e){
   if(e.status===401){await markSyncAuthRequired('SESSION_EXPIRED',scope);await clearAuth();setAuth(null);setMe(null);setHasSavedAuth(false);throw e;}
   if(e.status===403){await markSyncForbidden('ACCESS_FORBIDDEN',scope);setScreen('sync');Alert.alert('Access denied','Your session is valid but this account lacks permission. The encrypted queue is preserved.');return;}
   setOnline(false);
  }
 };
 useEffect(()=>{
  let mounted=true,sub=null,linkSub=null,appStateSub=null;
  const handleServerLink=async raw=>{
   if(!raw)return;
   try{const origin=await setServerBaseUrl(raw);if(mounted)Alert.alert('Server configured',origin);}
   catch(e){if(mounted)Alert.alert('Invalid server QR',e.message||'The server invite was rejected.');}
  };
  Linking.getInitialURL().then(handleServerLink).catch(()=>{});
  linkSub=Linking.addEventListener('url',event=>handleServerLink(event?.url));
  const unsubscribeAuthExpired=setAuthExpiredHandler(async()=>{
   const saved=await loadAuth();if(saved)await markSyncAuthRequired('SESSION_EXPIRED',getLocalScope());
   await clearAuth();
   if(mounted){setAuth(null);setMe(null);setMission(null);setSelected(null);setSelectedAppt(null);setHasSavedAuth(false);}
  });
  const onNetwork=async s=>{
   if(!mounted)return;
   const ok=Boolean(s.isConnected&&s.isInternetReachable!==false);setOnline(ok);
   if(ok){
    if(!(await loadAuth()))return;
    try{await flushQueue();await load();}
    catch(e){
     if(e.status===401){await clearAuth();setAuth(null);setMe(null);setHasSavedAuth(false);}
     else if(e.status===403){const saved=await loadAuth();if(saved)await markSyncForbidden('ACCESS_FORBIDDEN',getLocalScope());Alert.alert('Access denied','Your session is still signed in, but this account cannot replay one or more queued operations. The queue was preserved.');}
    }
   }
  };
  appStateSub=AppState.addEventListener('change',async next=>{
   if(next==='background'){
    lockAuth();
    const protectedSession=await hasProtectedAuth();
    if(mounted){setAuth(null);setMe(null);setMission(null);setSelected(null);setSelectedAppt(null);setHasSavedAuth(protectedSession);}
   }
  });
  (async()=>{
   try{
    await initDb();if(!mounted)return;
    await loadServerBaseUrl();
    const protectedSession=await hasProtectedAuth();if(mounted)setHasSavedAuth(protectedSession);
    const a=await loadAuth();
    if(a)await activateSession(a);
    sub=Network.addNetworkStateListener(onNetwork);
   }catch(e){if(mounted)Alert.alert('Local storage unavailable',e.message||'The mobile database could not be initialized.');}
  })();
  return()=>{mounted=false;sub?.remove();linkSub?.remove?.();appStateSub?.remove?.();unsubscribeAuthExpired?.()};
 },[]);
 if(!auth||!me){
  if(portalMode)return <SafeAreaView style={S.safe}><StatusBar barStyle="light-content" backgroundColor={C.bg}/><View style={S.header}><Text style={S.brandSmall}>OPSCORE / CUSTOMER</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Employee sign in" onPress={()=>setPortalMode(false)} style={S.portalBack}><Text style={{color:C.primary,fontWeight:'900'}}>← Employee sign in</Text></TouchableOpacity></View><EnterpriseWorkspace initialTab="customer" standalone onExit={()=>setPortalMode(false)}/></SafeAreaView>;
  if(hasSavedAuth)return <View style={{flex:1,backgroundColor:C.bg}}><BiometricUnlock
   onUnlock={async a=>{await activateSession(a);}}
   onUsePassword={async()=>{const cleared=await clearAuth();setHasSavedAuth(false);if(!cleared)Alert.alert('Credential removal not confirmed','The secure store did not confirm the saved credential deletion. Sign in again only after checking device security settings.');}}
  /><TouchableOpacity accessibilityRole="button" accessibilityLabel="Open customer portal sign in" onPress={()=>setPortalMode(true)} style={S.portalEntry}><Text style={{color:C.primary,fontWeight:'900'}}>Customer Portal Sign In</Text></TouchableOpacity></View>;
  return <View style={{flex:1,backgroundColor:C.bg}}><LoginGate onLoggedIn={async a=>{await activateSession(a);if(!a.biometricEnabled)Alert.alert('Biometric unlock unavailable','This device could not protect the saved session with biometrics. Your sign-in is active for this app session, but the next launch will require email and password.');}}/><TouchableOpacity accessibilityRole="button" accessibilityLabel="Open customer portal sign in" onPress={()=>setPortalMode(true)} style={S.portalEntry}><Text style={{color:C.primary,fontWeight:'900'}}>Customer Portal Sign In</Text></TouchableOpacity></View>;
 }
 return <SafeAreaView style={S.safe}>
  <StatusBar barStyle="light-content" backgroundColor={C.bg}/>
  <View style={S.header}>
   <View style={S.headerBrand}><View style={S.brandGlyph}><Text style={S.brandGlyphText}>◈</Text></View><View><Text style={S.brandSmall}>OPSCORE / FIELD</Text><Text style={S.headerOrg}>{me.organization.name}</Text></View></View>
   <View style={S.row}><View style={[S.dot,{backgroundColor:online?C.green:C.red}]}/><Text style={S.sub}>{online?'LIVE':'OFFLINE'}</Text></View>
  </View>
  <View style={{flex:1}}>
   {selected?<WorkOrderDetail item={selected} appointment={selectedAppt} onBack={()=>setSelected(null)} onRefresh={load}/>:screen==='notifications'?<NotificationsCenter onBack={()=>setScreen('command')}/>:screen==='map'?<NativeMapScreen onBack={()=>setScreen('command')}/>:screen==='enterprise'?<EnterpriseWorkspace initialTab="warehouse"/>:screen==='command'?<CommandDashboard mission={mission} me={me} online={online} onOpenMission={()=>setScreen('mission')} onOpenSync={()=>setScreen('sync')} onOpenNotifications={()=>setScreen('notifications')} onOpenWorkOrder={(id,a)=>{const x=(mission?.appointments||[]).find(w=>w.id===a?.id);setSelected(x?{id:x.work_order_id,number:x.number,title:x.title,status:x.work_order_status||'open',priority:'normal'}:{id,number:a?.number,title:a?.title,status:a?.work_order_status||'open',priority:'normal'});setSelectedAppt(a||null);}}/>:screen==='mission'?<Mission mission={mission} refresh={load} onOpen={(id,a)=>{const x=(mission?.appointments||[]).find(w=>w.id===a.id);setSelected(x?{id:x.work_order_id,number:x.number,title:x.title,status:x.work_order_status||'open',priority:'normal'}:{id,number:a.number,title:a.title,status:a.work_order_status||'open',priority:'normal'});setSelectedAppt(a)}}/>:<SyncCenter online={online}/>}
  </View>
  <View style={S.nav}>
   <TouchableOpacity accessibilityRole="button" accessibilityLabel="Command" accessibilityState={{selected:screen==='command'}} style={S.navItem} onPress={()=>{setSelected(null);setScreen('command')}}><Text style={[S.navGlyph,screen==='command'&&S.navActive]}>⌘</Text><Text style={[S.navText,screen==='command'&&S.navActive]}>Command</Text></TouchableOpacity>
   <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mission" accessibilityState={{selected:screen==='mission'}} style={S.navItem} onPress={()=>{setSelected(null);setScreen('mission')}}><Text style={[S.navGlyph,screen==='mission'&&S.navActive]}>▤</Text><Text style={[S.navText,screen==='mission'&&S.navActive]}>Mission</Text></TouchableOpacity>
   <TouchableOpacity accessibilityRole="button" accessibilityLabel="Notifications" accessibilityState={{selected:screen==='notifications'}} style={S.navItem} onPress={()=>{setSelected(null);setScreen('notifications')}}><Text style={[S.navGlyph,screen==='notifications'&&S.navActive]}>🔔</Text><Text style={[S.navText,screen==='notifications'&&S.navActive]}>Alerts</Text></TouchableOpacity>
   <TouchableOpacity accessibilityRole="button" accessibilityLabel="Map" accessibilityState={{selected:screen==='map'}} style={S.navItem} onPress={()=>{setSelected(null);setScreen('map')}}><Text style={[S.navGlyph,screen==='map'&&S.navActive]}>⌖</Text><Text style={[S.navText,screen==='map'&&S.navActive]}>Map</Text></TouchableOpacity>
   <TouchableOpacity accessibilityRole="button" accessibilityLabel="Sync center" accessibilityState={{selected:screen==='sync'}} style={S.navItem} onPress={()=>{setSelected(null);setScreen('sync')}}><Text style={[S.navGlyph,screen==='sync'&&S.navActive]}>⇄</Text><Text style={[S.navText,screen==='sync'&&S.navActive]}>Sync</Text></TouchableOpacity>
   <TouchableOpacity accessibilityRole="button" accessibilityLabel="Commerce and warehouse" accessibilityState={{selected:screen==='enterprise'}} style={S.navItem} onPress={()=>{setSelected(null);setScreen('enterprise')}}><Text style={[S.navGlyph,screen==='enterprise'&&S.navActive]}>▦</Text><Text style={[S.navText,screen==='enterprise'&&S.navActive]}>Enterprise</Text></TouchableOpacity>
   <TouchableOpacity accessibilityRole="button" accessibilityLabel="Sign out" style={S.navItem} onPress={async()=>{let remoteRevoked=false;try{await api.logout();remoteRevoked=true;}catch{}finally{const localCleared=await clearAuth();setAuth(null);setMe(null);setMission(null);setSelected(null);setSelectedAppt(null);setHasSavedAuth(false);if(!localCleared)Alert.alert('Credential removal not confirmed','The operating system secure store did not confirm local credential deletion. Reopen the app only after verifying device storage access.');else if(!remoteRevoked)Alert.alert('Signed out locally','Server-side token revocation could not be confirmed. Revoke the session from the account/security console when connectivity returns.');}}}><Text style={S.navGlyph}>⎋</Text><Text style={S.navText}>Sign out</Text></TouchableOpacity>
  </View>
 </SafeAreaView>;
}
const S=StyleSheet.create({portalBack:{minHeight:48,minWidth:48,justifyContent:'center',alignItems:'center'},portalEntry:{minHeight:48,minWidth:48,justifyContent:'center',alignItems:'center',backgroundColor:'#0B1324',borderTopWidth:1,borderColor:C.line},syncHero:{padding:19,borderRadius:20,backgroundColor:'#0D1930',borderWidth:1,borderColor:'#293A58',marginBottom:13,overflow:'hidden'},syncEyebrow:{fontSize:8,color:C.primary,fontWeight:'900',letterSpacing:1.6},syncHeroTitle:{fontSize:27,color:C.ink,fontWeight:'900',marginTop:8},syncHeroCopy:{fontSize:11,color:'#A8B8CE',lineHeight:17,marginTop:7},syncHeroFooter:{flexDirection:'row',alignItems:'center',gap:7,marginTop:18},syncLiveDot:{width:7,height:7,borderRadius:5},syncLiveText:{fontSize:8,color:C.ink,fontWeight:'900',letterSpacing:.8},syncScope:{marginLeft:'auto',fontSize:7,color:C.muted,fontWeight:'900',letterSpacing:.7},syncMetrics:{flexDirection:'row',gap:7,marginBottom:14},syncMetric:{flex:1,minHeight:74,padding:10,borderRadius:13,backgroundColor:C.card,borderWidth:1,borderColor:C.line,justifyContent:'center'},syncMetricValue:{fontSize:22,fontWeight:'900',color:C.primary},syncMetricLabel:{fontSize:8,fontWeight:'900',color:C.muted,letterSpacing:.7,marginTop:3},safe:{flex:1,backgroundColor:C.bg},headerBrand:{flexDirection:'row',alignItems:'center',gap:10},brandGlyph:{width:37,height:37,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(77,226,255,.1)',borderWidth:1,borderColor:'rgba(77,226,255,.25)'},brandGlyphText:{color:C.primary,fontSize:23,fontWeight:'900'},brandSmall:{fontSize:11,fontWeight:'900',letterSpacing:1.5,color:C.ink},title:{fontSize:28,fontWeight:'800',color:C.ink,marginTop:8},h1:{fontSize:25,fontWeight:'800',color:C.ink,marginBottom:4},sub:{color:C.muted,fontSize:13},body:{color:C.ink,lineHeight:21,marginTop:8},input:{backgroundColor:C.card,borderWidth:1,borderColor:C.line,borderRadius:12,padding:14,marginTop:12,color:C.ink},btn:{backgroundColor:C.primary,borderRadius:12,minHeight:48,minWidth:48,justifyContent:'center',paddingVertical:13,paddingHorizontal:16,marginTop:10,alignItems:'center'},secondary:{backgroundColor:C.card,borderWidth:1,borderColor:C.line},disabled:{opacity:.45},btnText:{color:'#04101C',fontWeight:'900'},error:{color:C.red,marginTop:10},success:{color:C.green,fontWeight:'700',marginTop:10},pad:{padding:16,paddingBottom:28},card:{backgroundColor:C.card,borderRadius:16,padding:16,marginBottom:12,borderWidth:1,borderColor:C.line},cardTitle:{fontSize:17,fontWeight:'800',color:C.ink},grid:{flexDirection:'row',flexWrap:'wrap',gap:10,marginVertical:14},metric:{width:'47%',backgroundColor:C.card,borderRadius:16,padding:16,borderWidth:1,borderColor:C.line},metricValue:{fontSize:25,fontWeight:'900',color:C.ink},metricLabel:{fontSize:12,color:C.muted,marginTop:4},row:{flexDirection:'row',alignItems:'center',gap:8,marginTop:10},rowWrap:{flexDirection:'row',flexWrap:'wrap',gap:8},attentionRow:{flexDirection:'row',alignItems:'center',gap:10,paddingTop:10,borderTopWidth:1,borderTopColor:C.line},pill:{borderRadius:999,paddingHorizontal:10,paddingVertical:6},header:{paddingHorizontal:15,paddingVertical:12,flexDirection:'row',justifyContent:'space-between',alignItems:'center',backgroundColor:'#080F1D',borderBottomWidth:1,borderBottomColor:C.line},headerOrg:{fontSize:10,color:C.muted,marginTop:3},dot:{width:8,height:8,borderRadius:8},nav:{height:68,flexDirection:'row',backgroundColor:'#080F1D',borderTopWidth:1,borderTopColor:C.line},navItem:{flex:1,minHeight:48,minWidth:48,alignItems:'center',justifyContent:'center',gap:3},navGlyph:{color:'#718097',fontSize:17,fontWeight:'800'},navActive:{color:C.primary,fontWeight:'900'},navText:{color:C.muted,fontSize:9,fontWeight:'800'},photo:{width:'100%',height:240,borderRadius:12,marginTop:12},safetyItem:{minHeight:48,minWidth:48,justifyContent:'center',padding:12,borderWidth:1,borderColor:C.line,borderRadius:10,marginTop:8,backgroundColor:C.card},safetyItemDone:{borderColor:C.green,backgroundColor:`${C.green}12`}});
