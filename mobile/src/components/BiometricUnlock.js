import React, { useEffect, useState } from 'react';
import * as LocalAuthentication from 'expo-local-authentication';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { unlockAuth } from '../auth';
const T={bg:'#04060F',panel:'#0B1324',text:'#F0F6FC',muted:'#8B949E',cyan:'#4DE2FF',green:'#4DFFA6',line:'#26334A',danger:'#FF6B8A'};
export default function BiometricUnlock({onUnlock,onUsePassword}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [methodLabel,setMethodLabel]=useState('Unlock with device biometrics');
  useEffect(()=>{let active=true;(async()=>{try{const [hardware,enrolled,types]=await Promise.all([LocalAuthentication.hasHardwareAsync(),LocalAuthentication.isEnrolledAsync(),LocalAuthentication.supportedAuthenticationTypesAsync()]);if(!active)return;if(!hardware||!enrolled){setError('No enrolled biometrics are available. Use password sign-in or enroll a fingerprint/Face ID in device settings.');return;}if(types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT))setMethodLabel('Unlock with fingerprint');else if(types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION))setMethodLabel('Unlock with Face ID');}catch{if(active)setError('Biometric capability could not be verified on this device.');}})();return()=>{active=false;};},[]);
  const unlock=async()=>{
    setBusy(true);setError('');
    try{const auth=await unlockAuth();await onUnlock(auth);}
    catch(e){
      const message=e?.message||'BIOMETRIC_UNLOCK_FAILED';
      setError(message==='BIOMETRIC_UNLOCK_CANCELLED'?'Authentication was cancelled. Try again when ready.':
        message==='BIOMETRIC_CREDENTIAL_INVALIDATED'?'Your device biometric profile changed. Sign in with your password to enroll this device again.':
        message==='BIOMETRIC_SESSION_NOT_FOUND'?'No protected session is available. Sign in with your password.':
        'The device could not unlock the saved session. Your stored data has been preserved; use password sign-in to recover access.');
    }finally{setBusy(false);}
  };
  return <View style={S.screen}><View pointerEvents="none" style={S.glow}/><View style={S.card}>
    <Image source={require('../../assets/icon.png')} style={S.logo}/>
    <Text style={S.kicker}>OPSCORE · TRUSTED DEVICE</Text><Text style={S.title}>Welcome back.</Text>
    <Text style={S.copy}>Unlock your protected session with your device fingerprint or Face ID. Your password is not stored in the app.</Text>
    <View style={S.bioMark}><Text style={S.bioGlyph}>◉</Text><View style={S.bioDot}/></View>
    {error?<Text accessibilityRole="alert" style={S.error}>{error}</Text>:null}
    <TouchableOpacity disabled={busy} onPress={unlock} style={S.button} accessibilityRole="button">
      {busy?<ActivityIndicator color="#04101C"/>:<><Text style={S.buttonText}>{methodLabel}</Text><Text style={S.arrow}>↗</Text></>}
    </TouchableOpacity>
    <TouchableOpacity disabled={busy} onPress={onUsePassword} style={S.secondary} accessibilityRole="button"><Text style={S.secondaryText}>Use email and password instead</Text></TouchableOpacity>
    <Text style={S.foot}>Biometric keys are protected by the operating system secure store. Changing enrolled biometrics requires signing in again.</Text>
  </View></View>;
}
const S=StyleSheet.create({
 screen:{flex:1,backgroundColor:T.bg,alignItems:'center',justifyContent:'center',padding:24,overflow:'hidden'},
 glow:{position:'absolute',width:400,height:400,borderRadius:220,backgroundColor:'rgba(77,226,255,.08)',top:-180,right:-180},
 card:{width:'100%',maxWidth:500,backgroundColor:T.panel,borderWidth:1,borderColor:T.line,borderRadius:25,padding:25,alignItems:'center'},
 logo:{width:76,height:76,borderRadius:20,marginBottom:19},kicker:{color:T.cyan,fontSize:9,fontWeight:'900',letterSpacing:2},
 title:{color:T.text,fontSize:30,fontWeight:'900',marginTop:12},copy:{color:T.muted,fontSize:13,lineHeight:21,textAlign:'center',marginTop:9},
 bioMark:{width:92,height:92,borderRadius:46,borderWidth:1,borderColor:'rgba(77,226,255,.32)',backgroundColor:'rgba(77,226,255,.07)',alignItems:'center',justifyContent:'center',marginTop:28,marginBottom:12},
 bioGlyph:{color:T.cyan,fontSize:45},bioDot:{position:'absolute',width:9,height:9,borderRadius:5,backgroundColor:T.green,top:17,right:18},
 error:{color:T.danger,fontSize:11,lineHeight:17,textAlign:'center',marginTop:10},
 button:{minHeight:48,minWidth:48,height:54,width:'100%',backgroundColor:T.cyan,borderRadius:14,marginTop:18,alignItems:'center',justifyContent:'space-between',paddingHorizontal:16,flexDirection:'row'},
 buttonText:{color:'#04101C',fontWeight:'900',fontSize:13},arrow:{color:'#04101C',fontSize:20,fontWeight:'900'},
 secondary:{minHeight:48,minWidth:48,padding:13,marginTop:9,justifyContent:'center'},secondaryText:{color:T.muted,fontSize:11,fontWeight:'800'},
 foot:{color:'#697990',fontSize:9,lineHeight:15,textAlign:'center',marginTop:12}
});
