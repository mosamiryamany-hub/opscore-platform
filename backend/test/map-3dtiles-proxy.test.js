'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {normalize3DTileResourcePath}=require('../src/map-3dtiles-proxy');
test('3D Tiles proxy allows only safe relative tile paths and supported content extensions',()=>{
  assert.equal(normalize3DTileResourcePath('tiles/0/1.glb'),'tiles/0/1.glb');
  assert.equal(normalize3DTileResourcePath('tileset.json'),'tileset.json');
  assert.throws(()=>normalize3DTileResourcePath('../secret.json'),{message:'MAP_3D_TILES_PATH_INVALID'});
  assert.throws(()=>normalize3DTileResourcePath('%2e%2e/secret.json'),{message:'MAP_3D_TILES_PATH_INVALID'});
  assert.throws(()=>normalize3DTileResourcePath('https://evil.example/tileset.json'),{message:'MAP_3D_TILES_PATH_INVALID'});
  assert.throws(()=>normalize3DTileResourcePath('tiles/worker.js'),{message:'MAP_3D_TILES_TYPE_FORBIDDEN'});
  assert.throws(()=>normalize3DTileResourcePath('tiles/0.glb?x=1'),{message:'MAP_3D_TILES_PATH_INVALID'});
});
