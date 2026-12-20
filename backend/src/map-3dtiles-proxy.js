'use strict';
const https = require('node:https');
const net = require('node:net');
const path = require('node:path');
const { assertOsrmHostResolvesSafely } = require('./firewall');
const MAX_TILE_BYTES = 64 * 1024 * 1024;
const ALLOWED_EXTENSIONS = new Set(['.json','.subtree','.glb','.gltf','.b3dm','.cmpt','.pnts','.i3dm','.bin','.png','.jpg','.jpeg','.webp','.ktx2']);
const ALLOWED_CONTENT_TYPES = new Set(['application/json','application/octet-stream','model/gltf-binary','model/gltf+json','image/png','image/jpeg','image/webp','image/ktx2','application/vnd.quantized-mesh']);
function normalize3DTileResourcePath(raw) {
  let decoded;
  try { decoded = decodeURIComponent(String(raw || '')); } catch { throw new Error('MAP_3D_TILES_PATH_INVALID'); }
  if (!decoded || decoded.length > 512 || decoded.startsWith('/') || decoded.includes('\\') || /[?#\u0000-\u001f]/.test(decoded)) throw new Error('MAP_3D_TILES_PATH_INVALID');
  const parts = decoded.split('/');
  if (parts.some(part => !part || part === '.' || part === '..' || !/^[A-Za-z0-9_.-]{1,128}$/.test(part))) throw new Error('MAP_3D_TILES_PATH_INVALID');
  const extension = require('node:path').extname(parts[parts.length - 1]).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(extension)) throw new Error('MAP_3D_TILES_TYPE_FORBIDDEN');
  return parts.join('/');
}
function rewrite3DTileUris(document, resourcePath) {
  const base = path.posix.dirname(resourcePath);
  const visit = value => {
    if (Array.isArray(value)) return value.map(visit);
    if (!value || typeof value !== 'object') return value;
    for (const [key, child] of Object.entries(value)) {
      if (['uri', 'url', 'subtreeUri'].includes(key) && typeof child === 'string') {
        if (/^(?:https?:|data:|blob:)/i.test(child)) throw new Error('MAP_3D_TILES_EXTERNAL_URI_FORBIDDEN');
        const relative = child.startsWith('/') ? child.slice(1) : path.posix.normalize(path.posix.join(base, child));
        const normalized = relative.startsWith('world/3d-tiles/') ? relative.slice('world/3d-tiles/'.length) : relative;
        value[key] = '/api/v1/dispatcher-map/v2?tile=' + encodeURIComponent(normalize3DTileResourcePath(normalized));
      } else {
        value[key] = visit(child);
      }
    }
    return value;
  };
  return visit(document);
}
function proxy3DTilesRequest(req, res, origin, rawPath) {
  return (async () => {
    if (!String(origin || '').trim()) throw new Error('MAP_3D_TILES_NOT_CONFIGURED');
    const relativePath = normalize3DTileResourcePath(rawPath);
    const resolved = await assertOsrmHostResolvesSafely(origin);
    const target = resolved.url || resolved;
    const address = resolved.address || target.hostname;
    const requestPath = '/world/3d-tiles/' + relativePath;
    const range = String(req.headers.range || '');
    if (range && !/^bytes=\d*-\d*(,\d*-\d*)?$/.test(range)) throw new Error('MAP_3D_TILES_RANGE_INVALID');
    const upstream = await new Promise((resolve, reject) => {
      const request = https.request({
        hostname: target.hostname, port: target.port || 443, path: requestPath, method: 'GET', servername: target.hostname,
        lookup: (host, options, callback) => callback(null, address, net.isIP(address)),
        headers: { accept: 'application/json, application/octet-stream, model/gltf-binary, model/gltf+json, image/*', ...(range ? { range } : {}) }
      }, response => resolve(response));
      request.setTimeout(15000, () => request.destroy(new Error('MAP_3D_TILES_TIMEOUT')));
      request.on('error', reject);
      request.end();
    });
    if (![200,206].includes(Number(upstream.statusCode))) {
      upstream.resume();
      if (upstream.statusCode === 404) throw new Error('MAP_3D_TILES_NOT_FOUND');
      throw new Error('MAP_3D_TILES_UPSTREAM_FAILED');
    }
    const contentType = String(upstream.headers['content-type'] || 'application/octet-stream').split(';')[0].trim().toLowerCase();
    if (!ALLOWED_CONTENT_TYPES.has(contentType)) { upstream.destroy(); throw new Error('MAP_3D_TILES_CONTENT_TYPE_FORBIDDEN'); }
    const contentLength = Number(upstream.headers['content-length'] || 0);
    if (Number.isFinite(contentLength) && contentLength > MAX_TILE_BYTES) { upstream.destroy(); throw new Error('MAP_3D_TILES_TOO_LARGE'); }
    if (contentType === 'application/json') {
      const chunks = [];
      let received = 0;
      upstream.on('data', chunk => {
        received += chunk.length;
        if (received > 4 * 1024 * 1024) upstream.destroy(new Error('MAP_3D_TILES_TOO_LARGE'));
        else chunks.push(chunk);
      });
      upstream.on('end', () => {
        if (res.headersSent || res.destroyed) return;
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const rewritten = rewrite3DTileUris(parsed, relativePath);
          const body = Buffer.from(JSON.stringify(rewritten));
          if (body.length > 4 * 1024 * 1024) throw new Error('MAP_3D_TILES_TOO_LARGE');
          res.writeHead(200, { 'content-type':'application/json; charset=utf-8', 'content-length':String(body.length), 'cache-control':'public, max-age=300', 'x-content-type-options':'nosniff', 'cross-origin-resource-policy':'same-origin', 'content-security-policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'" });
          res.end(body);
        } catch (error) {
          if (!res.headersSent) {
            const status = error.message === 'MAP_3D_TILES_TOO_LARGE' ? 413 : 502;
            res.writeHead(status, { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', 'x-content-type-options':'nosniff' });
            res.end(JSON.stringify({ error:{ code:error.message || 'MAP_3D_TILES_JSON_INVALID' } }));
          }
        }
      });
      upstream.on('error', error => { if (!res.headersSent && !res.destroyed) { res.writeHead(502, {'content-type':'application/json','cache-control':'no-store'}); res.end(JSON.stringify({error:{code:error.message||'MAP_3D_TILES_UPSTREAM_FAILED'}})); } });
      return;
    }
    const headers = {
      'content-type': contentType, 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff',
      'cross-origin-resource-policy': 'same-origin', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
    };
    if (upstream.headers['content-length']) headers['content-length'] = upstream.headers['content-length'];
    if (upstream.headers['content-range']) headers['content-range'] = upstream.headers['content-range'];
    if (upstream.headers['accept-ranges']) headers['accept-ranges'] = upstream.headers['accept-ranges'];
    res.writeHead(Number(upstream.statusCode), headers);
    let received = 0;
    upstream.on('data', chunk => { received += chunk.length; if (received > MAX_TILE_BYTES) { upstream.destroy(new Error('MAP_3D_TILES_TOO_LARGE')); res.destroy(); } });
    upstream.pipe(res);
  })().catch(error => {
    if (res.headersSent || res.destroyed) return;
    const code = String(error?.message || 'MAP_3D_TILES_UPSTREAM_FAILED');
    const status = code === 'MAP_3D_TILES_NOT_CONFIGURED' ? 503 : code === 'MAP_3D_TILES_NOT_FOUND' ? 404 : code === 'MAP_3D_TILES_PATH_INVALID' || code === 'MAP_3D_TILES_TYPE_FORBIDDEN' || code === 'MAP_3D_TILES_RANGE_INVALID' ? 400 : code === 'MAP_3D_TILES_TOO_LARGE' ? 413 : 502;
    res.writeHead(status, { 'content-type':'application/json; charset=utf-8', 'cache-control':'no-store', 'x-content-type-options':'nosniff', 'content-security-policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'" });
    res.end(JSON.stringify({ error: { code } }));
  });
}
module.exports = { normalize3DTileResourcePath, rewrite3DTileUris, proxy3DTilesRequest, MAX_TILE_BYTES };
