import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView,
  StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';
import { api, loadServerBaseUrl, setServerBaseUrl } from '../api';
import { saveAuth } from '../auth';

const T = {
  bg: '#04060F', panel: '#0B1324', panel2: '#111C31', text: '#F0F6FC',
  muted: '#8B949E', cyan: '#4DE2FF', violet: '#9B7BFF', green: '#4DFFA6',
  line: '#26334A', danger: '#FF6B8A'
};
export default function LoginGate({ onLoggedIn }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [serverUrl, setServerUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [organizations, setOrganizations] = useState([]);
  const [showSignup, setShowSignup] = useState(false);
  const [inviteToken, setInviteToken] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirm, setSignupConfirm] = useState('');

  useEffect(() => {
    loadServerBaseUrl().then(setServerUrl).catch(() => {});
  }, []);
  const submit = async (organizationId = null) => {
    setBusy(true);
    setError('');
    try {
      if (serverUrl.trim()) {
        const origin = await setServerBaseUrl(serverUrl.trim());
        setServerUrl(origin);
      }
      const result = await api.login(email.trim(), password, organizationId);
      const saved = await saveAuth(result);
      setOrganizations([]);
      await onLoggedIn(saved);
    } catch (e) {
      const code = e?.code || e?.data?.error?.code || e?.message || '';
      const choices = e?.data?.error?.details?.organizations
        || e?.details?.organizations
        || [];
      if (choices.length) {
        setOrganizations(choices);
        setError('Select your organization below to complete sign-in.');
        return;
      }
      if (code === 'MULTIPLE_ORGANIZATIONS' || String(e?.message || '').includes('MULTIPLE_ORGANIZATIONS')) {
        setError('Select your organization below to complete sign-in.');
        return;
      }
      setError(e.message || 'Sign-in failed. Verify the server, email and password.');
    } finally { setBusy(false); }
  };

  const submitSignup = async () => {
    if (signupPassword.length < 12) return setError('Password must be at least 12 characters.');
    if (signupPassword !== signupConfirm) return setError('Passwords do not match.');
    setBusy(true); setError('');
    try {
      await api.acceptInvitation(inviteToken.trim(), signupPassword, displayName.trim());
      setShowSignup(false); setInviteToken(''); setDisplayName(''); setSignupPassword(''); setSignupConfirm('');
      setError('Account created. Sign in with the email linked to your invitation.');
    } catch (e) {
      setError(e.message === 'INVITATION_INVALID' ? 'The invitation is invalid or expired.' : (e.message || 'Account creation failed.'));
    } finally { setBusy(false); }
  };

  if (showSignup) return (
    <KeyboardAvoidingView style={S.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={S.scroll} keyboardShouldPersistTaps="handled">
        <View style={S.topline}><View><Text style={S.kicker}>IDENTITY ENROLLMENT</Text><Text style={S.formTitle}>Create account</Text></View><TouchableOpacity accessibilityRole="button" accessibilityLabel="Close account creation" onPress={() => { setShowSignup(false); setError(''); }} style={S.closeButton}><Text style={S.closeText}>×</Text></TouchableOpacity></View>
        <View style={S.formCard}>
          <Text style={S.copy}>Use an organization invitation to create your account. Owner accounts are provisioned administratively.</Text>
          <Text style={S.fieldLabel}>INVITATION TOKEN</Text>
          <TextInput autoCapitalize="none" autoCorrect={false} placeholder="Paste invitation token" placeholderTextColor="#65748B" value={inviteToken} onChangeText={setInviteToken} style={S.input}/>
          <Text style={[S.fieldLabel,{marginTop:15}]}>DISPLAY NAME</Text>
          <TextInput placeholder="Your name" placeholderTextColor="#65748B" value={displayName} onChangeText={setDisplayName} style={S.input}/>
          <Text style={[S.fieldLabel,{marginTop:15}]}>PASSWORD</Text>
          <TextInput secureTextEntry placeholder="At least 12 characters" placeholderTextColor="#65748B" value={signupPassword} onChangeText={setSignupPassword} style={S.input}/>
          <Text style={[S.fieldLabel,{marginTop:15}]}>CONFIRM PASSWORD</Text>
          <TextInput secureTextEntry placeholder="Repeat password" placeholderTextColor="#65748B" value={signupConfirm} onChangeText={setSignupConfirm} style={S.input}/>
          {error ? <Text accessibilityRole="alert" style={S.error}>{error}</Text> : null}
          <TouchableOpacity disabled={busy || !inviteToken.trim() || !displayName.trim() || !signupPassword || !signupConfirm} style={[S.submit,busy&&{opacity:.65}]} onPress={submitSignup} accessibilityRole="button"><Text style={S.submitText}>{busy ? 'Creating account…' : 'Create account'}</Text><Text style={S.submitArrow}>↗</Text></TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back to sign in" disabled={busy} style={S.backLink} onPress={() => { setShowSignup(false); setError(''); }}><Text style={S.backLinkText}>Back to sign in</Text></TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );

  return (
    <KeyboardAvoidingView style={S.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View pointerEvents="none" style={S.auraCyan} />
      <View pointerEvents="none" style={S.auraViolet} />
      <ScrollView contentContainerStyle={S.scroll} keyboardShouldPersistTaps="handled">
        <View style={S.topline}>
          <View style={S.brandLine}>
            <Image source={require('../../assets/icon.png')} style={S.logo} />
            <View><Text style={S.brand}>OPSCORE</Text><Text style={S.brandMeta}>FIELD OPERATIONS FABRIC</Text></View>
          </View>
          <View style={S.secureBadge}><View style={S.secureDot}/><Text style={S.secureText}>SECURE ACCESS</Text></View>
        </View>
        <>
            <View style={S.hero}>
              <Text style={S.kicker}>YOUR NETWORK. YOUR OPERATIONS.</Text>
              <Text style={S.title}>One secure gateway to every field mission.</Text>
              <Text style={S.copy}>Connect to your organization, authenticate your identity, and enter the live operational fabric.</Text>
              <View style={S.signalRail}><View style={S.signalSegmentActive}/><View style={S.signalSegment}/><View style={S.signalSegment}/><Text style={S.signalLabel}>IDENTITY GATE · 01 / 03</Text></View>
            </View>
            <View style={S.formCard}>
              <View style={S.formHeader}><View><Text style={S.kicker}>AUTHENTICATED SESSION</Text><Text style={S.formTitle}>Sign in to OpsCore</Text></View><View style={S.lockBadge}><Text style={S.lockGlyph}>⌑</Text></View></View>
              <Text style={S.fieldLabel}>SERVER HTTPS ORIGIN</Text>
              <TextInput autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://ops.your-company.com" placeholderTextColor="#65748B" value={serverUrl} onChangeText={setServerUrl} style={S.input} accessibilityLabel="Server HTTPS origin"/>
              <View style={S.formDivider}/>
              <Text style={S.fieldLabel}>WORK EMAIL</Text>
              <TextInput autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="name@company.com" placeholderTextColor="#65748B" value={email} onChangeText={setEmail} style={S.input} accessibilityLabel="Work email"/>
              <Text style={[S.fieldLabel,{marginTop:15}]}>PASSWORD</Text>
              <TextInput secureTextEntry placeholder="Enter your password" placeholderTextColor="#65748B" value={password} onChangeText={setPassword} style={S.input} accessibilityLabel="Password"/>
              {error ? <Text accessibilityRole="alert" style={S.error}>{error}</Text> : null}
              <TouchableOpacity disabled={busy || !email.trim() || !password} style={[S.submit,busy&&{opacity:.65}]} onPress={() => submit(null)} accessibilityRole="button">
                {busy ? <ActivityIndicator color="#04101C"/> : <><Text style={S.submitText}>Authenticate & enter</Text><Text style={S.submitArrow}>↗</Text></>}
              </TouchableOpacity>
              <TouchableOpacity disabled={busy} style={S.signupLink} onPress={() => { setShowSignup(true); setError(''); }} accessibilityRole="button"><Text style={S.signupLinkText}>Create account with invitation</Text></TouchableOpacity>
              {organizations.length ? <View style={S.orgPicker}><Text style={S.fieldLabel}>SELECT AUTHORIZED ORGANIZATION</Text>{organizations.map(org => <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Sign in to ${org.name}`} key={org.id} onPress={() => submit(org.id)} disabled={busy} style={S.orgRow}><Text style={S.orgName}>{org.name}</Text><Text style={S.orgRole}>{org.role}</Text></TouchableOpacity>)}</View> : null}
              <Text style={S.securityFoot}>Credentials are verified by your OpsCore server. Biometric unlock is enabled when this device supports an enrolled fingerprint or Face ID.</Text>
            </View>
          </>
        <View style={S.footer}><Text style={S.footerBrand}>OPSCORE</Text><Text style={S.footerCopy}>Operational intelligence · Trusted by design</Text></View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
const S = StyleSheet.create({
  screen:{flex:1,backgroundColor:T.bg,overflow:'hidden'},scroll:{flexGrow:1,paddingHorizontal:22,paddingTop:26,paddingBottom:30,maxWidth:620,width:'100%',alignSelf:'center'},
  auraCyan:{position:'absolute',width:320,height:320,borderRadius:180,backgroundColor:'rgba(77,226,255,0.09)',top:-150,left:-130},
  auraViolet:{position:'absolute',width:300,height:300,borderRadius:170,backgroundColor:'rgba(155,123,255,0.09)',top:300,right:-180},
  topline:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:38},brandLine:{flexDirection:'row',alignItems:'center',gap:11},logo:{width:48,height:48,borderRadius:14},
  brand:{color:T.text,fontSize:17,fontWeight:'900',letterSpacing:2.8},brandMeta:{color:T.muted,fontSize:8,letterSpacing:1.5,marginTop:3,fontWeight:'800'},
  secureBadge:{flexDirection:'row',alignItems:'center',gap:7,paddingHorizontal:10,paddingVertical:8,borderRadius:30,borderWidth:1,borderColor:'rgba(77,255,166,.2)',backgroundColor:'rgba(77,255,166,.06)'},
  secureDot:{width:6,height:6,borderRadius:5,backgroundColor:T.green},secureText:{color:T.green,fontSize:8,fontWeight:'900',letterSpacing:1.1},
  hero:{marginBottom:23},kicker:{color:T.cyan,fontSize:9,fontWeight:'900',letterSpacing:2.1},title:{color:T.text,fontSize:33,lineHeight:39,fontWeight:'900',letterSpacing:-.8,marginTop:12,maxWidth:480},
  copy:{color:T.muted,fontSize:13,lineHeight:21,marginTop:11},signalRail:{flexDirection:'row',alignItems:'center',gap:6,marginTop:22},
  signalSegmentActive:{width:34,height:4,borderRadius:3,backgroundColor:T.cyan},signalSegment:{width:18,height:4,borderRadius:3,backgroundColor:'#26334A'},signalLabel:{color:'#66758D',fontSize:8,fontWeight:'800',letterSpacing:1.2,marginLeft:7},
  formCard:{backgroundColor:'rgba(11,19,36,.94)',borderRadius:22,borderWidth:1,borderColor:T.line,padding:19,shadowColor:'#4DE2FF',shadowOpacity:.09,shadowRadius:35,elevation:10},
  formHeader:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:18},formTitle:{color:T.text,fontWeight:'900',fontSize:22,marginTop:7},
  lockBadge:{width:42,height:42,borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(77,226,255,.09)',borderWidth:1,borderColor:'rgba(77,226,255,.22)'},lockGlyph:{color:T.cyan,fontSize:25,fontWeight:'800'},
  fieldLabel:{color:'#9AA9BF',fontSize:9,fontWeight:'900',letterSpacing:1.25,marginBottom:7},input:{height:51,borderRadius:12,borderWidth:1,borderColor:'#293750',backgroundColor:'#070D19',color:T.text,paddingHorizontal:14,fontSize:14},
  formDivider:{height:1,backgroundColor:T.line,marginVertical:20},error:{color:T.danger,fontSize:11,lineHeight:17,marginTop:12},
  submit:{minWidth:48,height:54,borderRadius:13,backgroundColor:T.cyan,marginTop:20,paddingHorizontal:17,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  submitText:{color:'#04101C',fontSize:13,fontWeight:'900',letterSpacing:.2},submitArrow:{color:'#04101C',fontSize:20,fontWeight:'800'},
  securityFoot:{color:'#718097',fontSize:9,lineHeight:15,marginTop:15,textAlign:'center'},orgPicker:{marginTop:17,gap:8},
  orgRow:{minHeight:48,minWidth:48,padding:12,borderWidth:1,borderColor:T.line,borderRadius:10,flexDirection:'row',justifyContent:'space-between'},orgName:{color:T.text,fontSize:12,fontWeight:'800'},orgRole:{color:T.cyan,fontSize:10,fontWeight:'800'},
  footer:{marginTop:26,alignItems:'center',gap:4},footerBrand:{color:'#70809A',fontSize:9,fontWeight:'900',letterSpacing:2.5},footerCopy:{color:'#59677C',fontSize:9},
  closeButton:{alignItems:'center',justifyContent:'center',minHeight:48,minWidth:48,paddingHorizontal:12,borderRadius:12,borderWidth:1,borderColor:T.line,backgroundColor:'rgba(11,19,36,.9)'},closeText:{color:T.muted,fontSize:22,fontWeight:'800',lineHeight:24},
  signupLink:{alignItems:'center',justifyContent:'center',minHeight:48,minWidth:48,paddingVertical:14},signupLinkText:{color:T.cyan,fontSize:11,fontWeight:'800'},backLink:{alignItems:'center',justifyContent:'center',minHeight:48,minWidth:48,paddingVertical:15},backLinkText:{color:T.muted,fontSize:11,fontWeight:'800'},
});
