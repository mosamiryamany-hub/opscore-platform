import { toSpatialFeatureCollection } from './dispatcher-map-geojson.mjs';
import { buildH3FeatureCollection } from './dispatcher-map-h3.mjs';
import { buildViewportQueries, mergeViewportFeatureRows } from './dispatcher-map-viewport.mjs';
import { validateTechnicianTrailCollection } from './dispatcher-map-trails.mjs';
import {
  projectOperationalCollection,
  collectOperationalSourceFromViewportResponses,
  shouldApplyProjectionResponse,
  assertProjectionPrivacy,
  emptyOperationalCollection
} from './operational-map-projection.mjs';
let maplibregl = null;
let h3Engine = null;
let cesiumViewer = null;

const $ = id => document.getElementById(id);
const directionToggle = document.querySelector('[data-dir-toggle]');
if (directionToggle) directionToggle.addEventListener('click', () => {
  const rtl = document.documentElement.getAttribute('dir') !== 'rtl';
  document.documentElement.setAttribute('dir', rtl ? 'rtl' : 'ltr');
  document.documentElement.setAttribute('lang', rtl ? 'ar' : 'en');
  directionToggle.textContent = rtl ? 'EN' : 'ع';
  directionToggle.setAttribute('aria-label', rtl ? 'Switch to English left-to-right layout' : 'Switch to Arabic right-to-left layout');
  syncMapControlPositions();
});
const state = { map: null, navigationControl: null, scaleControl: null, controlDirection: null, showCheckins: true, showSpatialFeatures: true, sourceReady: false, spatialSourceReady: false, trailSourceReady: false, points: [], fleetPoints: [], showFleetTelemetry: true, spatialFeatures: { type: 'FeatureCollection', features: [] }, technicianTrails: { type: 'FeatureCollection', features: [] }, geofences: { type: 'FeatureCollection', features: [] }, showGeofences: true, geofenceSequence: 0, operationalFeatures: { type: 'FeatureCollection', features: [] }, showOperationalLayer: true, operationalSequence: 0, lastAppliedOperationalSequence: 0, operationalSourceReady: false, viewportTimer: null, viewportSequence: 0, viewportRequestCount: 0, lastAppliedViewportSequence: 0, trailSequence: 0, lastAppliedTrailSequence: 0, routeFeature: { type: 'FeatureCollection', features: [] }, routeSequence: 0, h3Features: { type: 'FeatureCollection', features: [] } };
function syncMapControlPositions() {
  if (!state.map || !maplibregl) return;
  const rtl = document.documentElement.getAttribute('dir') === 'rtl';
  const direction = rtl ? 'rtl' : 'ltr';
  if (state.controlDirection === direction && state.navigationControl && state.scaleControl) return;
  if (state.navigationControl) state.map.removeControl(state.navigationControl);
  if (state.scaleControl) state.map.removeControl(state.scaleControl);
  state.navigationControl = new maplibregl.NavigationControl({ showCompass: true });
  state.scaleControl = new maplibregl.ScaleControl({ maxWidth: 120, unit: 'metric' });
  state.map.addControl(state.navigationControl, rtl ? 'top-left' : 'top-right');
  state.map.addControl(state.scaleControl, rtl ? 'bottom-right' : 'bottom-left');
  state.controlDirection = direction;
}
window.addEventListener('opscore:localechange', syncMapControlPositions);
const safe = value => String(value ?? '');
const formatDate = value => value ? new Date(value).toLocaleString() : '—';

