import React,{useEffect,useState} from 'react';
import {Alert,FlatList,Image,Linking,RefreshControl,SafeAreaView,ScrollView,StyleSheet,Text,TextInput,TouchableOpacity,View} from 'react-native';
import * as Location from 'expo-location';
import * as ImagePicker from 'expo-image-picker';
import * as Network from 'expo-network';
import {api,setServerBaseUrl,loadServerBaseUrl,clearServerBaseUrl} from './src/api';
import {parseServerInviteLink} from './src/server-config';
import {saveAuth,loadAuth,clearAuth} from './src/auth';
import {setLocalScope,enqueue,failedEvents,getMissionCache,initDb,pendingAll,retryFailed,saveMissionCache,evidenceEnqueue,evidenceSetStatus,evidenceList} from './src/db';
import {clientEventId} from './src/id';
import {flushQueue} from './src/sync';
import {requireOsLocalBiometricGate} from './src/signoff-assurance';
import {sha256Hex} from './src/local-crypto';
const C={bg:'#F5F7FB',card:'#FFF',ink:'#101828',muted:'#667085',primary:'#155EEF',green:'#12B76A',amber:'#F79009',red:'#D92D20',line:'#E4E7EC'};
function Btn({title,onPress,kind='primary',disabled=false}){return <TouchableOpacity disabled={disabled} onPress={onPress} style={[S.btn,kind==='secondary'&&S.secondary,disabled&&S.disabled]}><Text style={[S.btnText,kind==='secondary'&&{color:C.ink}]}>{title}</Text></TouchableOpacity>}
function Pill({text,color=C.primary}){return <View style={[S.pill,{backgroundColor:`${color}18`}]}><Text style={{color,fontWeight:'800',fontSize:12}}>{text}</Text></View>}
function Login({onLoggedIn}) {
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [orgs,setOrgs] = useState([]);
  const [serverAddress,setServerAddress] = useState('');
  const [serverStatus,setServerStatus] = useState('');
  const [serverBusy,setServerBusy] = useState(false);

  useEffect(() => {
    let active = true;
    loadServerBaseUrl().then(origin => {
      if (active && origin) setServerAddress(origin);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  const saveServer = async () => {
    setServerBusy(true);
    setError('');
    setServerStatus('');
    try {
      const origin = await setServerBaseUrl(serverAddress);
      setServerAddress(origin);
      setServerStatus(`Saved securely on this device: ${origin}`);
    } catch (e) {
      setError(e.message || 'SERVER_URL_SAVE_FAILED');
    } finally {
      setServerBusy(false);
    }
  };

  const useBuildDefault = async () => {
    setServerBusy(true);
    setError('');
    setServerStatus('');
    try {
      await clearServerBaseUrl();
      setServerAddress('');
      setServerStatus('Using the server address configured by the application build.');
    } catch (e) {
      setError(e.message || 'SERVER_URL_CLEAR_FAILED');
    } finally {
      setServerBusy(false);
    }
  };

  const submit = async organizationId => {
    setBusy(true);
    setError('');
    try {
      const out = await api.login(email,password,organizationId);
      setOrgs([]);
      const saved = await saveAuth(out);
      setLocalScope(`${saved.userId}:${saved.organizationId}`);
      await onLoggedIn(saved);
    } catch (e) {
      const choices = e?.data?.error?.details?.organizations || [];
      if (choices.length) setOrgs(choices);
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return <SafeAreaView style={S.safe}>
    <ScrollView contentContainerStyle={S.login} keyboardShouldPersistTaps="handled">
      <Text style={S.brand}>OpsCore</Text>
      <Text style={S.title}>Field Operations</Text>
      <Text style={S.sub}>المكتب والفريق الميداني في منظومة تشغيل واحدة.</Text>
      <View style={S.card}>
        <Text style={S.cardTitle}>Self-hosted server</Text>
        <Text style={S.body}>Enter an HTTPS server origin or scan/open an OpsCore server invitation link. The address is stored in the device secure store.</Text>
        <TextInput
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          placeholder="https://opscore.example.com or opscore://server/..."
          value={serverAddress}
          onChangeText={setServerAddress}
          style={S.input}
        />
        <Btn title={serverBusy ? 'Saving server…' : 'Save server address'} onPress={saveServer} disabled={serverBusy || !serverAddress.trim()} />
        <Btn title="Use build-configured server" kind="secondary" onPress={useBuildDefault} disabled={serverBusy} />
        {serverStatus ? <Text style={S.success}>{serverStatus}</Text> : null}
      </View>
      <TextInput autoCapitalize="none" keyboardType="email-address" placeholder="Email" value={email} onChangeText={setEmail} style={S.input}/>
      <TextInput secureTextEntry placeholder="Password" value={password} onChangeText={setPassword} style={S.input}/>
      {error ? <Text style={S.error}>{error}</Text> : null}
      <Btn title={busy ? 'Signing in…' : 'Sign in'} disabled={busy || !email || !password} onPress={() => submit(null)}/>
      {orgs.length ? <View style={{marginTop:12}}>
        <Text style={S.sub}>Choose organization</Text>
        {orgs.map(o => <Btn key={o.id} title={`${o.name} (${o.role})`} kind="secondary" disabled={busy} onPress={() => submit(o.id)}/>)}
      </View> : null}
    </ScrollView>
  </SafeAreaView>;
}
function Mission({mission,onOpen,refresh}){const stats=mission?.stats||{};const attention=mission?.attention||[];return <ScrollView contentContainerStyle={S.pad} refreshControl={<RefreshControl refreshing={false} onRefresh={refresh}/>}><Text style={S.h1}>Today's Mission</Text><Text style={S.sub}>{mission?.date||'—'} · {stats.total||0} appointments</Text><View style={S.grid}>{[['Total',stats.total||0],['Scheduled',stats.scheduled||0],['En route',stats.enRoute||0],['Completed',stats.completed||0]].map(x=><View style={S.metric} key={x[0]}><Text style={S.metricValue}>{String(x[1])}</Text><Text style={S.metricLabel}>{x[0]}</Text></View>)}</View>{attention.length?<View style={S.card}><Text style={S.cardTitle}>Attention now</Text>{attention.map(x=><TouchableOpacity key={x.appointmentId} onPress={()=>onOpen(x.workOrderId,{id:x.appointmentId,number:x.number,title:x.title,status:'scheduled',work_order_status:'open'})} style={S.attentionRow}><View style={{flex:1}}><Text style={S.cardTitle}>{x.number} · {x.title}</Text><Text style={S.sub}>{String(x.level).toUpperCase()} · {x.score} · {x.reason||'Operational attention required'}</Text></View><Pill text={x.action} color={x.level==='critical'?C.red:x.level==='high'?C.amber:C.primary}/></TouchableOpacity>)}</View>:null}{(mission?.appointments||[]).map(a=><TouchableOpacity key={a.id} style={S.card} onPress={()=>onOpen(a.work_order_id,a)}><View style={S.row}><View style={{flex:1}}><Text style={S.cardTitle}>{a.number} · {a.title}</Text><Text style={S.sub}>{a.customer_name||'—'} · {a.site_name||'—'}</Text><Text style={S.body}>{new Date(a.start_at).toLocaleTimeString()}–{new Date(a.end_at).toLocaleTimeString()}</Text></View><Pill text={a.status}/></View></TouchableOpacity>)}{!(mission?.appointments||[]).length&&<View style={S.card}><Text style={S.cardTitle}>No assigned appointments today</Text><Text style={S.body}>The office can assign work from the dispatch board.</Text></View>}</ScrollView>}
function WorkOrderDetail({item,onBack,onRefresh,appointment:initialAppointment}){const[detail,setDetail]=useState(item),[comment,setComment]=useState(''),[busy,setBusy]=useState(false),[photo,setPhoto]=useState(null),[evidenceRows,setEvidenceRows]=useState([]),[loc,setLoc]=useState(null),[appointment,setAppointment]=useState(initialAppointment),[pkg,setPkg]=useState(null),[syncing,setSyncing]=useState(false),[checklists,setChecklists]=useState([]),[safetyDone,setSafetyDone]=useState(false),[safetyAnswers,setSafetyAnswers]=useState({});const load=async()=>{try{const [wo,appts,p,sc]=await Promise.all([api.workOrder(item.id),api.appointments({}),api.completionPackage(item.id),api.safetyChecklists().catch(()=>[])]);setDetail(wo);setPkg(p);setChecklists(sc||[]);setSafetyDone(Boolean(p?.safety?.length));setEvidenceRows(await evidenceList(item.id));if(!appointment)setAppointment((appts||[]).find(a=>a.work_order_id===item.id&&['scheduled','confirmed','en_route'].includes(a.status))||null)}catch(e){Alert.alert('Load failed',e.message)}};useEffect(()=>{load()},[]);const queue=async(operation,payload,entityId=item.id)=>{await enqueue({clientEventId:clientEventId(),operation,entityId,payload,createdAt:new Date().toISOString()});setSyncing(true);try{const out=await flushQueue();return out}finally{setSyncing(false)}};const onMyWay=async()=>{if(!appointment)return Alert.alert('No appointment','This job has no appointment for you.');try{await api.onMyWay(appointment.id);await load();onRefresh?.();}catch(e){if(e.status>=500||!e.status){try{await queue('appointment_on_my_way',{},appointment.id);Alert.alert('Queued','The action was saved locally.')}catch(qe){Alert.alert('Queue failed',qe.message)}}else Alert.alert('Failed',e.message)}};const checkin=async()=>{const p=await Location.requestForegroundPermissionsAsync();if(p.status!=='granted')return Alert.alert('Location required','Allow location to check in.');const l=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});setLoc(l);if(!appointment)return Alert.alert('No appointment','The job must be assigned to you first.');try{await queue('appointment_checkin',{appointmentId:appointment.id,latitude:l.coords.latitude,longitude:l.coords.longitude,accuracyMeters:l.coords.accuracy??null},appointment.id);await load();onRefresh?.();}catch(e){Alert.alert('Saved locally','Sync will retry when the connection returns.')}};const update=async(status)=>{if(status==='completed'&&checklists.length&&!safetyDone)return Alert.alert('Safety checklist','Complete the configured safety checklist before completing this work order.');setBusy(true);try{if(status==='completed'){try{const digest=await sha256Hex(JSON.stringify(detail));const challenge=await api.signoffChallenge(item.id,digest);const gate=await requireOsLocalBiometricGate({challengeId:challenge.challengeId,challenge:challenge.challenge,documentSha256:digest});await api.signoffAssuranceComplete(item.id,gate)}catch(e){return Alert.alert('Secure confirmation required',e.message||'The device could not complete the server-bound local authentication gate.')}}await api.transition(item.id,status);await load();onRefresh?.()}catch(e){try{await queue('status_update',{status})}catch{} }finally{setBusy(false)}};const takePhoto=async()=>{const p=await ImagePicker.requestCameraPermissionsAsync();if(p.status!=='granted')return Alert.alert('Camera required','Allow camera to capture evidence.');const r=await ImagePicker.launchCameraAsync({base64:true,quality:.65,mediaTypes:['images']});if(r.canceled)return;const x=r.assets[0];setPhoto({uri:x.uri});const fileName=`field-${Date.now()}.jpg`;const localId=clientEventId();try{await evidenceEnqueue({id:localId,workOrderId:item.id,fileName,mediaType:'image/jpeg',contentBase64:x.base64});try{await flushQueue()}catch{}await load();const saved=(await evidenceList(item.id)).find(row=>row.id===localId);if(saved?.status==='committed'){Alert.alert('Evidence','Uploaded and integrity-checked (status: committed).')}else if(saved?.status==='failed'){Alert.alert('Evidence upload blocked',saved.last_error||'The server rejected this evidence. Retry is available from this work order.')}else{Alert.alert('Evidence queued','Evidence is encrypted in local storage and will retry when the connection is available.')}}catch(le){Alert.alert('Evidence not saved',le.message)}};const addComment=async()=>{if(!comment.trim())return;try{await api.addComment(item.id,comment.trim())}catch{try{await queue('comment',{body:comment.trim()})}catch{}}setComment('');await load()};const acknowledgeSelectedSafety=async()=>{if(!checklists.length)return;const c=checklists[0];const missing=c.items.filter(x=>x.required&&safetyAnswers[x.id]===undefined);if(missing.length)return Alert.alert('Safety','Confirm every required item before continuing.');try{const answers=c.items.map(x=>({itemId:x.id,value:safetyAnswers[x.id]===true}));await api.acknowledgeSafety({checklistId:c.id,workOrderId:item.id,answers});setSafetyDone(true);await load();Alert.alert('Safety','Safety checklist acknowledged.')}catch(e){Alert.alert('Safety blocked',e.message)}};return <ScrollView contentContainerStyle={S.pad}><Btn title="← Back" kind="secondary" onPress={onBack}/><View style={S.card}><Text style={S.h1}>{detail.number}</Text><Text style={S.cardTitle}>{detail.title}</Text><Text style={S.body}>{detail.description||'No description'}</Text>{appointment?<Text style={S.sub}>Appointment · {appointment.status}</Text>:<Text style={S.error}>No appointment assigned.</Text>}<View style={S.row}><Pill text={detail.status}/><Pill text={detail.priority} color={detail.priority==='urgent'?C.red:C.primary}/></View></View><View style={S.card}><Text style={S.cardTitle}>Safety</Text><Text style={S.body}>{checklists.length?`${checklists[0].name} · ${safetyDone?'Acknowledged':'Required before completion'}`:'No active safety checklist configured by this organization.'}</Text>{checklists.length&&!safetyDone?(<View style={{marginTop:8}}>{checklists[0].items.map(x=><TouchableOpacity key={x.id} onPress={()=>setSafetyAnswers(a=>({...a,[x.id]:a[x.id]===true?false:true}))} style={[S.safetyItem,safetyAnswers[x.id]===true&&S.safetyItemDone]}><Text style={{fontWeight:'800'}}>{safetyAnswers[x.id]===true?'✓':'○'} {x.label}{x.required?' *':''}</Text></TouchableOpacity>)}<Btn title="Submit safety checklist" kind="secondary" onPress={acknowledgeSelectedSafety}/></View>):null}</View><View style={S.card}><Text style={S.cardTitle}>Field mission</Text><Text style={S.body}>Navigate with the device map app; OpsCore remains the operational source of truth.</Text><Btn title="Navigate" kind="secondary" onPress={async()=>{const lat=detail.site_latitude,lon=detail.site_longitude;if(lat==null||lon==null)return Alert.alert('Location unavailable','This site has no coordinates.');const url=`geo:${lat},${lon}?q=${lat},${lon}`;try{await Linking.openURL(url)}catch{await Linking.openURL(`https://maps.google.com/?q=${lat},${lon}`)}}}/><View style={S.rowWrap}><Btn title="On my way" onPress={onMyWay} disabled={busy||!appointment}/><Btn title="GPS check-in" kind="secondary" onPress={checkin} disabled={!appointment}/><Btn title="Evidence" kind="secondary" onPress={takePhoto}/><Btn title="In progress" kind="secondary" onPress={()=>update('in_progress')} disabled={busy}/><Btn title="Completed" onPress={()=>update('completed')} disabled={busy}/></View>{syncing?<Text style={S.sub}>Syncing…</Text>:null}{loc?<Text style={S.success}>GPS captured: {loc.coords.latitude.toFixed(6)}, {loc.coords.longitude.toFixed(6)}</Text>:null}{photo?<Image source={{uri:photo.uri}} style={S.photo}/>:null}{evidenceRows?.length?<View style={{marginTop:10,gap:8}}>{evidenceRows.map(r=><View key={r.id} style={S.row}><View style={{flex:1}}><Text style={S.sub}>{r.file_name} · {r.status}</Text>{r.last_error?<Text style={S.error}>{r.last_error}</Text>:null}</View>{r.status==='failed'?<Btn title="Retry upload" kind="secondary" onPress={async()=>{try{await evidenceSetStatus(r.id,'queued');await flushQueue();await load()}catch(e){Alert.alert('Retry failed',e.message)}}}/>:null}</View>)}</View>:null}</View><View style={S.card}><Text style={S.cardTitle}>Completion package</Text><Text style={S.body}>Evidence {pkg?.attachments?.length||0} · Parts {pkg?.parts?.length||0} · Sign-offs {pkg?.signoffs?.length||0}</Text><Text style={S.body}>Audit events {pkg?.audit?.length||0}</Text></View><View style={S.card}><Text style={S.cardTitle}>Field note</Text><TextInput multiline placeholder="What happened on site?" value={comment} onChangeText={setComment} style={[S.input,{height:90}]}/><Btn title="Add note" onPress={addComment}/></View></ScrollView>}
function SyncCenter({online}){
  const[rows,setRows]=useState([]),[failed,setFailed]=useState([]),[busy,setBusy]=useState(false);
  const load=async()=>{setRows(await pendingAll());setFailed(await failedEvents())};
  useEffect(()=>{load();const t=setInterval(load,3000);return()=>clearInterval(t)},[]);
  const retry=async(id)=>{setBusy(true);try{await retryFailed(id);await flushQueue();await load()}catch(e){Alert.alert('Retry failed',e.message)}finally{setBusy(false)}};
  return <ScrollView contentContainerStyle={S.pad}>
    <Text style={S.h1}>Sync Center</Text>
    <Text style={S.sub}>{online?'Online':'Offline'} · {rows.length} pending · {failed.length} failed</Text>
    {rows.map(r=><View style={S.card} key={r.client_event_id}><View style={S.row}><View style={{flex:1}}><Text style={S.cardTitle}>{r.operation}</Text><Text style={S.sub}>{r.client_event_id}</Text></View><Pill text={r.last_error?'Retrying':'Pending'} color={r.last_error?C.red:C.amber}/></View>{r.last_error?<Text style={S.error}>{r.last_error}</Text>:null}</View>)}
    {failed.map(r=><View style={S.card} key={`failed-${r.client_event_id}`}><View style={S.row}><View style={{flex:1}}><Text style={S.cardTitle}>{r.operation} · Failed</Text><Text style={S.sub}>{r.client_event_id}</Text></View><Pill text="Blocked" color={C.red}/></View><Text style={S.error}>{r.last_error}</Text><Btn title={busy?'Working…':'Retry this event'} kind="secondary" disabled={busy||!online} onPress={()=>retry(r.client_event_id)}/></View>)}
    {!rows.length&&!failed.length&&<View style={S.card}><Text style={S.cardTitle}>All changes synchronized</Text><Text style={S.body}>No local operations are waiting for the server and no failed events are quarantined.</Text></View>}
  </ScrollView>
}

export default function App(){const[auth,setAuth]=useState(null),[me,setMe]=useState(null),[mission,setMission]=useState(null),[screen,setScreen]=useState('mission'),[selected,setSelected]=useState(null),[selectedAppt,setSelectedAppt]=useState(null),[online,setOnline]=useState(true);const load=async()=>{try{const m=await api.me();const contract=await api.contract();if(!contract.compatibility?.compatible||contract.schemaVersion!=='opscore.client-contract.v1'||contract.fieldTodayVersion!=='opscore.field-today.v1'||contract.syncVersion!=='opscore.sync.v1')throw new Error('CLIENT_CONTRACT_MISMATCH');setMe(m);const d=await api.fieldToday();if(d.contractVersion!=='opscore.client-contract.v1'||d.schemaVersion!=='opscore.field-today.v1')throw new Error('FIELD_CONTRACT_MISMATCH');setMission(d);await saveMissionCache(d);setOnline(true)}catch(e){if(e.message==='CLIENT_CONTRACT_MISMATCH'||e.message==='FIELD_CONTRACT_MISMATCH'||e.status===401||e.status===403)throw e;let cached=null;try{cached=await getMissionCache()}catch{Alert.alert('Offline cache unavailable','The local mission cache could not be authenticated and will not be displayed. Reconnect to refresh it.')}if(cached)setMission(cached);setOnline(false)}};useEffect(() => {
  let mounted = true;
  let networkSub = null;
  let linkSub = null;

  const receiveServerInvite = async url => {
    if (typeof url !== 'string' || !url.startsWith('opscore://')) return;
    try {
      const origin = parseServerInviteLink(url);
      const existingAuth = await loadAuth();
      let remoteRevoked = !existingAuth;
      if (existingAuth) {
        try { await api.logout(); remoteRevoked = true; } catch {}
      }
      const cleared = await clearAuth();
      if (!cleared) {
        if (existingAuth) setLocalScope(`${existingAuth.userId}:${existingAuth.organizationId}`);
        throw new Error('SERVER_CHANGE_AUTH_CLEAR_NOT_CONFIRMED');
      }
      await setServerBaseUrl(origin);
      if (mounted) {
        setAuth(null);
        setMe(null);
        setMission(null);
        setSelected(null);
        setSelectedAppt(null);
        setScreen('mission');
      }
      Alert.alert('Server configured', `${origin} is saved securely on this device. Sign in again to connect to this server.${existingAuth && !remoteRevoked ? ' The previous server did not confirm session revocation; revoke that session from its security console.' : ''}`);
    } catch (e) {
      if (mounted) Alert.alert('Server invitation rejected', e.message || 'SERVER_INVITE_INVALID');
    }
  };

  const onNetwork = async s => {
    if (!mounted) return;
    const ok = Boolean(s.isConnected && s.isInternetReachable !== false);
    setOnline(ok);
    if (ok) {
      try {
        await flushQueue();
        await load();
      } catch (e) {
        if (e.status === 401 || e.status === 403) {
          await clearAuth();
          setAuth(null);
          setMe(null);
        }
      }
    }
  };

  (async () => {
    try {
      await initDb();
      if (!mounted) return;
      await loadServerBaseUrl();
      try {
        const initialUrl = await Linking.getInitialURL();
        if (initialUrl) await receiveServerInvite(initialUrl);
      } catch (e) {
        if (mounted) Alert.alert('Server invitation unavailable', e.message || 'SERVER_INVITE_READ_FAILED');
      }
      const a = await loadAuth();
      if (a) {
        setLocalScope(`${a.userId}:${a.organizationId}`);
        setAuth(a);
        setMe({user:a.user,organization:a.organization,role:a.role});
        try {
          await load();
        } catch (e) {
          if (e.status === 401 || e.status === 403) {
            await clearAuth();
            if (mounted) {
              setAuth(null);
              setMe(null);
            }
          } else if (e.message === 'CLIENT_CONTRACT_MISMATCH' || e.message === 'FIELD_CONTRACT_MISMATCH') {
            Alert.alert('Client update required', e.message);
          }
        }
      }
      networkSub = Network.addNetworkStateListener(onNetwork);
      linkSub = Linking.addEventListener('url', event => {
        void receiveServerInvite(event?.url);
      });
    } catch (e) {
      if (mounted) Alert.alert('Local storage unavailable', e.message || 'The mobile database could not be initialized.');
    }
  })();

  return () => {
    mounted = false;
    networkSub?.remove();
    linkSub?.remove();
  };
},[]);
if(!auth||!me)return <Login onLoggedIn={async a=>{setAuth(a);setMe({user:a.user,organization:a.organization,role:a.role});await load()}}/>;return <SafeAreaView style={S.safe}><View style={S.header}><View><Text style={S.brandSmall}>OpsCore Field</Text><Text style={S.headerOrg}>{me.organization.name}</Text></View><View style={S.row}><View style={[S.dot,{backgroundColor:online?C.green:C.red}]}/><Text style={S.sub}>{online?'Online':'Offline'}</Text></View></View><View style={{flex:1}}>{selected?<WorkOrderDetail item={selected} appointment={selectedAppt} onBack={()=>setSelected(null)} onRefresh={load}/>:screen==='mission'?<Mission mission={mission} refresh={load} onOpen={(id,a)=>{const x=(mission?.appointments||[]).find(w=>w.id===a.id);setSelected(x?{id:x.work_order_id,number:x.number,title:x.title,status:x.work_order_status||'open',priority:'normal'}:{id,number:a.number,title:a.title,status:a.work_order_status||'open',priority:'normal'});setSelectedAppt(a)}}/>:<SyncCenter online={online}/>}</View><View style={S.nav}><TouchableOpacity style={S.navItem} onPress={()=>setScreen('mission')}><Text style={[S.navText,screen==='mission'&&{color:C.primary,fontWeight:'900'}]}>Mission</Text></TouchableOpacity><TouchableOpacity style={S.navItem} onPress={()=>setScreen('sync')}><Text style={[S.navText,screen==='sync'&&{color:C.primary,fontWeight:'900'}]}>Sync</Text></TouchableOpacity><TouchableOpacity style={S.navItem} onPress={async()=>{let remoteRevoked=false;try{await api.logout();remoteRevoked=true}catch{}finally{const localCleared=await clearAuth();setAuth(null);setMe(null);setMission(null);setSelected(null);setSelectedAppt(null);if(!localCleared)Alert.alert('Credential removal not confirmed','The operating system secure store did not confirm local credential deletion. Reopen the app only after verifying device storage access.');else if(!remoteRevoked)Alert.alert('Signed out locally','Server-side token revocation could not be confirmed. Revoke the session from the account/security console when connectivity returns.')}}}><Text style={S.navText}>Sign out</Text></TouchableOpacity></View></SafeAreaView>}
const S=StyleSheet.create({safe:{flex:1,backgroundColor:C.bg},login:{flex:1,justifyContent:'center',padding:24},brand:{fontSize:42,fontWeight:'900',color:C.primary},brandSmall:{fontSize:18,fontWeight:'900',color:C.primary},title:{fontSize:28,fontWeight:'800',color:C.ink,marginTop:8},h1:{fontSize:25,fontWeight:'800',color:C.ink,marginBottom:4},sub:{color:C.muted,fontSize:13},body:{color:C.ink,lineHeight:21,marginTop:8},input:{backgroundColor:C.card,borderWidth:1,borderColor:C.line,borderRadius:12,padding:14,marginTop:12,color:C.ink},btn:{backgroundColor:C.primary,borderRadius:12,paddingVertical:13,paddingHorizontal:16,marginTop:10,alignItems:'center'},secondary:{backgroundColor:C.card,borderWidth:1,borderColor:C.line},disabled:{opacity:.45},btnText:{color:'#fff',fontWeight:'800'},error:{color:C.red,marginTop:10},success:{color:C.green,fontWeight:'700',marginTop:10},pad:{padding:16,paddingBottom:28},card:{backgroundColor:C.card,borderRadius:16,padding:16,marginBottom:12,borderWidth:1,borderColor:C.line},cardTitle:{fontSize:17,fontWeight:'800',color:C.ink},grid:{flexDirection:'row',flexWrap:'wrap',gap:10,marginVertical:14},metric:{width:'47%',backgroundColor:C.card,borderRadius:16,padding:16,borderWidth:1,borderColor:C.line},metricValue:{fontSize:25,fontWeight:'900',color:C.ink},metricLabel:{fontSize:12,color:C.muted,marginTop:4},row:{flexDirection:'row',alignItems:'center',gap:8,marginTop:10},rowWrap:{flexDirection:'row',flexWrap:'wrap',gap:8},attentionRow:{flexDirection:'row',alignItems:'center',gap:10,paddingTop:10,borderTopWidth:1,borderTopColor:C.line},pill:{borderRadius:999,paddingHorizontal:10,paddingVertical:6},header:{padding:16,flexDirection:'row',justifyContent:'space-between',alignItems:'center',backgroundColor:C.card,borderBottomWidth:1,borderBottomColor:C.line},headerOrg:{fontSize:12,color:C.muted,marginTop:2},dot:{width:8,height:8,borderRadius:8},nav:{height:68,flexDirection:'row',backgroundColor:C.card,borderTopWidth:1,borderTopColor:C.line},navItem:{flex:1,alignItems:'center',justifyContent:'center'},navText:{color:C.muted},photo:{width:'100%',height:240,borderRadius:12,marginTop:12},safetyItem:{padding:12,borderWidth:1,borderColor:C.line,borderRadius:10,marginTop:8,backgroundColor:C.card},safetyItemDone:{borderColor:C.green,backgroundColor:`${C.green}12`}});
