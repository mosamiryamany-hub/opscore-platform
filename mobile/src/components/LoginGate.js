import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Image, KeyboardAvoidingView, Platform, ScrollView,
  Linking, StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { api, apiBase, loadServerBaseUrl, setServerBaseUrl } from '../api';
import { saveAuth } from '../auth';
import * as SecureStore from 'expo-secure-store';
import { randomBase64Url, sha256Base64Url } from '../local-crypto';
import { assertOidcTransaction } from '../oidc-transaction';

const OIDC_PENDING_KEY = 'opscore.mobile.oidc.pending.v1';
const OIDC_APPROVAL_RESUME_KEY = 'opscore.mobile.oidc.approval-resume.v1';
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
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState('');
  const [organizations, setOrganizations] = useState([]);
  const [oidcConfig, setOidcConfig] = useState(null);
  const [oidcSelectionProvider, setOidcSelectionProvider] = useState(null);
  const [showSignup, setShowSignup] = useState(false);
  const [inviteToken, setInviteToken] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [signupPassword, setSignupPassword] = useState('');
  const [signupConfirm, setSignupConfirm] = useState('');
  const [permission, requestPermission] = useCameraPermissions();
  const scanLocked = useRef(false);
  const oidcPending = useRef(null);
  const oidcCallbackLocked = useRef(false);
  const oidcCallbackUrl = useRef('');

  useEffect(() => {
    loadServerBaseUrl().then(setServerUrl).then(async () => {
      try { setOidcConfig(await api.oidcConfig()); } catch { /* Provider sign-in stays unavailable until the validated server can be read. */ }
    }).catch(() => {});
  }, []);
  const loadOidcConfig = async () => {
    try {
      if (serverUrl.trim()) await setServerBaseUrl(serverUrl.trim());
      else await loadServerBaseUrl();
      const config = await api.oidcConfig();
      setOidcConfig(config);
      if (!config.enabled || !config.mobileEnabled) setError('Native provider sign-in is not enabled on this OpsCore server yet.');
      else setError('');
      return config;
    } catch (e) {
      setError(e.message || 'Could not load native identity-provider configuration.');
      return null;
    }
  };
  const startOidc = async (provider, organizationId = null) => {
    setBusy(true); setError('');
    try {
      const config = await loadOidcConfig();
      if (!config?.enabled || !config?.mobileEnabled || !config.providers?.includes(provider)) {
        throw new Error('NATIVE_PROVIDER_SIGN_IN_NOT_CONFIGURED');
      }
      const verifier = randomBase64Url(32);
      const challenge = await sha256Base64Url(verifier);
      const pending = {
        verifier, state: randomBase64Url(32), nonce: randomBase64Url(32),
        provider, organizationId, serverOrigin: apiBase(), createdAt: Date.now()
      };
      const start = await api.oidcMobileStart({
        provider, state: pending.state, nonce: pending.nonce, codeChallenge: challenge
      });
      if (typeof start.state !== 'string' || start.state.length < 100 || start.state.length > 2048) {
        throw new Error('OIDC_MOBILE_SIGNED_STATE_INVALID');
      }
      pending.state = start.state;
      oidcPending.current = pending;
      oidcCallbackUrl.current = '';
      await SecureStore.setItemAsync(OIDC_PENDING_KEY, JSON.stringify(pending), {
        keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
      });
      await Linking.openURL(start.authorizationUrl);
    } catch (e) {
      oidcPending.current = null;
      try { await SecureStore.deleteItemAsync(OIDC_PENDING_KEY); } catch { /* stale PKCE state is never reused */ }
      setError(e.message || 'Could not start secure provider sign-in.');
    } finally { setBusy(false); }
  };
  useEffect(() => {
    const consumeCallback = async url => {
      if (!url || oidcCallbackLocked.current || oidcCallbackUrl.current === url) return;
      let callback;
      try { callback = new URL(url); } catch { return; }
      if (callback.protocol !== 'opscore:' || callback.hostname !== 'auth' || callback.pathname !== '/callback') return;
      oidcCallbackUrl.current = url;
      oidcCallbackLocked.current = true;
      let pending = oidcPending.current;
      try {
        if (!pending) {
          const raw = await SecureStore.getItemAsync(OIDC_PENDING_KEY);
          pending = raw ? JSON.parse(raw) : null;
        }
        if (!pending || callback.searchParams.get('state') !== pending.state) {
          throw new Error('OIDC_STATE_MISMATCH');
        }
        if (callback.searchParams.has('error')) throw new Error('IDENTITY_PROVIDER_LOGIN_FAILED');
        const code = String(callback.searchParams.get('code') || '');
        if (!code) throw new Error('OIDC_AUTHORIZATION_CODE_MISSING');
        const callbackOrigin = await loadServerBaseUrl();
        assertOidcTransaction(pending, callback.searchParams.get('state'), callbackOrigin);
        setBusy(true); setError('');
        const approvalRaw = await SecureStore.getItemAsync(OIDC_APPROVAL_RESUME_KEY);
        let approvalState = null;
        try { approvalState = approvalRaw ? JSON.parse(approvalRaw) : null; } catch { approvalState = null; }
        const approvalToken = approvalState && approvalState.provider === pending.provider
          && typeof approvalState.token === 'string'
          && Date.parse(approvalState.expiresAt) > Date.now()
          ? approvalState.token : null;
        if (approvalState && Date.parse(approvalState.expiresAt) <= Date.now()) {
          await SecureStore.deleteItemAsync(OIDC_APPROVAL_RESUME_KEY).catch(() => {});
        }
        const result = await api.oidcMobileExchange({
          code, codeVerifier: pending.verifier, nonce: pending.nonce, provider: pending.provider, state: pending.state,
          ...(approvalToken ? { approvalToken } : {}),
          ...(pending.organizationId ? { organizationId: pending.organizationId } : {})
        });
        if (result?.approvalRequired === true) {
          if (typeof result.resumeToken !== 'string' || result.resumeToken.length < 43) {
            throw new Error('OWNER_APPROVAL_RESUME_TOKEN_INVALID');
          }
          await SecureStore.setItemAsync(OIDC_APPROVAL_RESUME_KEY, JSON.stringify({
            token: result.resumeToken, provider: pending.provider, expiresAt: result.expiresAt
          }), {
            keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY
          });
          setError('Owner approval email sent. After the owner approves, sign in again with the same provider to finish.');
          return;
        }
        await SecureStore.deleteItemAsync(OIDC_APPROVAL_RESUME_KEY).catch(() => {});
        const saved = await saveAuth(result);
        setOrganizations([]); setOidcSelectionProvider(null);
        await onLoggedIn(saved);
      } catch (e) {
        if (['APPROVAL_REQUEST_EXPIRED', 'APPROVAL_REJECTED', 'APPROVAL_REQUEST_NOT_FOUND', 'APPROVAL_TOKEN_ALREADY_USED', 'APPROVAL_IDENTITY_MISMATCH'].includes(e?.data?.error?.code)) {
          await SecureStore.deleteItemAsync(OIDC_APPROVAL_RESUME_KEY).catch(() => {});
        }
        const choices = e?.data?.error?.details?.organizations || [];
        if (choices.length && pending?.provider) {
          setOrganizations(choices);
          setOidcSelectionProvider(pending.provider);
        }
        setError(e.message || 'Provider sign-in failed. Verify the account is provisioned and linked.');
      } finally {
        oidcPending.current = null;
        try { await SecureStore.deleteItemAsync(OIDC_PENDING_KEY); } catch { /* one-time PKCE transaction is discarded */ }
        setBusy(false);
        oidcCallbackLocked.current = false;
      }
    };
    const subscription = Linking.addEventListener('url', event => { consumeCallback(event.url).catch(() => {}); });
    Linking.getInitialURL().then(url => { if (url) consumeCallback(url).catch(() => {}); }).catch(() => {});
    return () => subscription.remove();
  }, [onLoggedIn]);
  const startScan = async () => {
    setError('');
    if (!permission?.granted) {
      const result = await requestPermission();
      if (!result.granted) {
        setError('Camera permission is required to scan the OpsCore server QR code.');
        return;
      }
    }
    scanLocked.current = false;
    setScanning(true);
  };
  const handleBarcode = async ({ data }) => {
    if (scanLocked.current || busy) return;
    scanLocked.current = true;
    setError('');
    try {
      const origin = await setServerBaseUrl(data);
      setServerUrl(origin);
      try { setOidcConfig(await api.oidcConfig()); } catch { setOidcConfig(null); }
      setScanning(false);
    } catch {
      setScanning(false);
      setError('Invalid server QR. Scan an OpsCore invite containing an HTTPS server origin.');
    } finally { scanLocked.current = false; }
  };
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
      const choices = e?.data?.error?.details?.organizations || [];
      if (choices.length) setOrganizations(choices);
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
        {scanning ? (
          <View style={S.scannerCard}>
            <View style={S.scannerHead}><View style={{flex:1}}>
              <Text style={S.kicker}>SERVER ENROLLMENT</Text>
              <Text style={S.scannerTitle}>Scan organization QR</Text>
              <Text style={S.copy}>This QR configures the trusted HTTPS server only. It does not sign you in or contain your password.</Text>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close QR scanner" onPress={() => setScanning(false)} style={S.closeButton}><Text style={S.closeText}>×</Text></TouchableOpacity></View>
            <View style={S.cameraFrame}>
              <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={handleBarcode}/>
              <View pointerEvents="none" style={S.scanReticle}><View style={S.cornerTL}/><View style={S.cornerTR}/><View style={S.cornerBL}/><View style={S.cornerBR}/></View>
            </View>
            <Text style={S.scannerHint}>Align the QR inside the frame</Text>
          </View>
        ) : (
          <>
            <View style={S.hero}>
              <Text style={S.kicker}>YOUR NETWORK. YOUR OPERATIONS.</Text>
              <Text style={S.title}>One secure gateway to every field mission.</Text>
              <Text style={S.copy}>Connect to your organization, authenticate your identity, and enter the live operational fabric.</Text>
              <View style={S.signalRail}><View style={S.signalSegmentActive}/><View style={S.signalSegment}/><View style={S.signalSegment}/><Text style={S.signalLabel}>IDENTITY GATE · 01 / 03</Text></View>
            </View>
            <View style={S.formCard}>
              <View style={S.formHeader}><View><Text style={S.kicker}>AUTHENTICATED SESSION</Text><Text style={S.formTitle}>Sign in to OpsCore</Text></View><View style={S.lockBadge}><Text style={S.lockGlyph}>⌑</Text></View></View>
              <TouchableOpacity style={S.scanButton} onPress={startScan} accessibilityRole="button">
                <View style={S.scanGlyphBox}><Text style={S.scanGlyph}>▦</Text></View>
                <View style={{flex:1}}><Text style={S.scanTitle}>Scan server QR code</Text><Text style={S.scanSub}>Securely configure your organization endpoint</Text></View>
                <Text style={S.arrow}>›</Text>
              </TouchableOpacity>
              <View style={S.orRow}><View style={S.rule}/><Text style={S.orText}>OR ENTER SERVER ADDRESS</Text><View style={S.rule}/></View>
              <Text style={S.fieldLabel}>SERVER HTTPS ORIGIN</Text>
              <TextInput autoCapitalize="none" autoCorrect={false} keyboardType="url" placeholder="https://ops.your-company.com" placeholderTextColor="#65748B" value={serverUrl} onChangeText={setServerUrl} style={S.input} accessibilityLabel="Server HTTPS origin"/>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Load identity provider options" disabled={busy} onPress={loadOidcConfig} style={S.providerLoad}><Text style={S.providerLoadText}>LOAD IDENTITY PROVIDER OPTIONS</Text></TouchableOpacity>
              <View style={S.formDivider}/>
              <Text style={S.fieldLabel}>WORK EMAIL</Text>
              <TextInput autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="name@company.com" placeholderTextColor="#65748B" value={email} onChangeText={setEmail} style={S.input} accessibilityLabel="Work email"/>
              <Text style={[S.fieldLabel,{marginTop:15}]}>PASSWORD</Text>
              <TextInput secureTextEntry placeholder="Enter your password" placeholderTextColor="#65748B" value={password} onChangeText={setPassword} style={S.input} accessibilityLabel="Password"/>
              {oidcConfig?.enabled && oidcConfig?.mobileEnabled ? <View style={S.providerSection}>
                <Text style={S.providerHeading}>OR CONTINUE SECURELY WITH</Text>
                <View style={S.providerGrid}>
                  {['google','apple','microsoft','github'].map(provider => <TouchableOpacity key={provider} accessibilityRole="button" accessibilityLabel={`Continue with ${provider}`} disabled={busy} onPress={()=>startOidc(provider)} style={[S.providerButton,busy&&{opacity:.55}]}><Text style={S.providerButtonText}>{provider.toUpperCase()}</Text></TouchableOpacity>)}
                </View>
              </View> : null}
              {error ? <Text accessibilityRole="alert" style={S.error}>{error}</Text> : null}
              <TouchableOpacity disabled={busy || !email.trim() || !password} style={[S.submit,busy&&{opacity:.65}]} onPress={() => submit(null)} accessibilityRole="button">
                {busy ? <ActivityIndicator color="#04101C"/> : <><Text style={S.submitText}>Authenticate & enter</Text><Text style={S.submitArrow}>↗</Text></>}
              </TouchableOpacity>
              <TouchableOpacity disabled={busy} style={S.signupLink} onPress={() => { setShowSignup(true); setError(''); }} accessibilityRole="button"><Text style={S.signupLinkText}>Create account with invitation</Text></TouchableOpacity>
              {organizations.length ? <View style={S.orgPicker}><Text style={S.fieldLabel}>SELECT AUTHORIZED ORGANIZATION</Text>{organizations.map(org => <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Sign in to ${org.name}`} key={org.id} onPress={() => oidcSelectionProvider ? startOidc(oidcSelectionProvider,org.id) : submit(org.id)} disabled={busy} style={S.orgRow}><Text style={S.orgName}>{org.name}</Text><Text style={S.orgRole}>{org.role}</Text></TouchableOpacity>)}</View> : null}
              <Text style={S.securityFoot}>Credentials are verified by your OpsCore server. Biometric unlock is enabled when this device supports an enrolled fingerprint or Face ID.</Text>
            </View>
          </>
        )}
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
  scanButton:{minHeight:48,minWidth:48,flexDirection:'row',alignItems:'center',gap:12,padding:13,borderRadius:15,borderWidth:1,borderColor:'rgba(77,226,255,.34)',backgroundColor:'rgba(77,226,255,.07)'},
  scanGlyphBox:{width:38,height:38,borderRadius:11,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(77,226,255,.14)'},scanGlyph:{fontSize:24,color:T.cyan},
  scanTitle:{color:T.text,fontSize:13,fontWeight:'800'},scanSub:{color:T.muted,fontSize:10,marginTop:4},arrow:{color:T.cyan,fontSize:27,fontWeight:'400'},
  orRow:{flexDirection:'row',alignItems:'center',gap:9,marginVertical:19},rule:{height:1,flex:1,backgroundColor:T.line},orText:{fontSize:8,color:'#74829A',fontWeight:'800',letterSpacing:1.1},
  fieldLabel:{color:'#9AA9BF',fontSize:9,fontWeight:'900',letterSpacing:1.25,marginBottom:7},input:{height:51,borderRadius:12,borderWidth:1,borderColor:'#293750',backgroundColor:'#070D19',color:T.text,paddingHorizontal:14,fontSize:14},
  providerLoad:{minHeight:48,minWidth:48,justifyContent:'center',alignItems:'center',marginTop:7,marginBottom:4},providerLoadText:{color:T.cyan,fontSize:8,fontWeight:'900',letterSpacing:1},providerSection:{marginTop:16,paddingTop:14,borderTopWidth:1,borderTopColor:T.line},providerHeading:{color:'#8FA1BA',fontSize:8,fontWeight:'900',letterSpacing:1.1,textAlign:'center',marginBottom:10},providerGrid:{flexDirection:'row',flexWrap:'wrap',gap:8},providerButton:{flexGrow:1,flexBasis:'46%',minHeight:48,minWidth:48,alignItems:'center',justifyContent:'center',paddingHorizontal:10,borderRadius:11,borderWidth:1,borderColor:'rgba(77,226,255,.28)',backgroundColor:'rgba(77,226,255,.06)'},providerButtonText:{color:T.text,fontSize:10,fontWeight:'900',letterSpacing:.7},
  formDivider:{height:1,backgroundColor:T.line,marginVertical:20},error:{color:T.danger,fontSize:11,lineHeight:17,marginTop:12},
  submit:{minWidth:48,height:54,borderRadius:13,backgroundColor:T.cyan,marginTop:20,paddingHorizontal:17,flexDirection:'row',alignItems:'center',justifyContent:'space-between'},
  submitText:{color:'#04101C',fontSize:13,fontWeight:'900',letterSpacing:.2},submitArrow:{color:'#04101C',fontSize:20,fontWeight:'800'},
  securityFoot:{color:'#718097',fontSize:9,lineHeight:15,marginTop:15,textAlign:'center'},orgPicker:{marginTop:17,gap:8},
  orgRow:{minHeight:48,minWidth:48,padding:12,borderWidth:1,borderColor:T.line,borderRadius:10,flexDirection:'row',justifyContent:'space-between'},orgName:{color:T.text,fontSize:12,fontWeight:'800'},orgRole:{color:T.cyan,fontSize:10,fontWeight:'800'},
  footer:{marginTop:26,alignItems:'center',gap:4},footerBrand:{color:'#70809A',fontSize:9,fontWeight:'900',letterSpacing:2.5},footerCopy:{color:'#59677C',fontSize:9},
  signupLink:{alignItems:'center',justifyContent:'center',minHeight:48,minWidth:48,paddingVertical:14},signupLinkText:{color:T.cyan,fontSize:11,fontWeight:'800'},backLink:{alignItems:'center',justifyContent:'center',minHeight:48,minWidth:48,paddingVertical:15},backLinkText:{color:T.muted,fontSize:11,fontWeight:'800'},
  scannerCard:{backgroundColor:T.panel,borderColor:T.line,borderWidth:1,borderRadius:22,padding:17},scannerHead:{flexDirection:'row',gap:12,alignItems:'flex-start'},
  scannerTitle:{color:T.text,fontSize:20,fontWeight:'900',marginTop:7},closeButton:{minWidth:48,minHeight:48,width:48,height:48,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:T.panel2},
  closeText:{color:T.text,fontSize:25},cameraFrame:{height:330,overflow:'hidden',borderRadius:17,marginTop:18,backgroundColor:'#02050B'},
  scanReticle:{...StyleSheet.absoluteFillObject,margin:35,borderColor:'rgba(77,226,255,.2)',borderWidth:1,borderRadius:16},
  cornerTL:{position:'absolute',top:-2,left:-2,width:28,height:28,borderTopWidth:4,borderLeftWidth:4,borderColor:T.cyan,borderTopLeftRadius:10},
  cornerTR:{position:'absolute',top:-2,right:-2,width:28,height:28,borderTopWidth:4,borderRightWidth:4,borderColor:T.cyan,borderTopRightRadius:10},
  cornerBL:{position:'absolute',bottom:-2,left:-2,width:28,height:28,borderBottomWidth:4,borderLeftWidth:4,borderColor:T.cyan,borderBottomLeftRadius:10},
  cornerBR:{position:'absolute',bottom:-2,right:-2,width:28,height:28,borderBottomWidth:4,borderRightWidth:4,borderColor:T.cyan,borderBottomRightRadius:10},
  scannerHint:{color:T.cyan,fontSize:10,fontWeight:'800',textAlign:'center',marginTop:12}
});