// Read-only browser acceptance probe. It is inert unless the page is explicitly
// opened with ?e2e=1; it exposes rendered feature IDs and counters, never tenant
// credentials or mutable application state.
if (new URLSearchParams(window.location.search).get('e2e') === '1') {
  window.__opscoreDispatcherMapE2E = Object.freeze({
    renderedOperationalFeatureIds() {
      if (!state.map || !state.operationalSourceReady) return [];
      return (state.operationalFeatures.features || []).map(f => f.id).filter(Boolean);
    },
    operationalFeatureCount() {
      return state.operationalFeatures.features.length;
    },

    renderedSpatialFeatureIds() {
      if (!state.map || !state.spatialSourceReady) return [];
      const layers = new Set(['tenant-spatial-polygons', 'tenant-spatial-lines', 'tenant-spatial-points']);
      // Query the renderer's visible feature set first, then filter by our
      // source/layer identity. Passing an undefined geometry plus a layer list
      // returned an empty set in the pinned MapLibre browser runtime even while
      // the same rendered source feature was present in queryRenderedFeatures().
      // Prefer the immutable application featureId property: MapLibre may expose
      // a generated numeric feature.id for GeoJSON features.
      return state.map.queryRenderedFeatures()
        .filter(feature => feature.source === 'tenant-spatial-features' && layers.has(feature.layer?.id))
        .map(feature => String(feature.properties?.featureId ?? feature.id ?? '')).filter(Boolean).sort();
    },
    layerVisibility() {
      if (!state.map) return null;
      const visibility = id => state.map.getLayer(id)
        ? (state.map.getLayoutProperty(id, 'visibility') || 'visible')
        : 'missing';
      const spatialLayers = {
        polygons: 'tenant-spatial-polygons',
        lines: 'tenant-spatial-lines',
        points: 'tenant-spatial-points'
      };
      const spatial = Object.fromEntries(
        Object.entries(spatialLayers)
          .filter(([, id]) => Boolean(state.map.getLayer(id)))
          .map(([name, id]) => [name, visibility(id)])
      );
      return { checkins: visibility('technician-checkins'), fleetTelemetry: visibility('fleet-telemetry-points'), spatial, geofences: visibility('tenant-geofences-fill') };
    },
    projectedPointAt(longitude, latitude) {
      if (!state.map) return null;
      const canvas = state.map.getCanvas();
      const point = state.map.project([Number(longitude), Number(latitude)]);
      return { x: point.x, y: point.y, clientWidth: canvas.clientWidth, clientHeight: canvas.clientHeight };
    },
    renderedSpatialFeatureDiagnostics(longitude, latitude) {
      if (!state.map || !state.spatialSourceReady) return null;
      const point = state.map.project([Number(longitude), Number(latitude)]);
      const layers = new Set(['tenant-spatial-polygons', 'tenant-spatial-lines', 'tenant-spatial-points']);
      const all = state.map.queryRenderedFeatures();
      const filtered = all.filter(feature => feature.source === 'tenant-spatial-features' && layers.has(feature.layer?.id));
      const atPoint = state.map.queryRenderedFeatures(point)
        .filter(feature => feature.source === 'tenant-spatial-features' && layers.has(feature.layer?.id));
      const atBox = state.map.queryRenderedFeatures(
        [[point.x - 16, point.y - 16], [point.x + 16, point.y + 16]]
      ).filter(feature => feature.source === 'tenant-spatial-features' && layers.has(feature.layer?.id));
      const summarize = feature => ({
        id: feature.properties?.featureId ?? feature.id ?? null,
        source: feature.source ?? null,
        layer: feature.layer?.id ?? null,
        properties: feature.properties ?? null
      });
      return {
        point: { x: point.x, y: point.y },
        canvas: { width: state.map.getCanvas().width, height: state.map.getCanvas().height },
        allCount: all.length,
        allSpatial: all.filter(feature => feature.source === 'tenant-spatial-features').map(summarize),
        filteredCount: filtered.length,
        filteredSpatial: filtered.map(summarize),
        atPointCount: atPoint.length,
        atBoxCount: atBox.length
      };
    },
    renderedSpatialFeatureIdsAt(longitude, latitude) {
      if (!state.map || !state.spatialSourceReady) return [];
      const point = state.map.project([Number(longitude), Number(latitude)]);
      const geometry = [[point.x - 16, point.y - 16], [point.x + 16, point.y + 16]];
      const layers = new Set(['tenant-spatial-polygons', 'tenant-spatial-lines', 'tenant-spatial-points']);
      return state.map.queryRenderedFeatures(geometry)
        .filter(feature => feature.source === 'tenant-spatial-features' && layers.has(feature.layer?.id))
        .map(feature => String(feature.properties?.featureId ?? feature.id ?? '')).filter(Boolean).sort();
    },
    technicianTrailFeatureIds() { return state.technicianTrails.features.map(f => String(f.properties?.technicianId || '')).filter(Boolean).sort(); },
    renderedTechnicianTrailFeatureIds() {
      if (!state.map || !state.trailSourceReady) return [];
      return state.map.queryRenderedFeatures().filter(feature => feature.source === 'technician-trails' && ['technician-trails','technician-trail-points'].includes(feature.layer?.id)).map(feature => String(feature.properties?.technicianId || '')).filter(Boolean).sort();
    },
    trailSequence() { return state.trailSequence; },
    lastAppliedTrailSequence() { return state.lastAppliedTrailSequence; },
    refreshTechnicianTrailsNow() { return refreshTechnicianTrails(); },
    viewportSequence() { return state.viewportSequence; },
    viewportRequestCount() { return state.viewportRequestCount; },
    lastAppliedViewportSequence() { return state.lastAppliedViewportSequence; },
    refreshViewportNow() { return refreshSpatialFeatures(); },
    focusTenantFeature(longitude, latitude) {
      if (!state.map || !state.spatialSourceReady) throw new Error('MAP_SOURCE_NOT_READY');
      state.map.jumpTo({ center: [Number(longitude), Number(latitude)], zoom: 12 });
    },
    roadRouteFeatureCount() { return state.routeFeature.features.length; },
    renderedGeofenceFeatureCount() { return state.map ? state.map.queryRenderedFeatures().filter(feature => feature.layer?.id === 'tenant-geofences-fill').length : 0; },
    mapReadiness() {
      return {
        loaded: Boolean(state.map?.loaded()),
        styleLoaded: Boolean(state.map?.isStyleLoaded()),
        sourceLoaded: Boolean(state.map?.isSourceLoaded('tenant-spatial-features')),
        layers: ['tenant-spatial-polygons', 'tenant-spatial-lines', 'tenant-spatial-points'].filter(id => Boolean(state.map?.getLayer(id))),
        styleLayerIds: state.map?.getStyle()?.layers?.map(layer => layer.id) || [],
        trailLayers: ['technician-trails', 'technician-trail-points'].filter(id => Boolean(state.map?.getLayer(id))), geofenceLayer: Boolean(state.map?.getLayer('tenant-geofences-fill')), geofenceFeatureCount: state.geofences.features.length, fleetTelemetryLayer: Boolean(state.map?.getLayer('fleet-telemetry-points')), fleetTelemetryFeatureCount: state.fleetPoints.length,
        center: state.map?.getCenter()?.toArray() || null,
        zoom: state.map?.getZoom() ?? null
      };
    },
    triggerViewportBurst() {
      if (!state.map) throw new Error('MAP_NOT_READY');
      state.map.jumpTo({ center: [31.20, 30.00], zoom: 8 });
      state.map.jumpTo({ center: [31.21, 30.01], zoom: 8 });
      state.map.jumpTo({ center: [31.22, 30.02], zoom: 8 });
    },
    displayedSpatialFeatureIds() {
      return state.spatialFeatures.features.map(feature => String(feature.id ?? feature.properties?.featureId ?? '')).sort();
    }
  });
}

