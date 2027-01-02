'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const css = fs.readFileSync(path.join(__dirname, '..', 'web', 'supply-chain.css'), 'utf8');

test('warehouse hero stays within narrow mobile viewports without clipping content', () => {
  assert.match(css, /@media\s*\(max-width:\s*900px\)/);
  assert.match(css, /\.sc-hero\s*\{\s*align-items:\s*stretch\s*\}/);
  assert.match(css, /\.sc-hero>div:first-child\s*\{[^}]*width:\s*100%/);
  assert.match(css, /\.sc-hero>div:first-child\s*\{[^}]*min-width:\s*0/);
  assert.match(css, /\.sc-hero>div:first-child\s*\{[^}]*max-width:\s*100%/);
  assert.match(css, /\.sc-hero h1,\.sc-hero p\s*\{[^}]*overflow-wrap:\s*anywhere/);
});

test('warehouse hero stacks at tablet widths and stretches instead of shrink-to-fit', () => {
  assert.match(css, /\.sc-hero\{align-items:start;flex-direction:column\}/);
  assert.match(css, /\.sc-hero\{align-items:stretch\}/);
  assert.match(css, /\.sc-hero>div:first-child\{width:100%;min-width:0;max-width:100%\}/);
});
