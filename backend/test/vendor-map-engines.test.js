'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { PACKAGES, copyThirdPartyLicense } = require('../scripts/vendor-map-engines');

test('Vercel installs generate the pinned same-origin map runtimes before publishing backend/web', () => {
  const root = path.resolve(__dirname, '../..');
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const command = config.installCommand;
  assert.match(command, /npm ci --omit=dev --prefix backend/);
  assert.match(command, /npm ci --omit=dev/);
  assert.match(command, /npm run vendor:map-engines --prefix backend/);
  assert.ok(command.indexOf('npm run vendor:map-engines --prefix backend') > command.lastIndexOf('npm ci'));
});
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

test('Vercel Dispatcher Map CSP is not shadowed by the site-wide CSP', () => {
  const root = path.resolve(__dirname, '../..');
  const config = JSON.parse(fs.readFileSync(path.join(root, 'vercel.json'), 'utf8'));
  const mapRule = config.headers.find(rule => rule.source === '/dispatcher-map.html');
  const globalRule = config.headers.find(rule => rule.source === '/((?!dispatcher-map\\.html$).*)');

  assert.ok(mapRule, 'Dispatcher Map must have its own scoped CSP rule');
  assert.ok(globalRule, 'the site-wide security headers must remain configured');

  // Vercel header sources use path-to-regexp patterns. This equivalent matcher
  // guards the exact path exclusion while retaining the wildcard for all others.
  const globalMatcher = new RegExp('^' + globalRule.source + '$');
  assert.equal(globalMatcher.test('/dispatcher-map.html'), false,
    'the restrictive global CSP must not also match Dispatcher Map');
  for (const pathname of ['/', '/control-plane.html', '/dispatcher-map.css',
    '/vendor/maplibre-gl/6.20.0/maplibre-gl.mjs']) {
    assert.equal(globalMatcher.test(pathname), true,
      'global security headers must continue to cover ' + pathname);
  }

  const csp = mapRule.headers.find(header => header.key.toLowerCase() === 'content-security-policy')?.value || '';
  assert.match(csp, /img-src 'self' data: blob: https:\/\/api\.maptiler\.com/);
  assert.match(csp, /font-src 'self' data: https:\/\/api\.maptiler\.com/);
  assert.match(csp, /connect-src 'self' https:\/\/api\.maptiler\.com/);
  assert.match(csp, /worker-src 'self' blob:/);
});