async function request(path, options = {}) {
  const method = options.method || 'GET';
  const headers = { accept: 'application/json', ...(options.body ? { 'content-type': 'application/json' } : {}) };
  const response = await fetch(path, {
    method,
    credentials: 'same-origin',
    cache: 'no-store',
    headers,
    ...(options.body ? { body: JSON.stringify(options.body) } : {})
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const error = new Error(payload?.error?.code || 'REQUEST_FAILED');
    error.status = response.status;
    throw error;
  }
  return payload;
}

function message(text, tone = 'neutral') {
  const node = $('mapMessage');
  node.textContent = text;
  node.dataset.tone = tone;
}

function validPoint(point) {
  const lat = Number(point.latitude), lon = Number(point.longitude);
  return Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

function pointFeature(point) {
  return {
    type: 'Feature',
    geometry: { type: 'Point', coordinates: [Number(point.longitude), Number(point.latitude)] },
    properties: {
      technicianId: safe(point.technicianId),
      technicianEmail: safe(point.technicianEmail),
      workOrderNumber: safe(point.workOrderNumber),
      workOrderTitle: safe(point.workOrderTitle),
      appointmentStatus: safe(point.appointmentStatus),
      checkedInAt: safe(point.checkedInAt),
      accuracyMeters: point.accuracyMeters == null ? null : Number(point.accuracyMeters)
    }
  };
}

function fleetPointFeature(point){
  return {type:'Feature',geometry:{type:'Point',coordinates:[Number(point.longitude),Number(point.latitude)]},properties:{
    vehicleId:safe(point.vehicleId),vehicleCode:safe(point.vehicleCode),observedAt:safe(point.observedAt),
    receivedAt:safe(point.receivedAt),accuracyMeters:Number(point.accuracyMeters),
    speedKph:point.speedKph==null?null:Number(point.speedKph),headingDeg:point.headingDeg==null?null:Number(point.headingDeg),
    sourceProvenance:safe(point.sourceProvenance)
  }};
}
function createFleetPopup(feature){
  const root=document.createElement('div'),title=document.createElement('strong'),meta=document.createElement('p');
  title.textContent=feature.properties?.vehicleCode||feature.properties?.vehicleId||'Fleet vehicle';
  meta.textContent=[formatDate(feature.properties?.observedAt),'±'+safe(feature.properties?.accuracyMeters)+' m',feature.properties?.speedKph==null?'':safe(feature.properties.speedKph)+' km/h',feature.properties?.sourceProvenance].filter(Boolean).join(' · ');
  root.append(title,meta);return root;
}
function renderFleetList(points){
  const list=$('fleetPointList'),count=$('fleetPointCount'),badge=$('fleetTelemetryCount');if(!list)return;
  list.replaceChildren();if(count)count.textContent=String(points.length);if(badge)badge.textContent=points.length+' fresh vehicle points';
  if(!points.length){const empty=document.createElement('p');empty.className='muted';empty.textContent='No fresh registered-device vehicle positions are available in the 15-minute window.';list.append(empty);return;}
  for(const point of points){const row=document.createElement('article');row.className='point-row';const info=document.createElement('div'),name=document.createElement('div'),meta=document.createElement('div');name.className='point-name';name.textContent=point.vehicleCode||point.vehicleId||'Vehicle';meta.className='point-meta';meta.textContent=[formatDate(point.observedAt),'±'+point.accuracyMeters+' m',point.speedKph==null?'':point.speedKph+' km/h','registered device'].filter(Boolean).join(' · ');info.append(name,meta);const button=document.createElement('button');button.className='point-open';button.type='button';button.textContent='Locate';button.addEventListener('click',()=>{if(state.map)state.map.flyTo({center:[Number(point.longitude),Number(point.latitude)],zoom:14,essential:true});});row.append(info,button);list.append(row);}
}
function populateRouteSelectors(points) {
  for (const id of ['routeOrigin', 'routeDestination']) {
    const select = $(id);
    if (!select) continue;
    select.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = '';
    placeholder.textContent = 'Select a recorded position';
    select.append(placeholder);
    points.forEach((point, index) => {
      const option = document.createElement('option');
      option.value = String(index);
      option.textContent = (point.technicianEmail || point.technicianId || 'Technician') + ' · ' + formatDate(point.checkedInAt);
      select.append(option);
    });
  }
  const button = $('calculateRoute');
  if (button) button.disabled = points.length < 2;
}

async function calculateRoadRoute() {
  const originIndex = $('routeOrigin')?.value;
  const destinationIndex = $('routeDestination')?.value;
  const status = $('routeStatus');
  const button = $('calculateRoute');
  if (originIndex === '' || destinationIndex === '' || originIndex == null || destinationIndex == null) {
    if (status) status.textContent = 'Choose both recorded positions first.';
    return;
  }
  if (originIndex === destinationIndex) {
    if (status) status.textContent = 'Origin and destination must be different.';
    return;
  }
  const origin = state.points[Number(originIndex)];
  const destination = state.points[Number(destinationIndex)];
  if (!validPoint(origin) || !validPoint(destination)) {
    if (status) status.textContent = 'The selected position is invalid or unavailable.';
    return;
  }
  const sequence = ++state.routeSequence;
  if (button) button.disabled = true;
  if (status) status.textContent = 'Requesting a road route from the configured OSRM service…';
  try {
    const result = await request('/api/v1/routes/osrm', {
      method: 'POST',
      body: {
        profile: 'driving',
        coordinates: [
          { lat: Number(origin.latitude), lon: Number(origin.longitude) },
          { lat: Number(destination.latitude), lon: Number(destination.longitude) }
        ]
      }
    });
    if (sequence !== state.routeSequence) return;
    const geometry = result?.geometry;
    if (geometry?.type !== 'LineString' || !Array.isArray(geometry.coordinates) || geometry.coordinates.length < 2) {
      throw new Error('ROUTE_GEOMETRY_INVALID');
    }
    state.routeFeature = {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', id: 'osrm-selected-route', geometry, properties: { provider: 'OSRM' } }]
    };
    const source = state.map?.getSource('dispatcher-road-route');
    if (!source) throw new Error('MAP_ROUTE_SOURCE_UNAVAILABLE');
    source.setData(state.routeFeature);
    const bounds = new maplibregl.LngLatBounds();
    geometry.coordinates.forEach(([lon, lat]) => bounds.extend([lon, lat]));
    state.map.fitBounds(bounds, { padding: 88, maxZoom: 14, duration: 500 });
    const km = (Number(result.distanceMeters) / 1000).toFixed(1);
    const minutes = Math.round(Number(result.durationSeconds) / 60);
    if (status) status.textContent = 'OSRM road route · ' + km + ' km · ' + minutes + ' min estimated travel time. Not live traffic.';
    message('A road route was returned by the configured OSRM service. The estimate is not live traffic.', 'neutral');
  } catch (error) {
    if (sequence !== state.routeSequence) return;
    state.routeFeature = { type: 'FeatureCollection', features: [] };
    state.map?.getSource('dispatcher-road-route')?.setData(state.routeFeature);
    if (status) {
      status.textContent = error.message === 'OSRM_NOT_CONFIGURED'
        ? 'Road routing is not configured. Set OSRM_BASE_URL to an owner-operated OSRM service; no public demo fallback is used.'
        : error.status === 401 ? 'Sign in to calculate a road route.'
          : error.status === 403 ? 'Your role is not authorized to calculate a road route.'
            : 'Road route unavailable (' + (error.message || 'request failed') + '). No straight-line substitute is shown.';
    }
  } finally {
    if (sequence === state.routeSequence && button) button.disabled = state.points.length < 2;
  }
}

async function refreshH3Overlay() {
  const toggle = $('showH3Grid'), status = $('h3Status'), resolution = Number($('h3Resolution')?.value || 7);
  if (!toggle?.checked) {
    state.h3Features = { type: 'FeatureCollection', features: [] };
    state.map?.getSource('dispatcher-h3-cells')?.setData(state.h3Features);
    if (status) status.textContent = 'H3 aggregation off';
    return;
  }
  try {
    if (!h3Engine) h3Engine = await import('/vendor/h3-js/4.2.1/dist/h3-js.es.mjs');
    state.h3Features = buildH3FeatureCollection(h3Engine, state.points, resolution);
    const source = state.map?.getSource('dispatcher-h3-cells');
    if (!source) throw new Error('H3_MAP_SOURCE_UNAVAILABLE');
    source.setData(state.h3Features);
    if (status) status.textContent = state.h3Features.features.length + ' H3 cells · resolution ' + resolution + ' · authorized check-ins only';
  } catch (error) {
    state.h3Features = { type: 'FeatureCollection', features: [] };
    state.map?.getSource('dispatcher-h3-cells')?.setData(state.h3Features);
    if (status) status.textContent = 'H3 unavailable: ' + (error.message || 'engine error');
  }
}

function loadCesiumStylesheet() {
  const existing = document.querySelector('link[data-cesium-stylesheet]');
  if (existing) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = '/vendor/cesium/1.127.0/Build/Cesium/Widgets/widgets.css';
    link.dataset.cesiumStylesheet = '1';
    link.onload = resolve;
    link.onerror = () => reject(new Error('CESIUM_LOCAL_STYLESHEET_LOAD_FAILED'));
    document.head.append(link);
  });
}
function loadCesiumEngine() {
  if (window.Cesium) return Promise.resolve(window.Cesium);
  if (window.__opscoreCesiumLoading) return window.__opscoreCesiumLoading;
  window.CESIUM_BASE_URL = '/vendor/cesium/1.127.0/Build/Cesium/';
  window.__opscoreCesiumLoading = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/cesium/1.127.0/Build/Cesium/Cesium.js';
    script.onload = () => window.Cesium ? resolve(window.Cesium) : reject(new Error('CESIUM_GLOBAL_UNAVAILABLE'));
    script.onerror = () => reject(new Error('CESIUM_LOCAL_ASSET_LOAD_FAILED'));
    document.head.append(script);
  });
  return window.__opscoreCesiumLoading;
}

