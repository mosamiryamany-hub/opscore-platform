'use strict';

const MAP_UPSTREAM_HOSTS = Object.freeze([
  'api.maptiler.com',
  'tiles.openfreemap.org'
]);
const ALLOWED_HOSTS = new Set(MAP_UPSTREAM_HOSTS);

function normalizeMapPath(reqUrl) {
  const raw = String(reqUrl && reqUrl.pathname || '').replace(/^\/api\/v1\/map\/upstream\//, '');
  if (!raw) return null;
  let decoded;
  try {
    decoded = raw.split('/').map(segment => decodeURIComponent(segment)).join('/');
  } catch {
    return null;
  }
  if (!decoded || decoded.includes('..') || decoded.includes('\\') ||
      decoded.includes('//') || /[\u0000-\u001f\u007f]/.test(decoded)) return null;
  if (!/^[A-Za-z0-9._/ ,+@-]+$/.test(decoded)) return null;
  return decoded;
}

function encodePath(pathname) {
  return pathname.split('/').map(segment => encodeURIComponent(segment)).join('/');
}

function validTilePath(pathname) {
  const match = /^(\d{1,2})\/(\d{1,7})\/(\d{1,7})(?:\.pbf)?$/.exec(pathname);
  if (!match) return false;
  const zoom = Number(match[1]);
  const x = Number(match[2]);
  const y = Number(match[3]);
  if (!Number.isSafeInteger(zoom) || zoom > 22) return false;
  const edge = 2 ** zoom;
  return Number.isSafeInteger(x) && Number.isSafeInteger(y) && x < edge && y < edge;
}

function validGlyphPath(rest) {
  const parts = rest.split('/');
  return parts.length === 2 &&
    /^[A-Za-z0-9 ,+._-]{1,160}$/.test(parts[0]) &&
    /^\d{1,4}-\d{1,4}\.pbf$/.test(parts[1]);
}

function validSpriteSuffix(suffix) {
  return /^(?:\.json|\.png|@2x\.json|@2x\.png)?$/.test(suffix);
}

function resolveMapUpstreamTarget(reqUrl, apiKey = '') {
  const key = String(apiKey || '').trim();
  const params = reqUrl && reqUrl.searchParams;
  if (!params) return null;
  for (const name of params.keys()) {
    if (name !== 'provider') return null;
  }
  const requestedProvider = String(params.get('provider') || '').trim().toLowerCase();
  const provider = requestedProvider || (key ? 'maptiler' : 'openfreemap');
  const pathname = normalizeMapPath(reqUrl);
  if (!pathname) return null;

  if (provider === 'maptiler') {
    if (!key || !/^[A-Za-z0-9_-]{10,128}$/.test(key)) return null;
    if (pathname === 'tiles.json') {
      return 'https://api.maptiler.com/tiles/v3/tiles.json?key=' + encodeURIComponent(key);
    }
    if (pathname.startsWith('glyphs/')) {
      const rest = pathname.slice('glyphs/'.length);
      if (!validGlyphPath(rest)) return null;
      return 'https://api.maptiler.com/fonts/' + encodePath(rest) + '?key=' + encodeURIComponent(key);
    }
    if (pathname.startsWith('sprite/general')) {
      const suffix = pathname.slice('sprite/general'.length);
      if (!validSpriteSuffix(suffix)) return null;
      return 'https://api.maptiler.com/sprites/general/sprite' + suffix + '?key=' + encodeURIComponent(key);
    }
    if (pathname.startsWith('sprite/sprite')) {
      const suffix = pathname.slice('sprite/sprite'.length);
      if (!validSpriteSuffix(suffix)) return null;
      return 'https://api.maptiler.com/maps/streets-v2/sprite' + suffix + '?key=' + encodeURIComponent(key);
    }
    if (validTilePath(pathname)) {
      return 'https://api.maptiler.com/tiles/v3/' + pathname.replace(/\.pbf$/, '') + '.pbf?key=' + encodeURIComponent(key);
    }
    return null;
  }

  if (provider === 'openfreemap') {
    if (pathname === 'tiles.json') return 'https://tiles.openfreemap.org/planet';
    if (pathname.startsWith('glyphs/')) {
      const rest = pathname.slice('glyphs/'.length);
      if (!validGlyphPath(rest)) return null;
      return 'https://tiles.openfreemap.org/fonts/' + encodePath(rest);
    }
    if (pathname.startsWith('sprite/sprite')) {
      const suffix = pathname.slice('sprite/sprite'.length);
      if (!validSpriteSuffix(suffix)) return null;
      return 'https://tiles.openfreemap.org/sprites/ofm_f384/sprite' + suffix;
    }
    if (validTilePath(pathname)) {
      return 'https://tiles.openfreemap.org/planet/' + pathname.replace(/\.pbf$/, '') + '.pbf';
    }
  }
  return null;
}

function isAllowedMapUpstreamHost(hostname) {
  return ALLOWED_HOSTS.has(String(hostname || '').toLowerCase());
}

module.exports = {
  MAP_UPSTREAM_HOSTS,
  isAllowedMapUpstreamHost,
  resolveMapUpstreamTarget
};
