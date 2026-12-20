'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {normalize3DTileResourcePath,rewrite3DTileUris}=require('../src/map-3dtiles-proxy');
test('3D Tiles proxy allows only safe relative tile paths and supported content extensions',()=>{
  assert.equal(normalize3DTileResourcePath('tiles/0/1.glb'),'tiles/0/1.glb');
  assert.equal(normalize3DTileResourcePath('tileset.json'),'tileset.json');
  assert.throws(()=>normalize3DTileResourcePath('../secret.json'),{message:'MAP_3D_TILES_PATH_INVALID'});
  assert.throws(()=>normalize3DTileResourcePath('%2e%2e/secret.json'),{message:'MAP_3D_TILES_PATH_INVALID'});
  assert.throws(()=>normalize3DTileResourcePath('https://evil.example/tileset.json'),{message:'MAP_3D_TILES_PATH_INVALID'});
  assert.throws(()=>normalize3DTileResourcePath('tiles/worker.js'),{message:'MAP_3D_TILES_TYPE_FORBIDDEN'});
  assert.throws(()=>normalize3DTileResourcePath('tiles/0.glb?x=1'),{message:'MAP_3D_TILES_PATH_INVALID'});
});

test('3D Tiles manifests rewrite relative content and subtree URIs through the authenticated same-origin route',()=>{
  const manifest=rewrite3DTileUris({root:{content:{uri:'tiles/0.glb'},implicitTiling:{subtreeUri:'subtrees/0.subtree'}}},'tileset.json');
  assert.equal(manifest.root.content.uri,'/api/v1/dispatcher-map/v2?tile=tiles%2F0.glb');
  assert.equal(manifest.root.implicitTiling.subtreeUri,'/api/v1/dispatcher-map/v2?tile=subtrees%2F0.subtree');
  assert.throws(()=>rewrite3DTileUris({root:{content:{uri:'https://untrusted.example/tile.glb'}}},'tileset.json'),{message:'MAP_3D_TILES_EXTERNAL_URI_FORBIDDEN'});
});