async function open3DWorldView() {
  const panel = $('cesiumPanel'), status = $('cesiumStatus'), button = $('open3DWorld');
  if (panel) panel.hidden = false;
  if (button) button.disabled = true;
  try {
    await loadCesiumStylesheet();
    const Cesium = await loadCesiumEngine();
    if (!cesiumViewer) cesiumViewer = new Cesium.Viewer('cesiumContainer', { animation:false, timeline:false, baseLayerPicker:false, geocoder:false, homeButton:false, sceneModePicker:false, navigationHelpButton:false, infoBox:false, selectionIndicator:false, baseLayer:false, terrainProvider:new Cesium.EllipsoidTerrainProvider() });
    const tilesetUrl = $('dispatcherMap')?.dataset.tilesetUrl || '/world/3d-tiles/tileset.json';
    const tileset = await Cesium.Cesium3DTileset.fromUrl(tilesetUrl);
    cesiumViewer.scene.primitives.add(tileset);
    await cesiumViewer.zoomTo(tileset);
    if (status) status.textContent = 'Owner-hosted 3D Tiles loaded from the configured origin.';
  } catch (error) {
    if (status) status.textContent = error.message === 'CESIUM_LOCAL_ASSET_LOAD_FAILED' ? 'Local Cesium assets are missing; the pinned vendor build must run before deployment.' : 'No owner-provided 3D Tiles dataset is installed at /world/3d-tiles/tileset.json. No remote or sample scene is substituted.';
  } finally { if (button) button.disabled = false; }
}

function createPopup(feature) {
  const root = document.createElement('section');
  root.className = 'dispatcher-popup';
  const title = document.createElement('strong');
  title.textContent = feature.properties.technicianEmail || feature.properties.technicianId || 'Technician';
  const work = document.createElement('p');
  work.textContent = [feature.properties.workOrderNumber, feature.properties.workOrderTitle].filter(Boolean).join(' · ') || 'No work-order label';
  const status = document.createElement('p');
  status.textContent = 'Appointment: ' + (feature.properties.appointmentStatus || 'unknown');
  const checked = document.createElement('p');
  checked.textContent = 'Recorded: ' + formatDate(feature.properties.checkedInAt);
  root.append(title, work, status, checked);
  return root;
}

function renderList(points) {
  const list = $('pointList');
  list.replaceChildren();
  $('pointCount').textContent = String(points.length);
  if (!points.length) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = 'No persisted technician check-in coordinates are available for this organization.';
    list.append(empty);
    return;
  }
  populateRouteSelectors(points);
  for (const point of points) {
    const row = document.createElement('article');
    row.className = 'point-row';
    const info = document.createElement('div');
    const name = document.createElement('div');
    name.className = 'point-name';
    name.textContent = point.technicianEmail || point.technicianId || 'Technician';
    const meta = document.createElement('div');
    meta.className = 'point-meta';
    meta.textContent = [point.workOrderNumber, point.appointmentStatus, formatDate(point.checkedInAt)].filter(Boolean).join(' · ');
    info.append(name, meta);
    const button = document.createElement('button');
    button.className = 'point-open';
    button.type = 'button';
    button.textContent = 'Locate';
    button.addEventListener('click', () => {
      if (state.map) state.map.flyTo({ center: [Number(point.longitude), Number(point.latitude)], zoom: 14, essential: true });
    });
    row.append(info, button);
    list.append(row);
  }
}

// ADR-006: the dispatcher map must not reach a third-party origin unless the
// deployment explicitly opts in. Everything below runs only when the server has
// marked the container as enabled, so the default page makes no external request
// at all - not for the library, its stylesheet, tiles, glyphs or sprites.
function localMapStyle(){return {version:8,sources:{},layers:[{id:'background',type:'background',paint:{'background-color':'#07111f'}}]};}

