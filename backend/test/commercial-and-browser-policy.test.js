'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

const vercel = require(path.join(__dirname, '..', '..', 'vercel.json'));

function responseHeader(name, source = '/(.*)') {
  const rule = vercel.headers.find(entry => entry.source === source);
  return rule?.headers?.find(header => header.key.toLowerCase() === name.toLowerCase())?.value;
}

test('browser voice permissions remain denied globally and are enabled only on Contact Center', () => {
  const globalPolicy = responseHeader('Permissions-Policy');
  const contactPolicy = responseHeader('Permissions-Policy', '/contact-center.html');
  assert.ok(globalPolicy, 'global Permissions-Policy must be present');
  assert.match(globalPolicy, /microphone=\(\)/);
  assert.match(globalPolicy, /camera=\(\)/);
  assert.ok(contactPolicy, 'Contact Center page-scoped policy must be present');
  assert.match(contactPolicy, /microphone=\(self\)/);
  assert.match(contactPolicy, /camera=\(\)/);
  assert.doesNotMatch(globalPolicy, /microphone=\*/);
});

test('browser voice signaling allows only the required OpenAI API origin on Contact Center', () => {
  const globalCsp = responseHeader('Content-Security-Policy');
  const csp = responseHeader('Content-Security-Policy', '/contact-center.html');
  assert.ok(globalCsp, 'global Content-Security-Policy must be present');
  assert.match(globalCsp, /connect-src 'self';/);
  assert.ok(csp, 'Contact Center page-scoped Content-Security-Policy must be present');
  const connect = csp.split(';').map(part => part.trim()).find(part => part.startsWith('connect-src '));
  assert.equal(connect, "connect-src 'self' https://api.openai.com");
  assert.match(csp, /default-src 'self'/);
  assert.match(csp, /object-src 'none'/);
  assert.match(csp, /frame-ancestors 'none'/);
});

test('public pricing cards are removed; commercial terms require a written agreement only', () => {
  const pricingPath = path.join(__dirname, '..', 'web', 'pricing.html');
  assert.equal(fs.existsSync(pricingPath), false, 'pricing.html must not be published on main');
  const index = fs.readFileSync(path.join(__dirname, '..', 'web', 'index.html'), 'utf8');
  assert.doesNotMatch(index, /pricing\.html/);
  const proof = fs.readFileSync(path.join(__dirname, '..', 'web', 'verify', 'release.html'), 'utf8');
  assert.doesNotMatch(proof, /pricing\.html/);
  assert.match(proof, /written agreement/i);
  assert.match(proof, /100 SELECTABLE LOCALES/);
  assert.match(proof, /1 English source locale and 99 machine-assisted draft locales/);
  assert.match(proof, /0\/99 machine-draft locales/);
  assert.match(proof, /0\/100 selectable runtime locales/);
  assert.doesNotMatch(proof, /101 SELECTABLE LOCALES|0\/101 selectable runtime locales/);
});

test('homepage product surfaces are included in browser and accessibility acceptance', () => {\n  const browserAudit = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'ui-browser-audit.js'), 'utf8');\n  const accessibilityAudit = fs.readFileSync(path.join(__dirname, '..', 'scripts', 'ui-accessibility-audit.js'), 'utf8');\n  for (const page of ['supply-chain.html', 'digital-twin-room.html']) {\n    assert.match(browserAudit, new RegExp(`'${page}'`));\n    assert.match(accessibilityAudit, new RegExp(`'${page}'`));\n  }\n});\n\ntest('release proof distinguishes licensing options from the buyer-executed license without fixed amounts', () => {
  const proof = fs.readFileSync(path.join(__dirname, '..', 'web', 'verify', 'release.html'), 'utf8');
  assert.doesNotMatch(proof, /US\$\s?\d/);
  assert.match(proof, /written agreement/i);
  assert.match(proof, /NOT YET EXECUTED — BUYER SCHEDULE REQUIRED/);
  assert.match(proof, /NO LICENSE GRANT is effective merely by publication/);
});
