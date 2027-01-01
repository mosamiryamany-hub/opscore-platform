'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');
const WEB = path.resolve(__dirname, '../web');
const calls = [], errors = [], externalRequests = [], networkDiagnostics = [];
let vectorTileResponsesServed = 0;
const points = [
 {technicianId:'tech-a',technicianEmail:'a@example.test',latitude:30.0444,longitude:31.2357,checkedInAt:'2026-12-25T10:00:00Z'},
 {technicianId:'tech-b',technicianEmail:'b@example.test',latitude:30.0544,longitude:31.2457,checkedInAt:'2026-12-25T10:05:00Z'}
];
const fleetPoints = [{vehicleId:'vehicle-a',vehicleCode:'V-01',latitude:30.0644,longitude:31.2557,observedAt:'2026-12-25T10:06:00Z',receivedAt:'2026-12-25T10:06:01Z',accuracyMeters:8,speedKph:24,sourceProvenance:'registered_device'}];
function json(res,status,value){res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'});res.end(JSON.stringify(value));}
const STATIC_PATH_PATTERN=/^\/[A-Za-z0-9._/-]+$/;
function resolveStaticFile(pathname){
 if(typeof pathname!=='string'||!STATIC_PATH_PATTERN.test(pathname))return null;
 const segments=pathname.split('/').filter(Boolean);
 if(!segments.length||segments.some(segment=>segment==='.'||segment==='..'))return null;
 const resolved=path.resolve(path.join(WEB,...segments));
 if(!resolved.startsWith(WEB+path.sep))return null;
 let stats;try{stats=fs.statSync(resolved);}catch{return null;}
 if(!stats.isFile())return null;
 return resolved;
}
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1');
 if(u.pathname.startsWith('/api/')){
  calls.push({method:req.method,path:u.pathname});
  if(u.pathname==='/api/v1/me')return json(res,200,{user:{id:'acceptance-owner',role:'owner'}});
  if(u.pathname==='/api/v1/dispatcher-map/v2')return json(res,200,{points,fleetPoints});
  if(u.pathname==='/api/v1/map/basemap-config')return json(res,200,{enabled:true,mode:'same-origin-proxy',styleUrl:'/api/v1/map/basemap-style',providerLabel:'OpsCore test streets',attribution:'© OpenFreeMap © OpenStreetMap contributors'});
  if(u.pathname==='/api/v1/map/basemap-style')return json(res,200,{version:8,sources:{openmaptiles:{type:'vector',url:'/api/v1/map/upstream/tiles.json?provider=openfreemap'}},glyphs:'/api/v1/map/upstream/glyphs/{fontstack}/{range}.pbf?provider=openfreemap',sprite:'/api/v1/map/upstream/sprite/sprite?provider=openfreemap',layers:[{id:'background',type:'background',paint:{'background-color':'#07111f'}},{id:'roads',type:'line',source:'openmaptiles','source-layer':'transportation',paint:{'line-color':'#3d5a73','line-width':1.2}},{id:'water',type:'fill',source:'openmaptiles','source-layer':'water',paint:{'fill-color':'#0b2a3d'}},{id:'buildings',type:'fill',source:'openmaptiles','source-layer':'building',paint:{'fill-color':'#152536'}}],metadata:{'opscore:mode':'same-origin-proxy'}});
  if(u.pathname==='/api/v1/map/upstream/tiles.json')return json(res,200,{tilejson:'2.2.0',minzoom:0,maxzoom:1,tiles:['/api/v1/map/upstream/1/0/0.pbf?provider=openfreemap'],vector_layers:[{id:'transportation'},{id:'water'},{id:'building'}]});
  if(u.pathname==='/api/v1/map/upstream/1/0/0.pbf'){vectorTileResponsesServed+=1;res.writeHead(200,{'content-type':'application/x-protobuf','cache-control':'public, max-age=60'});return res.end(Buffer.alloc(0));}
  if(u.pathname==='/api/v1/map/viewport')return json(res,200,{spatialFeatures:[{id:'site-a',entityType:'site',featureKey:'Cairo site',geometry:{type:'Point',coordinates:[31.2357,30.0444]}}],sites:[],items:[]});
  if(u.pathname==='/api/v1/geofences')return json(res,200,[{id:'fence-a',name:'Acceptance perimeter',enabled:true,geometry:{type:'Polygon',coordinates:[[[31.18,29.98],[31.28,29.98],[31.28,30.08],[31.18,30.08],[31.18,29.98]]]}}]);
  if(u.pathname==='/api/v1/technicians/trail.geojson')return json(res,200,{type:'FeatureCollection',features:[]});
  if(u.pathname==='/api/v1/routes/osrm')return json(res,503,{error:{code:'OSRM_NOT_CONFIGURED'}});
  return json(res,404,{error:{code:'ACCEPTANCE_API_NOT_MOCKED'}});
 }
 let pathname;try{pathname=decodeURIComponent(u.pathname);}catch{res.writeHead(400);return res.end();}
 if(pathname==='/')pathname='/dispatcher-map.html';
 const file=resolveStaticFile(pathname);
 if(!file){res.writeHead(404);return res.end('not found');}
 const ext=path.extname(file).toLowerCase(),types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2','.wasm':'application/wasm'};
 const h={'content-type':types[ext]||'application/octet-stream','x-content-type-options':'nosniff','cross-origin-resource-policy':'same-origin','cache-control':'no-store'};
 if(pathname==='/vendor/maplibre-gl/6.20.0/maplibre-gl-worker.mjs')h['cross-origin-embedder-policy']='credentialless';
 if(pathname==='/dispatcher-map.html'){
  h['content-security-policy']="default-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self' blob:;";
  h['cross-origin-embedder-policy']='credentialless';
 }
 res.writeHead(200,h);fs.createReadStream(file).pipe(res);
});
(async()=>{
 let browser;
 try{
  const vercel=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../../vercel.json'),'utf8'));
  const globalHeaders=vercel.headers.find(x=>x.source==='/(.*)')?.headers||[];
  const mapHeaders=vercel.headers.find(x=>x.source==='/dispatcher-map.html')?.headers||[];
  const workerHeaders=vercel.headers.find(x=>x.source==='/vendor/maplibre-gl/6.20.0/maplibre-gl-worker.mjs')?.headers||[];
  assert.equal(globalHeaders.find(x=>x.key==='Cross-Origin-Resource-Policy')?.value,'same-origin');
  assert.equal(mapHeaders.find(x=>x.key==='Cross-Origin-Embedder-Policy')?.value,'credentialless');
  assert.equal(workerHeaders.find(x=>x.key==='Cross-Origin-Embedder-Policy')?.value,'credentialless');
  assert.equal(workerHeaders.find(x=>x.key==='Cross-Origin-Resource-Policy')?.value,'same-origin');
  await new Promise((ok,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',ok);});
  const port=server.address().port;
  browser=await chromium.launch({headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
  const origin='http://127.0.0.1:'+port;
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  page.on('request',req=>{try{if(new URL(req.url()).origin!==origin)externalRequests.push(req.url());}catch{externalRequests.push(req.url());}});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',req=>networkDiagnostics.push({type:'requestfailed',url:req.url(),failure:req.failure()?.errorText||'unknown'}));
  page.on('response',res=>{if(res.status()>=400)networkDiagnostics.push({type:'http',status:res.status(),url:res.url()});});
  page.on('console',m=>{if(m.type()==='error'&&!/^Failed to load resource: the server responded with a status of 503 \(Service Unavailable\)$/.test(m.text()))errors.push(m.text());});
  const response=await page.goto('http://127.0.0.1:'+port+'/dispatcher-map.html?e2e=1',{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  await page.waitForFunction(()=>{const r=window.__opscoreDispatcherMapE2E?.mapReadiness();return r?.loaded===true&&Array.isArray(r?.styleLayerIds)&&r.styleLayerIds.length>0;},null,{timeout:20000});
  const ready=await page.evaluate(()=>window.__opscoreDispatcherMapE2E.mapReadiness());
  assert.ok(ready.styleLayerIds.includes('roads'),'real vector street layer must be present in the active style: '+JSON.stringify(ready.styleLayerIds));
  assert.ok(ready.styleLayerIds.includes('water'),'real water layer must be present in the active style');
  assert.ok(calls.some(x=>x.path==='/api/v1/map/upstream/tiles.json'),'MapLibre must request TileJSON through the same-origin proxy');
  assert.ok(calls.some(x=>x.path==='/api/v1/map/upstream/1/0/0.pbf'),'MapLibre must request a vector tile through the same-origin proxy');
  assert.ok(vectorTileResponsesServed>0,'the same-origin proxy must serve at least one vector tile response');
  assert.equal(ready.layers.length,3,'all three tenant GIS geometry layers must register: '+JSON.stringify(ready));
  await page.evaluate(async () => {
    if (!window.OpsCoreI18n) throw new Error('I18N_RUNTIME_MISSING_ON_DISPATCHER_MAP');
    await window.OpsCoreI18n.ready;
    await window.OpsCoreI18n.setLocale('ar');
  });
  await page.waitForFunction(() =>
    document.documentElement.dir === 'rtl' &&
    document.querySelector('.maplibregl-ctrl-top-left .maplibregl-ctrl-group') &&
    document.querySelector('.maplibregl-ctrl-bottom-right .maplibregl-ctrl-scale'),
    null,
    { timeout: 10000 }
  );
  const rtlControlPlacement = await page.evaluate(() => ({
    navigation: Boolean(document.querySelector('.maplibregl-ctrl-top-left .maplibregl-ctrl-group')),
    scale: Boolean(document.querySelector('.maplibregl-ctrl-bottom-right .maplibregl-ctrl-scale')),
    direction: document.documentElement.dir
  }));
  assert.deepEqual(rtlControlPlacement, { navigation: true, scale: true, direction: 'rtl' }, 'MapLibre controls must mirror to logical RTL corners');
  await page.evaluate(async () => window.OpsCoreI18n.setLocale('en'));
  await page.waitForFunction(() =>
    document.documentElement.dir === 'ltr' &&
    document.querySelector('.maplibregl-ctrl-top-right .maplibregl-ctrl-group') &&
    document.querySelector('.maplibregl-ctrl-bottom-left .maplibregl-ctrl-scale'),
    null,
    { timeout: 10000 }
  );
  assert.equal(ready.fleetTelemetryLayer,true);
  assert.equal(ready.geofenceLayer,true);
  await page.waitForFunction(()=>window.__opscoreDispatcherMapE2E.renderedGeofenceFeatureCount()>0,null,{timeout:10000});
  assert.equal((await page.evaluate(()=>window.__opscoreDispatcherMapE2E.mapReadiness())).geofenceFeatureCount,1,'tenant geofence fixture must project into the map source');
  assert.equal(ready.fleetTelemetryFeatureCount,1);
  await page.waitForFunction(()=>window.__opscoreDispatcherMapE2E.displayedSpatialFeatureIds().includes('site-a'),null,{timeout:15000});
  assert.ok((await page.evaluate(()=>window.__opscoreDispatcherMapE2E.displayedSpatialFeatureIds())).includes('site-a'),'tenant GIS feature must reach the rendered source');
  assert.match((await page.locator('#authState').innerText()).toLowerCase(),/authenticated session/);
  assert.match((await page.locator('#dataState').innerText()).toLowerCase(),/2 technician check-ins/);
  assert.match(await page.locator('#mapProvider').innerText(),/OpsCore test streets/i);
  assert.equal(await page.locator('#mapAttribution').isVisible(),true,'provider attribution must remain visible in same-origin proxy mode');
  assert.match(await page.locator('#mapAttribution').innerText(),/OpenStreetMap contributors/);
  await page.locator('#showCheckins').uncheck();
  assert.equal((await page.evaluate(()=>window.__opscoreDispatcherMapE2E.layerVisibility())).checkins,'none');
  await page.locator('#showCheckins').check();
  await page.locator('#showH3Grid').check();
  await page.waitForFunction(()=>/H3 cells/.test(document.querySelector('#h3Status')?.textContent||''),null,{timeout:15000});
  assert.match((await page.locator('#h3Status').innerText()).toLowerCase(),/resolution 7/);
  await page.locator('#routeOrigin').selectOption('0');
  await page.locator('#routeDestination').selectOption('1');
  await page.locator('#calculateRoute').click();
  await page.waitForFunction(()=>/not configured|unavailable/i.test(document.querySelector('#routeStatus')?.textContent||''),null,{timeout:10000});
  assert.equal(await page.evaluate(()=>window.__opscoreDispatcherMapE2E.roadRouteFeatureCount()),0);
  assert.ok(calls.some(x=>x.path==='/api/v1/routes/osrm'&&x.method==='POST'));
  const assets=['/vendor/maplibre-gl/6.20.0/maplibre-gl.mjs','/vendor/maplibre-gl/6.20.0/maplibre-gl-worker.mjs','/vendor/maplibre-gl/6.20.0/maplibre-gl.css','/vendor/h3-js/4.2.1/dist/h3-js.es.mjs','/vendor/cesium/1.127.0/Build/Cesium/Cesium.js','/vendor/cesium/1.127.0/Build/Cesium/Widgets/widgets.css','/vendor/MANIFEST.json'];
  for(const p of assets){const a=await page.request.get('http://127.0.0.1:'+port+p);assert.equal(a.status(),200,'missing local vendor asset '+p);}
  assert.ok(calls.some(x=>x.path==='/api/v1/map/viewport'));
  assert.ok(calls.some(x=>x.path==='/api/v1/geofences'));
  assert.deepEqual(externalRequests,[],'default map must not contact third-party origins');
  const httpFailures=networkDiagnostics.filter(item=>item.type==='http');
  assert.equal(httpFailures.length,1,'only the deliberate OSRM unavailable response may be non-2xx: '+JSON.stringify(httpFailures));
  assert.equal(httpFailures[0].status,503);
  assert.equal(new URL(httpFailures[0].url).pathname,'/api/v1/routes/osrm');
  const unexpectedTransportFailures=networkDiagnostics.filter(item=>item.type==='requestfailed'&&!(item.failure==='net::ERR_ABORTED'&&new URL(item.url).pathname==='/api/v1/map/upstream/1/0/0.pbf'));
  assert.deepEqual(unexpectedTransportFailures,[],'no unexpected browser transport failures; MapLibre may cancel stale in-flight vector-tile requests during style/viewport changes');
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({schemaVersion:'opscore.dispatcher-map.browser-acceptance.v1',status:'PASS',maplibre:'6.20.0',h3:'4.2.1',cesium:'1.127.0',technicianCheckins:points.length,fleetPoints:fleetPoints.length,localVendorAssets:assets.length,tenantGisLayers:ready.layers,h3Status:await page.locator('#h3Status').innerText(),osrmFailureClosed:true,apiCalls:calls.length,consoleErrors:errors.length},null,2));
 }catch(e){console.error('DISPATCHER_MAP_BROWSER_ACCEPTANCE_FAILED');console.error(e.stack||e);console.error(JSON.stringify({calls,errors,networkDiagnostics},null,2));process.exitCode=1;}
 finally{
  let forcedExit;
  if(process.exitCode)forcedExit=setTimeout(()=>{console.error('BROWSER_ACCEPTANCE_CLEANUP_TIMEOUT');process.exit(1);},3000);
  if(browser){try{await browser.close();}catch(e){console.error('BROWSER_CLOSE_FAILED',e.message);process.exitCode=1;}}
  await new Promise(ok=>{server.close(ok);server.closeAllConnections?.();});
  if(forcedExit)clearTimeout(forcedExit);
 }
})().catch(error=>{console.error('DISPATCHER_MAP_BROWSER_ACCEPTANCE_HARNESS_FAILED');console.error(error&&error.stack?error.stack:error);process.exitCode=1;});