function resolveMapStyleFromContainer(container, remote) {
  // Prefer server-injected dataset (Node self-host). On static CDN hosts (Vercel)
  // remote config from /api/v1/map/basemap-config applies. Client never hard-codes
  // a third-party tile host: same-origin proxy styles stay on OpsCore.
  const fromRemote = remote && remote.enabled === true && remote.styleUrl && remote.styleUrl !== 'local';
  const styleUrl = fromRemote ? String(remote.styleUrl).trim() : String(container?.dataset?.styleUrl || '').trim();
  const mode = fromRemote ? String(remote.mode || '') : String(container?.dataset?.mapMode || '');
  const label = fromRemote
    ? String(remote.providerLabel || 'OpsCore streets')
    : String(container?.dataset?.providerLabel || 'OpsCore streets');
  const attribution = fromRemote
    ? String(remote.attribution || '')
    : String(container?.dataset?.attribution || '');
  if (!styleUrl || styleUrl === 'local') {
    return { style: localMapStyle(), external: false, label: 'OpsCore local GIS · no basemap style', attribution: '' };
  }
  try {
    const parsed = new URL(styleUrl, window.location.origin);
    const sameOrigin = parsed.origin === window.location.origin;
    // Same-origin styles (including /api/v1/map/basemap-style) are privacy-preserving.
    if (sameOrigin) {
      return { style: parsed.pathname + parsed.search, external: false, label, attribution };
    }
    if (parsed.protocol !== 'https:') {
      return { style: localMapStyle(), external: false, label: 'OpsCore local GIS · invalid style URL rejected', attribution: '' };
    }
    // Browser-direct external style requires explicit server opt-in.
    const externalAllowed = mode === 'browser-direct' || String(container?.dataset?.externalAssets || '').trim().toLowerCase() === 'enabled';
    if (!externalAllowed) {
      return { style: localMapStyle(), external: false, label: 'OpsCore local GIS · external style blocked', attribution: '' };
    }
    return { style: parsed.href, external: true, label, attribution };
  } catch {
    return { style: localMapStyle(), external: false, label: 'OpsCore local GIS · style URL parse failed', attribution: '' };
  }
}

