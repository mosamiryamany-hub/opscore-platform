import React, {useCallback, useEffect, useState} from 'react';
import {RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import {api} from '../api';

const T={bg:'#04060F',panel:'#0B1324',text:'#F0F6FC',muted:'#8B949E',cyan:'#4DE2FF',green:'#4DFFA6',amber:'#FFD166',line:'#26334A',danger:'#FF6B8A'};

function stamp(value){
  if(!value)return 'TIME NOT AVAILABLE';
  const date=new Date(value);
  return Number.isNaN(date.getTime())?'TIME NOT AVAILABLE':date.toLocaleString();
}

export default function NotificationsCenter({onBack}){
  const [items,setItems]=useState([]);
  const [loading,setLoading]=useState(true);
  const [refreshing,setRefreshing]=useState(false);
  const [busyId,setBusyId]=useState('');
  const [error,setError]=useState('');

  const load=useCallback(async()=>{
    setError('');
    try{
      const result=await api.notifications();
      setItems(Array.isArray(result)?result:[]);
    }catch(e){
      setError(e?.message||'Notifications could not be loaded.');
    }finally{
      setLoading(false);
      setRefreshing(false);
    }
  },[]);

  useEffect(()=>{load();},[load]);

  const refresh=useCallback(()=>{setRefreshing(true);load();},[load]);

  const markRead=async id=>{
    if(!id||busyId)return;
    setBusyId(id);
    try{
      await api.markNotificationRead(id);
      setItems(current=>current.map(item=>item.id===id?{...item,status:'read',read_at:new Date().toISOString()}:item));
    }catch(e){
      setError(e?.message||'This notification could not be marked as read.');
    }finally{
      setBusyId('');
    }
  };

  const unread=items.filter(item=>item.status!=='read').length;

  return <ScrollView style={S.root} contentContainerStyle={S.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={T.cyan}/>}>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to command dashboard" onPress={onBack} style={S.back}><Text style={S.backText}>←  COMMAND</Text></TouchableOpacity>
    <View style={S.hero}>
      <Text style={S.kicker}>PERSONAL OPERATIONS FEED</Text>
      <Text style={S.title}>Notifications</Text>
      <Text style={S.copy}>Messages issued to your signed-in account inside the active organization.</Text>
      <View style={S.countRow}><Text style={S.count}>{items.length} TOTAL</Text><Text style={S.unread}>{unread} UNREAD</Text></View>
    </View>
    {error?<View accessibilityRole="alert" style={S.error}><Text style={S.errorText}>{error}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Retry notification load" onPress={load} style={S.retry}><Text style={S.retryText}>RETRY</Text></TouchableOpacity></View>:null}
    {loading?<View style={S.empty}><Text style={S.emptyTitle}>Loading notifications…</Text></View>:items.length?items.map(item=>{
      const isRead=item.status==='read';
      return <View key={item.id} style={[S.card,isRead&&S.readCard]}>
        <View style={S.cardTop}><Text style={S.channel}>{String(item.channel||'IN_APP').replace(/_/g,' ').toUpperCase()}</Text><Text style={[S.status,isRead&&S.readStatus]}>{isRead?'READ':String(item.status||'NEW').toUpperCase()}</Text></View>
        <Text style={S.itemTitle}>{item.title||'Operational notification'}</Text>
        <Text style={S.body}>{item.body||'No message content.'}</Text>
        <View style={S.footer}><Text style={S.time}>{stamp(item.created_at)}</Text>{!isRead?<TouchableOpacity accessibilityRole="button" accessibilityLabel={'Mark notification as read: '+(item.title||'notification')} accessibilityState={{disabled:Boolean(busyId)}} disabled={Boolean(busyId)} onPress={()=>markRead(item.id)} style={[S.readButton,busyId===item.id&&S.disabled]}><Text style={S.readButtonText}>{busyId===item.id?'SAVING…':'MARK READ'}</Text></TouchableOpacity>:null}</View>
      </View>;
    }):<View style={S.empty}><Text style={S.emptyTitle}>You are all caught up</Text><Text style={S.emptyCopy}>No in-app notifications are currently assigned to this account.</Text></View>}
  </ScrollView>;
}

const S=StyleSheet.create({
  root:{flex:1,backgroundColor:T.bg},
  content:{padding:16,paddingBottom:36,gap:12},
  back:{minWidth:48,minHeight:48,alignSelf:'flex-start',justifyContent:'center',paddingHorizontal:10},
  backText:{color:T.cyan,fontSize:10,fontWeight:'900',letterSpacing:1},
  hero:{backgroundColor:T.panel,borderWidth:1,borderColor:T.line,borderRadius:18,padding:18,gap:8},
  kicker:{color:T.cyan,fontSize:9,fontWeight:'900',letterSpacing:1.3},
  title:{color:T.text,fontSize:28,fontWeight:'900'},
  copy:{color:T.muted,fontSize:12,lineHeight:19},
  countRow:{flexDirection:'row',gap:8,marginTop:8},
  count:{color:T.text,fontSize:9,fontWeight:'900',letterSpacing:1},
  unread:{color:T.amber,fontSize:9,fontWeight:'900',letterSpacing:1},
  card:{backgroundColor:T.panel,borderWidth:1,borderColor:T.line,borderRadius:15,padding:15,gap:8},
  readCard:{opacity:0.78},
  cardTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
  channel:{color:T.cyan,fontSize:8,fontWeight:'900',letterSpacing:1},
  status:{color:T.amber,fontSize:8,fontWeight:'900',letterSpacing:1},
  readStatus:{color:T.green},
  itemTitle:{color:T.text,fontSize:15,fontWeight:'900'},
  body:{color:'#C0CCDB',fontSize:12,lineHeight:19},
  footer:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8,marginTop:6,flexWrap:'wrap'},
  time:{color:T.muted,fontSize:9,flex:1},
  readButton:{minWidth:48,minHeight:48,paddingHorizontal:13,alignItems:'center',justifyContent:'center',borderRadius:10,backgroundColor:'rgba(77,226,255,.10)',borderWidth:1,borderColor:'rgba(77,226,255,.35)'},
  readButtonText:{color:T.cyan,fontSize:9,fontWeight:'900',letterSpacing:.7},
  disabled:{opacity:.55},
  empty:{padding:24,alignItems:'center',backgroundColor:T.panel,borderRadius:15,borderWidth:1,borderColor:T.line,gap:8},
  emptyTitle:{color:T.text,fontSize:14,fontWeight:'900'},
  emptyCopy:{color:T.muted,fontSize:11,textAlign:'center',lineHeight:17},
  error:{padding:14,borderRadius:12,backgroundColor:'rgba(255,107,138,.1)',borderWidth:1,borderColor:'rgba(255,107,138,.4)',gap:8},
  errorText:{color:T.danger,fontSize:11},
  retry:{minHeight:48,minWidth:48,alignSelf:'flex-end',justifyContent:'center',alignItems:'center',paddingHorizontal:12},
  retryText:{color:T.cyan,fontSize:9,fontWeight:'900'}
});
