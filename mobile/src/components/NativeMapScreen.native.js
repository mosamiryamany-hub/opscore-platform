import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Alert, StyleSheet, Text, TouchableOpacity, View} from 'react-native';
import * as Location from 'expo-location';
import {Camera, CircleLayer, FillLayer, LineLayer, Map, ShapeSource, UserLocation} from '@maplibre/maplibre-react-native';
import {api} from '../api';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/liberty';
const INITIAL_CENTER = [0, 0];
const EMPTY = {type: 'FeatureCollection', features: []};

function featureCollection(rows) {
  return {
    type: 'FeatureCollection',
    features: (Array.isArray(rows) ? rows : []).filter(row => row?.geometry).map(row => ({
      type: 'Feature',
      id: String(row.id || row.featureId || ''),
      geometry: row.geometry,
      properties: {
        entityType: String(row.entityType || ''),
        entityId: String(row.entityId || row.entity_id || ''),
        featureKey: String(row.featureKey || row.feature_key || '')
      }
    }))
  };
}

function boundsFromViewState(viewState) {
  const bounds = viewState?.bounds;
  if (!bounds) return null;
  const west = Number(bounds[0]?.[0] ?? bounds[0]);
  const south = Number(bounds[0]?.[1] ?? bounds[1]);
  const east = Number(bounds[1]?.[0] ?? bounds[2]);
  const north = Number(bounds[1]?.[1] ?? bounds[3]);
  if (![west, south, east, north].every(Number.isFinite) || west >= east || south >= north) return null;
  return {west, south, east, north};
}

export default function NativeMapScreen({onBack}) {
  const mapRef = useRef(null);
  const requestSequence = useRef(0);
  const timer = useRef(null);
  const [features, setFeatures] = useState(EMPTY);
  const [status, setStatus] = useState('Loading signed GIS viewport…');
  const [selected, setSelected] = useState(null);
  const [center, setCenter] = useState(INITIAL_CENTER);

  useEffect(() => () => timer.current && clearTimeout(timer.current), []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const permission = await Location.requestForegroundPermissionsAsync();
        if (permission.status !== 'granted') return;
        const location = await Location.getCurrentPositionAsync({accuracy: Location.Accuracy.Balanced});
        if (mounted && Number.isFinite(location.coords.longitude) && Number.isFinite(location.coords.latitude)) {
          setCenter([location.coords.longitude, location.coords.latitude]);
        }
      } catch {
        // The map remains usable without location permission.
      }
    })();
    return () => { mounted = false; };
  }, []);

  const loadViewport = useCallback(async viewState => {
    const bounds = boundsFromViewState(viewState);
    if (!bounds) return;
    const sequence = ++requestSequence.current;
    setStatus('Loading tenant-authorized GIS features…');
    try {
      const result = await api.mapViewport(bounds);
      if (sequence !== requestSequence.current) return;
      const next = featureCollection(result?.spatialFeatures);
      setFeatures(next);
      setStatus(next.features.length ? `${next.features.length} authorized features` : 'No authorized features in this viewport');
    } catch (error) {
      if (sequence !== requestSequence.current) return;
      setFeatures(EMPTY);
      setStatus(error?.status === 403 ? 'GIS access denied for this role' : 'GIS viewport unavailable');
    }
  }, []);

  const onRegionDidChange = useCallback(async () => {
    if (!mapRef.current) return;
    const viewState = await mapRef.current.getViewState();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => loadViewport(viewState), 250);
  }, [loadViewport]);

  const onFeaturePress = useCallback(event => {
    const feature = event?.features?.[0];
    if (!feature) return;
    const entityId = feature.properties?.entityId;
    setSelected({
      id: String(feature.id || ''),
      entityType: String(feature.properties?.entityType || 'feature'),
      entityId: entityId ? String(entityId) : ''
    });
  }, []);

  const camera = useMemo(() => ({centerCoordinate: center, zoomLevel: center[0] === 0 && center[1] === 0 ? 1.2 : 12}), [center]);

  return (
    <View style={styles.root}>
      <Map
        ref={mapRef}
        style={styles.map}
        mapStyle={STYLE_URL}
        attributionEnabled
        logoEnabled
        onDidFinishLoadingMap={onRegionDidChange}
        onRegionDidChange={onRegionDidChange}
      >
        <Camera {...camera} />
        <UserLocation visible showsUserHeadingIndicator />
        <ShapeSource id="tenant-spatial-features" shape={features} onPress={onFeaturePress}>
          <FillLayer id="tenant-spatial-polygons" filter={['==', ['geometry-type'], 'Polygon']} style={{fillColor: '#8b7cff', fillOpacity: 0.16}} />
          <LineLayer id="tenant-spatial-lines" filter={['in', ['geometry-type'], 'LineString', 'Polygon']} style={{lineColor: '#a99cff', lineWidth: 2, lineOpacity: 0.9}} />
          <CircleLayer id="tenant-spatial-points" filter={['==', ['geometry-type'], 'Point']} style={{circleColor: '#b69cff', circleRadius: 7, circleStrokeColor: '#17132a', circleStrokeWidth: 2}} />
        </ShapeSource>
      </Map>
      <View style={styles.overlay} pointerEvents="box-none">
        <View style={styles.status}><Text style={styles.statusText}>{status}</Text><Text style={styles.attribution}>© OpenStreetMap contributors · OpenFreeMap</Text></View>
        {selected ? <View style={styles.selected}><Text style={styles.selectedTitle}>Selected GIS feature</Text><Text style={styles.selectedText}>{selected.entityType} · {selected.entityId || selected.id || 'No operational record id'}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel="Dismiss selected GIS feature" style={styles.dismissButton} onPress={() => setSelected(null)}><Text style={styles.dismiss}>Dismiss</Text></TouchableOpacity></View> : null}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Back" style={styles.back} onPress={onBack}><Text style={styles.backText}>Back</Text></TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#04060F'},
  map: {flex: 1},
  overlay: {position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, padding: 14},
  status: {alignSelf: 'stretch', backgroundColor: '#07111fE8', borderRadius: 12, padding: 10, marginTop: 4},
  statusText: {color: '#F0F6FC', fontWeight: '800'},
  attribution: {color: '#A8B8CE', fontSize: 10, marginTop: 4},
  selected: {alignSelf: 'stretch', backgroundColor: '#0B1324F2', borderRadius: 12, padding: 12, marginTop: 8},
  selectedTitle: {color: '#4DE2FF', fontWeight: '900'},
  selectedText: {color: '#F0F6FC', marginTop: 4},
  dismissButton: {minHeight: 48, minWidth: 48, alignSelf: 'flex-end', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 8, marginTop: 8},
  dismiss: {color: '#4DE2FF', fontWeight: '800'},
  back: {minHeight: 48, minWidth: 48, alignSelf: 'flex-start', marginTop: 'auto', backgroundColor: '#0B1324F2', borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11, justifyContent: 'center', alignItems: 'center'},
  backText: {color: '#F0F6FC', fontWeight: '900'}
});