async function fetchBasemapConfig() {
  try {
    const response = await fetch('/api/v1/map/basemap-config', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

async function ensureMap() {
  if (state.map) return;
  const container = $('dispatcherMap');
  if (!maplibregl) {
    if (!document.querySelector('link[data-maplibre-stylesheet]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = '/vendor/maplibre-gl/6.20.0/maplibre-gl.css';
      link.dataset.maplibreStylesheet = '1';
      document.head.append(link);
    }
    maplibregl = await import('/vendor/maplibre-gl/6.20.0/maplibre-gl.mjs');
  }
  const remoteConfig = await fetchBasemapConfig();
  const resolved = resolveMapStyleFromContainer(container, remoteConfig);
  const attribution = $('mapAttribution');
  if (attribution) {
    const attributionText = String(resolved.attribution || container?.dataset?.attribution || '').trim();
    attribution.hidden = attributionText.length === 0;
    if (attributionText) attribution.textContent = attributionText;
  }
  const provider = $('mapProvider');
  if (provider) provider.textContent = resolved.label;

  // Keep the historical world overview start position. Application code fits
  // bounds when tenant features arrive; e2e acceptance also drives the camera.
  state.map = new maplibregl.Map({
    container,
    style: resolved.style,
    center: [0, 0],
    zoom: 1.2,
    attributionControl: true,
    cooperativeGestures: true,
    // Preserve the WebGL drawing buffer only in the isolated browser acceptance
    // context so screenshot-backed geometry assertions inspect rendered pixels.
    // Normal application sessions retain MapLibre's default buffer behavior.
    preserveDrawingBuffer: new URLSearchParams(window.location.search).get('e2e') === '1'
  });
  syncMapControlPositions();
  state.map.on('load', () => {
    if (state.map.getSource('technician-checkins')) return;
    state.map.addSource('technician-checkins', {
      type: 'geojson',
      data: { type: 'FeatureCollection', features: [] }
    });
    state.map.addLayer({
      id: 'technician-checkins',
      type: 'circle',
      source: 'technician-checkins',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 5, 12, 9, 16, 12],
        'circle-color': '#4de2ff',
        'circle-stroke-color': '#07111f',
        'circle-stroke-width': 2,
        'circle-opacity': 0.92
      }
    });
    state.map.addSource('fleet-telemetry', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
    state.map.addLayer({
      id: 'fleet-telemetry-points', type: 'circle', source: 'fleet-telemetry',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 6, 12, 10, 16, 13],
        'circle-color': '#f6b94b', 'circle-stroke-color': '#07111f',
        'circle-stroke-width': 2, 'circle-opacity': 0.96
      }
    });
    state.map.addSource('dispatcher-road-route', { type: 'geojson', data: state.routeFeature });
    state.map.addSource('dispatcher-h3-cells', { type: 'geojson', data: state.h3Features });
    state.map.addLayer({ id: 'dispatcher-h3-fill', type: 'fill', source: 'dispatcher-h3-cells', paint: { 'fill-color': '#22d3ee', 'fill-opacity': 0.12 } });
    state.map.addLayer({ id: 'dispatcher-h3-outline', type: 'line', source: 'dispatcher-h3-cells', paint: { 'line-color': '#22d3ee', 'line-width': 1.5, 'line-opacity': 0.85 } });
    state.map.addLayer({
      id: 'dispatcher-road-route-line',
      type: 'line',
      source: 'dispatcher-road-route',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': '#38bdf8', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3, 14, 6], 'line-opacity': 0.95 }
    });
    state.map.addSource('technician-trails', { type: 'geojson', data: state.technicianTrails });
    state.map.addLayer({ id: 'technician-trails', type: 'line', source: 'technician-trails', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-color': '#f6b94b', 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 2, 14, 4], 'line-opacity': 0.9 } });
    state.map.addLayer({ id: 'technician-trail-points', type: 'circle', source: 'technician-trails', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 5, 'circle-color': '#f6b94b', 'circle-stroke-color': '#1b160b', 'circle-stroke-width': 1.5 } });
    state.map.addSource('tenant-spatial-features', {
      type: 'geojson',
      data: state.spatialFeatures
    });
    state.map.addSource('tenant-operational-features', {
      type: 'geojson',
      data: state.operationalFeatures,
      cluster: true,
      clusterMaxZoom: 14,
      clusterRadius: 48
    });
    state.operationalSourceReady = true;
    state.map.addSource('tenant-geofences', { type: 'geojson', data: state.geofences });
    state.map.addLayer({ id: 'tenant-geofences-fill', type: 'fill', source: 'tenant-geofences', filter: ['in', ['geometry-type'], ['literal', ['Polygon', 'MultiPolygon']]], paint: { 'fill-color': '#f59e0b', 'fill-opacity': 0.10 } });
    state.map.addLayer({ id: 'tenant-geofences-outline', type: 'line', source: 'tenant-geofences', paint: { 'line-color': '#f59e0b', 'line-width': 2, 'line-dasharray': [2, 1], 'line-opacity': 0.95 } });
    state.map.addLayer({
      id: 'tenant-operational-clusters',
      type: 'circle',
      source: 'tenant-operational-features',
      filter: ['has', 'point_count'],
      paint: {
        'circle-color': '#16a34a',
        'circle-radius': ['step', ['get', 'point_count'], 14, 25, 18, 100, 24],
        'circle-stroke-color': '#052e16',
        'circle-stroke-width': 2
      }
    });
    state.map.addLayer({
      id: 'tenant-operational-cluster-count',
      type: 'symbol',
      source: 'tenant-operational-features',
      filter: ['has', 'point_count'],
      layout: {
        'text-field': ['get', 'point_count_abbreviated'],
        'text-size': 11
      },
      paint: {
        'text-color': '#f0fdf4'
      }
    });
    state.map.addLayer({
      id: 'tenant-operational-points',
      type: 'circle',
      source: 'tenant-operational-features',
      filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 5, 12, 8, 16, 11],
        'circle-color': '#22c55e',
        'circle-stroke-color': '#052e16',
        'circle-stroke-width': 2
      }
    });
    state.map.addLayer({
      id: 'tenant-spatial-polygons',
      type: 'fill',
      source: 'tenant-spatial-features',
      filter: ['==', ['geometry-type'], 'Polygon'],
      paint: { 'fill-color': '#8b7cff', 'fill-opacity': 0.16 }
    });
    state.map.addLayer({
      id: 'tenant-spatial-lines',
      type: 'line',
      source: 'tenant-spatial-features',
      filter: ['in', ['geometry-type'], ['literal', ['LineString', 'Polygon']]],
      paint: { 'line-color': '#a99cff', 'line-width': 2, 'line-opacity': 0.9 }
    });
    state.map.addLayer({
      id: 'tenant-spatial-points',
      type: 'circle',
      source: 'tenant-spatial-features',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 2, 4, 12, 7, 16, 10],
        'circle-color': '#b69cff',
        'circle-stroke-color': '#17132a',
        'circle-stroke-width': 2
      }
    });
    state.sourceReady = true;
    state.spatialSourceReady = true;
    state.operationalSourceReady = true;
    applyLayerVisibility();
    if ($('showH3Grid')?.checked) refreshH3Overlay();
    state.trailSourceReady = true;
    const trailToggle = $('showTechnicianTrails');
    if (trailToggle) trailToggle.disabled = false;
    state.map.on('click', 'fleet-telemetry-points', event => {
      const feature=event.features?.[0];if(!feature)return;
      new maplibregl.Popup({closeButton:true,closeOnClick:true}).setLngLat(feature.geometry.coordinates).setDOMContent(createFleetPopup(feature)).addTo(state.map);
    });
    state.map.on('mouseenter','fleet-telemetry-points',()=>{state.map.getCanvas().style.cursor='pointer';});
    state.map.on('mouseleave','fleet-telemetry-points',()=>{state.map.getCanvas().style.cursor='';});
    state.map.on('click', 'technician-checkins', event => {
      const feature = event.features?.[0];
      if (!feature) return;
      new maplibregl.Popup({ closeButton: true, closeOnClick: true })
        .setLngLat(feature.geometry.coordinates)
        .setDOMContent(createPopup(feature))
        .addTo(state.map);
    });
    state.map.on('mouseenter', 'technician-checkins', () => { state.map.getCanvas().style.cursor = 'pointer'; });
    state.map.on('mouseleave', 'technician-checkins', () => { state.map.getCanvas().style.cursor = ''; });
    updateMapPoints();
    refreshSpatialFeatures();
    refreshGeofences();
    if ($('showTechnicianTrails')?.checked) refreshTechnicianTrails();
  });
  state.map.on('error', event => {
    if (event?.error) message('Map style or tile service is unavailable. Recorded data remains protected; retry or switch the configured style provider.', 'warning');
  });
  state.map.on('moveend', scheduleSpatialRefresh);
}
function applyLayerVisibility() {
  if (!state.map) return;
  const groups = [
    { ids: ['technician-checkins'], visible: state.showCheckins },
    { ids: ['fleet-telemetry-points'], visible: state.showFleetTelemetry },
    { ids: ['tenant-spatial-polygons', 'tenant-spatial-lines', 'tenant-spatial-points'], visible: state.showSpatialFeatures },
    { ids: ['tenant-operational-clusters', 'tenant-operational-cluster-count', 'tenant-operational-points'], visible: state.showOperationalLayer },
    { ids: ['tenant-geofences-fill', 'tenant-geofences-outline'], visible: state.showGeofences }
  ];
  for (const group of groups) {
    for (const id of group.ids) {
      if (state.map.getLayer(id)) {
        state.map.setLayoutProperty(id, 'visibility', group.visible ? 'visible' : 'none');
      }
    }
  }
}

function updateMapPoints() {
  if (!state.sourceReady || !state.map) return;
  const source = state.map.getSource('technician-checkins');
  source.setData({ type: 'FeatureCollection', features: state.points.map(pointFeature) });
  state.map.getSource('fleet-telemetry')?.setData({type:'FeatureCollection',features:state.fleetPoints.map(fleetPointFeature)});
  const allPoints=[...state.points,...state.fleetPoints];
  if (allPoints.length) {
    const bounds = new maplibregl.LngLatBounds();
    allPoints.forEach(point => bounds.extend([Number(point.longitude), Number(point.latitude)]));
    state.map.fitBounds(bounds, { padding: 72, maxZoom: 13, duration: 500 });
  }
}


function currentViewportQueries() {
  if (!state.map) return null;
  return buildViewportQueries(state.map.getBounds());
}

