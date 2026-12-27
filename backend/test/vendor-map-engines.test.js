'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { PACKAGES, copyThirdPartyLicense } = require('../scripts/vendor-map-engines');
test('browser map engines are pinned and served from the same-origin web root', () => {
  assert.deepEqual(PACKAGES.map(x => [x.name, x.version]), [['maplibre-gl', '6.20.0'], ['h3-js', '4.2.1'], ['cesium', '1.127.0']]);
  for (const item of PACKAGES) { assert.ok(item.target.startsWith('vendor/')); assert.ok(item.source); assert.ok(item.license.length); }
});

test('third-party licenses retain exact upstream bytes and verifiable attribution without a first-party grant filename', () => {
  const work = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-license-test-'));
  try {
    for (const item of PACKAGES) {
      const source = path.join(work, item.name, 'upstream');
      const destination = path.join(work, item.name, item.version);
      fs.mkdirSync(source, { recursive: true });
      fs.mkdirSync(destination, { recursive: true });
      const name = item.license[0];
      const bytes = Buffer.from('Upstream copyright and license conditions\r\nAll conditions preserved.\n');
      fs.writeFileSync(path.join(source, name), bytes);
      fs.writeFileSync(path.join(destination, name), bytes);
      const record = copyThirdPartyLicense(source, destination, item.license);
      assert.deepEqual(fs.readFileSync(path.join(destination, record.path)), bytes);
      assert.equal(record.upstreamPath, name);
      assert.equal(record.bytes, bytes.length);
      assert.equal(record.sha256, crypto.createHash('sha256').update(bytes).digest('hex'));
      assert.equal(fs.existsSync(path.join(destination, name)), false);
      assert.deepEqual(fs.readdirSync(destination).filter(file => /^(?:LICENSE|LICENCE)(?:\.[^/]*)?$/i.test(file)), []);
      assert.deepEqual(copyThirdPartyLicense(source, destination, item.license), record);
    }
    assert.throws(() => copyThirdPartyLicense(work, path.join(work, 'missing'), ['LICENSE']), /VENDOR_LICENSE_MISSING/);
  } finally { fs.rmSync(work, { recursive: true, force: true }); }
});

test('Vercel installs generate the pinned same-origin map runtimes before publishing backend/web', () => {
  const root = path.resolve(__dirname, '../..');
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const command = config.installCommand;
  assert.match(command, /npm ci --omit=dev --prefix backend/);
  assert.match(command, /npm ci --omit=dev/);
  assert.match(command, /npm run vendor:map-engines --prefix backend/);
  assert.ok(command.indexOf('npm run vendor:map-engines --prefix backend') > command.lastIndexOf('npm ci'));
});

test('Vercel Dispatcher Map CSP overrides the site-wide CSP only for the map page', () => {
  const root = path.resolve(__dirname, '../..');
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const mapIndex = config.headers.findIndex(rule => rule.source === '/dispatcher-map.html');
  const globalIndex = config.headers.findIndex(rule => rule.source === '/(.*)');

  assert.ok(globalIndex >= 0, 'the existing site-wide security header rule must remain');
  assert.ok(mapIndex > globalIndex,
    'the dedicated Dispatcher Map CSP must follow the wildcard so it overrides the global policy for this page only');

  const mapRule = config.headers[mapIndex];
  const globalRule = config.headers[globalIndex];
  const globalMatcher = new RegExp('^' + globalRule.source + '$');
  for (const pathname of ['/', '/control-plane.html', '/dispatcher-map.html',
    '/dispatcher-map.css', '/vendor/maplibre-gl/6.20.0/maplibre-gl.mjs']) {
    assert.equal(globalMatcher.test(pathname), true,
      'the existing global security rule must continue to cover ' + pathname);
  }

  const csp = mapRule.headers.find(header => header.key.toLowerCase() === 'content-security-policy')?.value || '';
  assert.match(csp, /img-src 'self' data: blob:(?:;|$)/);
  assert.match(csp, /font-src 'self' data:(?:;|$)/);
  assert.match(csp, /connect-src 'self'(?:;|$)/);
  assert.match(csp, /worker-src 'self' blob:/);
  assert.doesNotMatch(csp, /https:\/\/(?:api\.maptiler\.com|tiles\.openfreemap\.org|assets\.openfreemap\.com)/,
    'the Dispatcher Map must not depend on third-party tile or asset hosts now that engines and tiles are served same-origin');
});
