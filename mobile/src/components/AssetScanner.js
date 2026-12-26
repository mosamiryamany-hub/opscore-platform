import React, { useRef, useState } from 'react';
import { Camera, CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { ActivityIndicator, Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { api } from '../api';
import { normalizeOperationalScanCode } from '../asset-scan';

const T={panel:'#0B1324',text:'#F0F6FC',muted:'#8B949E',cyan:'#4DE2FF',green:'#4DFFA6',amber:'#FFD166',danger:'#FF6B8A',line:'#26334A'};
const BARCODE_TYPES=['qr','ean13','ean8','upc_a','upc_e','code39','code93','code128','itf14','pdf417','aztec','datamatrix','codabar'];

const S=StyleSheet.create({
  closeButton:{width:48,height:48,minWidth:48,minHeight:48,alignItems:'center',justifyContent:'center'},
  primaryButton:{flex:1,minWidth:48,minHeight:48,alignItems:'center',justifyContent:'center',borderRadius:11,backgroundColor:T.cyan},
  secondaryButton:{flex:1,minWidth:48,minHeight:48,alignItems:'center',justifyContent:'center',borderRadius:11,borderWidth:1,borderColor:T.line}
});

export default function AssetScanner({onClose}) {
  const [permission,requestPermission]=useCameraPermissions();
  const [scanning,setScanning]=useState(false),[busy,setBusy]=useState(false),[result,setResult]=useState(null),[error,setError]=useState(''),[imageUri,setImageUri]=useState('');
  const locked=useRef(false);

  const start=async()=>{
    if(busy||locked.current)return;
    setError('');setResult(null);setImageUri('');
    try{
      let granted = permission;
      if(!granted?.granted){
        granted = await requestPermission();
      }
      if(!granted.granted){
        setError('Camera permission is required to scan an asset or material label. Enable Camera for OpsCore in device settings, then tap CAMERA SCAN again.');
        return;
      }
      locked.current=false;
      setScanning(true);
    }catch{
      setError('Camera permission could not be requested. Check device privacy settings for OpsCore.');
      setScanning(false);
    }
  };

  const lookupCode=async data=>{
    if(locked.current)return;
    locked.current=true;
    const code=normalizeOperationalScanCode(data);
    if(!code){setError('This QR/barcode is not an operational code. Server setup links and structured invitation payloads are not accepted here.');setScanning(false);locked.current=false;return;}
    setBusy(true);setError('');
    try{const lookup=await api.operationalCodeLookup(code);setResult({code,...lookup});setScanning(false);}
    catch(e){setError(e?.message||'Operational code lookup failed. Check the connection and try again.');setScanning(false);}
    finally{setBusy(false);locked.current=false;}
  };

  const handleScan=({data})=>lookupCode(data);

  const scanFromPhoto=async()=>{
    if(busy||locked.current)return;
    locked.current=true;
    setError('');setResult(null);setImageUri('');
    try{
      const media=await ImagePicker.requestMediaLibraryPermissionsAsync();
      if(media.status!=='granted'){setError('Photo library permission is required to scan a barcode from an image. Enable it in device settings and try again.');return;}
      const selection=await ImagePicker.launchImageLibraryAsync({mediaTypes:['images'],allowsEditing:false,quality:1});
      if(selection.canceled)return;
      const uri=selection.assets?.[0]?.uri;
      if(!uri){setError('The selected image could not be opened. Choose another photo.');return;}
      const mime=selection.assets?.[0]?.mimeType;
      if(mime&&!mime.startsWith('image/')){setError('Only image files can be scanned. Choose a supported photo.');return;}
      if(!/^(file|content):\/\//.test(uri)){setError('The selected image must be stored locally.');return;}
      setImageUri(uri);setBusy(true);
      const matches=await Camera.scanFromURLAsync(uri,BARCODE_TYPES);
      if(!matches.length){
        setError('No supported QR/barcode was found in this photo. Try a sharper image with one visible code.');
        return;
      }
      if(matches.length!==1){setError('More than one code was found in this photo. Crop it to one code and try again; no result was guessed.');return;}
      setBusy(false);
      locked.current=false;
      await lookupCode(matches[0].data);
    }catch(e){setError(e?.message||'Could not scan this photo. Choose another image or use the camera.');}
    finally{setBusy(false);locked.current=false;}
  };

  return <View style={{marginTop:12,padding:14,borderRadius:16,borderWidth:1,borderColor:T.line,backgroundColor:T.panel,gap:10}}>
    <View style={{flexDirection:'row',alignItems:'center',justifyContent:'space-between'}}>
      <Text style={{color:T.text,fontWeight:'900',fontSize:13}}>Asset & material scanner</Text>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Close asset scanner" onPress={onClose} style={S.closeButton}><Text style={{color:T.muted,fontSize:22}}>×</Text></TouchableOpacity>
    </View>
    <Text style={{color:T.muted,fontSize:10,lineHeight:16}}>Scan an asset QR or material SKU barcode with the camera or a saved photo. The exact code is matched within the signed-in organization; scanning never creates, reserves or modifies inventory. Camera and photo scanning request the same supported barcode formats on Android and iOS; physical-device acceptance remains required.</Text>
    {scanning?<View style={{height:250,borderRadius:12,overflow:'hidden',backgroundColor:'#000'}}><CameraView style={{flex:1}} facing="back" barcodeScannerSettings={{barcodeTypes:BARCODE_TYPES}} onBarcodeScanned={handleScan}/></View>:null}
    {imageUri?<Image source={{uri:imageUri}} resizeMode="contain" style={{width:112,height:112,alignSelf:'center',borderRadius:10,backgroundColor:'#000'}}/>:null}
    {busy?<View style={{flexDirection:'row',alignItems:'center',gap:8}}><ActivityIndicator color={T.cyan}/><Text style={{color:T.cyan,fontSize:10}}>Checking image and organization inventory register…</Text></View>:null}
    {error?<Text accessibilityRole="alert" style={{color:T.danger,fontSize:10,lineHeight:16}}>{error}</Text>:null}
    {result?.status==='matched'&&result.entityType==='asset'?<View style={{padding:12,borderRadius:12,borderWidth:1,borderColor:'rgba(77,255,166,.3)',backgroundColor:'rgba(77,255,166,.06)',gap:5}}>
      <Text style={{color:T.green,fontWeight:'900',fontSize:9}}>EXACT ASSET MATCH</Text><Text style={{color:T.text,fontWeight:'900',fontSize:14}}>{result.asset?.name||'Unnamed asset'}</Text>
      <Text style={{color:T.muted,fontSize:10}}>Code: {result.code} · ID: {result.asset?.id}</Text><Text style={{color:T.muted,fontSize:10}}>Type: {result.asset?.asset_type||'—'} · Status: {result.asset?.status||'—'}</Text><Text style={{color:T.muted,fontSize:10}}>Site: {result.asset?.site_name||'Not assigned'}</Text>
    </View>:null}
    {result?.status==='matched'&&result.entityType==='part'?<View style={{padding:12,borderRadius:12,borderWidth:1,borderColor:'rgba(77,226,255,.3)',backgroundColor:'rgba(77,226,255,.06)',gap:5}}>
      <Text style={{color:T.cyan,fontWeight:'900',fontSize:9}}>EXACT MATERIAL SKU MATCH</Text><Text style={{color:T.text,fontWeight:'900',fontSize:14}}>{result.part?.name||'Unnamed material'}</Text>
      <Text style={{color:T.muted,fontSize:10}}>SKU: {result.part?.sku} · ID: {result.part?.id}</Text><Text style={{color:T.muted,fontSize:10}}>Available quantity: {result.part?.total_quantity??0} {result.part?.unit||'unit'}</Text>
      {(result.part?.stock_by_location||[]).map(row=><Text key={row.location_name} style={{color:T.muted,fontSize:10}}>{row.location_name}: {row.quantity}</Text>)}
      <Text style={{color:T.muted,fontSize:9}}>Read-only lookup. No stock was reserved or changed.</Text>
    </View>:null}
    {result?.status==='not_found'?<Text style={{color:T.amber,fontSize:10}}>No exact asset or active material SKU match was found in this organization. The code was not guessed or mapped to a similar record.</Text>:null}
    {result?.status==='ambiguous'?<Text style={{color:T.danger,fontSize:10}}>This code matches more than one asset or material record in this organization. Resolve the duplicate identifier before using it.</Text>:null}
    {!scanning?<View style={{flexDirection:'row',gap:8}}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={result ? "Scan another asset or material code" : "Start asset camera scanner"} onPress={start} disabled={busy} style={[S.primaryButton,busy&&{opacity:0.6}]}><Text style={{color:'#04101A',fontWeight:'900',fontSize:10}}>CAMERA SCAN</Text></TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Scan barcode from photo" onPress={scanFromPhoto} disabled={busy} style={[S.secondaryButton,busy&&{opacity:0.6}]}><Text style={{color:T.text,fontWeight:'900',fontSize:10}}>SCAN PHOTO</Text></TouchableOpacity>
    </View>:<TouchableOpacity accessibilityRole="button" accessibilityLabel="Cancel asset scan" onPress={()=>setScanning(false)} style={S.secondaryButton}><Text style={{color:T.text,fontWeight:'800',fontSize:10}}>CANCEL CAMERA SCAN</Text></TouchableOpacity>}
  </View>;
}