async function refreshSpatialFeatures() {
  if (!state.map || !state.spatialSourceReady) return;
  // Advance the sequence before validating the new bounds so a pending response
  // for the previous viewport can never repopulate an invalid/currently stale view.
  const sequence = ++state.viewportSequence;
  const queries = currentViewportQueries();
  if (!queries?.length) {
    state.spatialFeatures = { type: 'FeatureCollection', features: [] };
    state.operationalFeatures = emptyOperationalCollection();
    const source = state.map.getSource('tenant-spatial-features');
    if (source) source.setData(state.spatialFeatures);
    state.map?.getSource('tenant-operational-features')?.setData(state.operationalFeatures);
    applyLayerVisibility();
    const countNode = $('spatialFeatureCount');
    if (countNode) countNode.textContent = 'GIS viewport unavailable';
    const operationalCountNode = $('operationalFeatureCount');
    if (operationalCountNode) operationalCountNode.textContent = 'Operational layer cleared';
    message('The current map does not have a valid geographic viewport.', 'warning');
    return;
  }
  try {
    state.viewportRequestCount += queries.length;
    const responses = await Promise.all(
      queries.map(query => request('/api/v1/map/viewport?' + query.toString()))
    );
    if (sequence !== state.viewportSequence) return;
    state.lastAppliedViewportSequence = sequence;

    // Each antimeridian half is independently tenant-authorized by the server.
    // Stable feature IDs are deduplicated and the global cap is retained.
    const boundedRows = mergeViewportFeatureRows(responses, 1000);
    // Spatial layer is authoritative for signed GIS geometry. Always apply it first
    // so operational projection failures can never blank the PostGIS canvas.
    state.spatialFeatures = toSpatialFeatureCollection(boundedRows);
    const spatialSource = state.map.getSource('tenant-spatial-features');
    if (spatialSource) spatialSource.setData(state.spatialFeatures);

    // Operational layer is fed from the full viewport payload: sites table rows,
    // PostGIS spatial_features for the six operational entity types, and
    // work-order coordinates derived from authorized check-ins.
    const operationalSequence = ++state.operationalSequence;
    const operationalSource = collectOperationalSourceFromViewportResponses(responses);
    const projected = projectOperationalCollection(operationalSource, {
      featureCeiling: 1000,
      sequence: operationalSequence
    });
    if (shouldApplyProjectionResponse(projected.meta.sequence, state.operationalSequence)) {
      const privacy = assertProjectionPrivacy(projected);
      state.operationalFeatures = privacy.ok
        ? { type: 'FeatureCollection', features: projected.features }
        : emptyOperationalCollection();
      state.lastAppliedOperationalSequence = operationalSequence;
      state.map?.getSource('tenant-operational-features')?.setData(state.operationalFeatures);
      const operationalCountNode = $('operationalFeatureCount');
      if (operationalCountNode) {
        const byType = projected.meta.acceptedByType || {};
        const typeSummary = Object.entries(byType)
          .filter(([, count]) => count > 0)
          .map(([type, count]) => type + ':' + count)
          .join(' ');
        operationalCountNode.textContent = state.operationalFeatures.features.length
          ? (state.operationalFeatures.features.length + ' operational features' + (typeSummary ? ' (' + typeSummary + ')' : ''))
          : 'No operational coordinates in view';
      }
    }
    applyLayerVisibility();
    const count = state.spatialFeatures.features.length;
    const countNode = $('spatialFeatureCount');
    if (countNode) countNode.textContent = count + ' authorized GIS features';
    if (responses.every(data => data?.spatialFeatures === undefined)) {
      message('Technician check-ins are loaded. The signed GIS feature layer is not enabled for this deployment.', 'neutral');
    } else {
      message(count
        ? 'Showing tenant-authorized spatial features for the visible map area. Technician check-ins remain recorded appointment events.'
        : 'No tenant-authorized spatial features intersect this map area. No sample geometry is displayed.');
    }
  } catch (error) {
    if (sequence !== state.viewportSequence) return;
    state.spatialFeatures = { type: 'FeatureCollection', features: [] };
    state.operationalFeatures = emptyOperationalCollection();
    const source = state.map.getSource('tenant-spatial-features');
    if (source) source.setData(state.spatialFeatures);
    state.map?.getSource('tenant-operational-features')?.setData(state.operationalFeatures);
    const countNode = $('spatialFeatureCount');
    if (countNode) countNode.textContent = 'GIS layer unavailable';
    message(error.status === 401
      ? 'GIS layer requires an authenticated session.'
      : error.status === 403
        ? 'Your role is not authorized to read this GIS viewport.'
        : 'Technician check-ins remain separate; the signed GIS viewport could not be loaded.', 'warning');
  }
}


async function refreshGeofences() {
  const sequence = ++state.geofenceSequence;
  const count = $('geofenceCount');
  try {
    const payload = await request('/api/v1/geofences');
    if (sequence !== state.geofenceSequence) return;
    const rows = Array.isArray(payload) ? payload : Array.isArray(payload?.geofences) ? payload.geofences : Array.isArray(payload?.items) ? payload.items : [];
    const safeRows = rows.filter(row => row && row.enabled !== false && row.geometry && typeof row.geometry === 'object')
      .map(row => ({ id: safe(row.id), entityType: 'geofence', featureKey: safe(row.name || row.id), geometry: row.geometry }));
    state.geofences = toSpatialFeatureCollection(safeRows);
    state.map?.getSource('tenant-geofences')?.setData(state.geofences);
    if (count) count.textContent = state.geofences.features.length + ' tenant geofences';
    applyLayerVisibility();
  } catch (error) {
    if (sequence !== state.geofenceSequence) return;
    state.geofences = { type: 'FeatureCollection', features: [] };
    state.map?.getSource('tenant-geofences')?.setData(state.geofences);
    if (count) count.textContent = 'Geofences unavailable';
    message(error.status === 401 ? 'Sign in to view tenant geofences.' : error.status === 403 ? 'Your role is not authorized to view geofences.' : 'Tenant geofence boundaries could not be loaded. No sample geometry is displayed.', 'warning');
  }
}

