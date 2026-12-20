'use strict';
const https = require('node:https');
const net = require('node:net');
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
module.exports = { normalize3DTileResourcePath, proxy3DTilesRequest, MAX_TILE_BYTES };
