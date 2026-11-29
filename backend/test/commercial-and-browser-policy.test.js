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

test('commercial pricing removes legacy list prices and preserves IP ownership boundary', () => {
  const root = path.join(__dirname, '..', '..');
  const pricing = fs.readFileSync(path.join(__dirname, '..', 'web', 'pricing.html'), 'utf8');
  const licenseNotice = fs.readFileSync(path.join(root, 'NO_LICENSE_GRANT_NOTICE.txt'), 'utf8');
  const salesPage = fs.readFileSync(path.join(root, 'docs', 'commercial', 'COMMERCIAL_SALES_PAGE.html'), 'utf8');
  const sellerRunbook = fs.readFileSync(path.join(root, 'CLOSEOUT_EXECUTION_RUNBOOK.md'), 'utf8');
  const licenseFramework = fs.readFileSync(path.join(root, 'docs', 'commercial', 'LICENSE_FRAMEWORK.md'), 'utf8');
  const sellerModel = fs.readFileSync(path.join(root, 'docs', 'commercial', 'SELLER_COMMERCIAL_MODEL.md'), 'utf8');
  const legacyNumericPrice = /(?:Owner-authorized list prices|L1 USD\s*\$?\s*3,000|L2 USD\s*\$?\s*6,000|L3\s*15,000)/i;
  assert.match(salesPage, /Any license grant requires a License Schedule executed by the named buyer and rights holder/);
  assert.doesNotMatch(salesPage, /A separate License Schedule is optional/);
  assert.match(licenseNotice, /No public or legacy list prices are published or authoritative/);
  assert.doesNotMatch(licenseNotice, /USD\s*\$?\s*[\d,]+|Owner-authorized list prices/i);
  assert.match(licenseNotice, /A license grant to a named buyer is effective only after/);
  assert.doesNotMatch(sellerRunbook, legacyNumericPrice);
  assert.doesNotMatch(licenseFramework, legacyNumericPrice);
  assert.doesNotMatch(sellerModel, legacyNumericPrice);
  assert.match(pricing, /Custom offer/);
  assert.match(pricing, /No public list price is stated/);
  assert.doesNotMatch(pricing, /US\$\s*[\d,]+/);
  assert.match(pricing, /resale and sublicensing rights/i);
  assert.match(pricing, /Neither option transfers ownership/i);
  assert.doesNotMatch(pricing, /\[(?:ENTITY_LEGAL_NAME|PRICE|CURRENCY|UPDATE_DATE)\]/);
});

test('release proof does not publish legacy prices and distinguishes a buyer-executed license', () => {
  const proof = fs.readFileSync(path.join(__dirname, '..', 'web', 'verify', 'release.html'), 'utf8');
  assert.match(proof, /NOT PUBLISHED — buyer-specific written offer/);
  assert.doesNotMatch(proof, /US\$\s*[\d,]+/);
  assert.match(proof, /NOT YET EXECUTED — BUYER SCHEDULE REQUIRED/);
  assert.match(proof, /NO LICENSE GRANT is effective merely by publication/);
});