async function refreshTechnicianTrails() {
  const toggle = $('showTechnicianTrails');
  const count = $('trailFeatureCount');
  if (!toggle?.checked) {
    state.trailSequence++;
    state.technicianTrails = { type: 'FeatureCollection', features: [] };
    const source = state.map?.getSource('technician-trails');
    if (source) source.setData(state.technicianTrails);
    if (count) count.textContent = 'Trail layer off';
    return;
  }
  if (!state.map || !state.trailSourceReady) {
    if (count) count.textContent = 'Map renderer unavailable';
    message('Foreground trail records are stored, but this deployment has no enabled map renderer.', 'warning');
    return;
  }
  const sequence = ++state.trailSequence;
  if (count) count.textContent = 'Loading GPS trails…';
  try {
    const payload = await request('/api/v1/technicians/trail.geojson?limit=5000');
    if (sequence !== state.trailSequence || !toggle.checked) return;
    state.lastAppliedTrailSequence = sequence;
    state.technicianTrails = validateTechnicianTrailCollection(payload);
    state.map.getSource('technician-trails').setData(state.technicianTrails);
    const featureCount = state.technicianTrails.features.length;
    const pointCount = state.technicianTrails.features.reduce((sum, feature) => sum + Number(feature.properties.pointCount || 1), 0);
    if (count) count.textContent = featureCount + ' technician paths · ' + pointCount + ' points';
    message(featureCount
      ? 'Showing persisted foreground GPS trails returned by the tenant-scoped API. This is not background tracking or road routing.'
      : 'No authorized foreground GPS trail points are currently available. No sample paths are displayed.');
  } catch (error) {
    if (sequence !== state.trailSequence) return;
    state.technicianTrails = { type: 'FeatureCollection', features: [] };
    state.map.getSource('technician-trails')?.setData(state.technicianTrails);
    if (count) count.textContent = 'GPS trail unavailable';
    message(error.status === 401
      ? 'Sign in to view technician GPS trails.'
      : error.status === 403
        ? 'Your role is not authorized to view these GPS trails.'
        : 'The tenant-scoped GPS trail request failed. No fallback or sample route is displayed.', 'warning');
  }
}

function scheduleSpatialRefresh() {
  if (state.viewportTimer) clearTimeout(state.viewportTimer);
  state.viewportTimer = setTimeout(() => { refreshSpatialFeatures(); }, 250);
}

async function refresh() {
  $('refreshMap').disabled = true;
  $('dataState').textContent = 'Refreshing';
  message('Checking authenticated session and requesting tenant-scoped check-in records…');
  try {
    await request('/api/v1/me');
    $('authState').textContent = 'Authenticated session';
    const data = await request('/api/v1/dispatcher-map/v2');
    state.points = (Array.isArray(data.points) ? data.points : []).filter(validPoint);
    state.fleetPoints = (Array.isArray(data.fleetPoints) ? data.fleetPoints : []).filter(validPoint);
    renderFleetList(state.fleetPoints);
    state.routeSequence++;
    state.routeFeature = { type: 'FeatureCollection', features: [] };
    state.map?.getSource('dispatcher-road-route')?.setData(state.routeFeature);
    renderList(state.points);
    $('dataState').textContent = state.points.length + ' technician check-ins · ' + state.fleetPoints.length + ' fresh fleet positions';
    try {
      await ensureMap();
      updateMapPoints();
      await refreshH3Overlay();
      await refreshSpatialFeatures();
      if ($('showTechnicianTrails')?.checked) await refreshTechnicianTrails();
    } catch (_) {
      message('Map renderer or tile provider is unavailable. The authenticated record list remains available; no substitute map or pins are shown.', 'warning');
    }
  } catch (error) {
    state.points = [];
    state.fleetPoints = [];
    renderList([]);
    renderFleetList([]);
    $('authState').textContent = error.status === 401 ? 'Sign-in required' : error.status === 403 ? 'Role not authorized' : 'Access unavailable';
    $('dataState').textContent = 'No data';
    message(error.status === 401
      ? 'Sign in through the OpsCore Control Plane, then return to this page.'
      : error.status === 403
        ? 'Your current role is not authorized to view technician check-in coordinates.'
        : 'The authenticated map data could not be loaded. No local or sample records are displayed.', 'warning');
  } finally {
    $('refreshMap').disabled = false;
  }
}

$('showFleetTelemetry')?.addEventListener('change',event=>{state.showFleetTelemetry=Boolean(event.currentTarget.checked);applyLayerVisibility();});
$('showCheckins')?.addEventListener('change', event => {
  state.showCheckins = Boolean(event.currentTarget.checked);
  applyLayerVisibility();
});
$('showSpatialFeatures')?.addEventListener('change', event => {
  state.showSpatialFeatures = Boolean(event.currentTarget.checked);
  applyLayerVisibility();
});
$('showGeofences')?.addEventListener('change', event => {
  state.showGeofences = Boolean(event.currentTarget.checked);
  applyLayerVisibility();
});
$('showOperationalLayer')?.addEventListener('change', event => {
  state.showOperationalLayer = Boolean(event.currentTarget.checked);
  applyLayerVisibility();
});
$('refreshMap').addEventListener('click', refresh);
$('showTechnicianTrails')?.addEventListener('change', refreshTechnicianTrails);
$('placeSearchBtn')?.addEventListener('click', () => { runPlaceSearch(); });
  $('placeSearch')?.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); runPlaceSearch(); } });
  $('calculateRoute')?.addEventListener('click', calculateRoadRoute);
$('showH3Grid')?.addEventListener('change', refreshH3Overlay);
$('h3Resolution')?.addEventListener('change', refreshH3Overlay);
$('open3DWorld')?.addEventListener('click', open3DWorldView);
refresh();


async function runPlaceSearch() {
  const input = $('placeSearch');
  const status = $('placeSearchStatus');
  const list = $('placeSearchResults');
  const q = String(input?.value || '').trim();
  if (list) list.innerHTML = '';
  if (!q) {
    if (status) status.textContent = 'Enter a place name to search.';
    return;
  }
  if (status) status.textContent = 'Searching…';
  try {
    const data = await request('/api/v1/map/geocode?q=' + encodeURIComponent(q));
    const features = Array.isArray(data?.features) ? data.features : [];
    if (!features.length) {
      if (status) status.textContent = 'No places found.';
      return;
    }
    if (status) status.textContent = features.length + ' place(s) found.';
    for (const feature of features) {
      const name = feature.properties?.placeName || 'Place';
      const coords = feature.geometry?.coordinates;
      const li = document.createElement('li');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = name;
      btn.addEventListener('click', () => {
        if (!state.map || !Array.isArray(coords) || coords.length < 2) return;
        state.map.flyTo({ center: coords, zoom: Math.max(state.map.getZoom(), 12) });
      });
      li.append(btn);
      list?.append(li);
    }
  } catch (error) {
    if (status) {
      status.textContent = error.status === 401
        ? 'Sign in to search places.'
        : error.status === 503
          ? 'Place search is not configured on this deployment.'
          : 'Place search failed (' + (error.message || 'request failed') + ').';
    }
  }
}

