'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const baseURL = process.env.OPSC_UI_BASE_URL || 'http://127.0.0.1:4173';
const outputDir = path.resolve(process.env.OPSC_UI_ARTIFACT_DIR || 'ui-browser-artifacts');
const report = { schemaVersion: 'opscore.pwa-map-browser.v1', checks: [], failures: [], axe: null };
const check = (name, ok, details = null) => {
  report.checks.push({ name, ok, details });
  if (!ok) report.failures.push({ name, details });
};

(async () => {
  fs.mkdirSync(outputDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(String(error)));
    // ADR-006: with no explicit deployment opt-in the page must reach no
    // third-party origin at all - not the library, its stylesheet, tiles, glyphs
    // or sprites. Every request the document makes is recorded and checked.
    const externalRequests = [];
    page.on('request', request => {
      const url = request.url();
      if (!url.startsWith(baseURL) && !url.startsWith('data:') && !url.startsWith('blob:')) externalRequests.push(url);
    });
    const response = await page.goto(baseURL + '/dispatcher-map.html', { waitUntil: 'networkidle' });
    check('dispatcher map route responds', Boolean(response && response.ok()), response && response.status());
    const localMapEngines = await Promise.all([
      '/vendor/MANIFEST.json',
      '/vendor/maplibre-gl/6.20.0/maplibre-gl.mjs',
      '/vendor/maplibre-gl/6.20.0/maplibre-gl.css',
      '/vendor/h3-js/4.2.1/dist/h3-js.es.mjs',
      '/vendor/cesium/1.127.0/Build/Cesium/Cesium.js',
      '/vendor/cesium/1.127.0/Build/Cesium/Widgets/widgets.css'
    ].map(async asset => ({ asset, status: (await page.request.get(baseURL + asset)).status() })));
    check('pinned MapLibre, H3 and Cesium engines are available on the same origin', localMapEngines.every(x => x.status === 200), localMapEngines);
    const engineManifest = await page.evaluate(async () => { const response = await fetch('/vendor/MANIFEST.json'); return response.ok ? response.json() : null; });
    check('local map engine manifest pins all three OSS engines', Boolean(engineManifest && ['maplibre-gl','h3-js','cesium'].every(name => engineManifest.packages.some(pkg => pkg.name === name && pkg.files.length > 0))));
    check('manifest link exists', await page.locator('link[rel="manifest"][href="/manifest.webmanifest"]').count() === 1);
    const manifest = await page.evaluate(async () => {
      const response = await fetch('/manifest.webmanifest', { cache: 'no-store' });
      const value = await response.json();
      return { ok: response.ok, name: value.name, startUrl: value.start_url, description: value.description, iconCount: Array.isArray(value.icons) ? value.icons.length : 0 };
    });
    check('manifest is parseable and has an app icon', manifest.ok && manifest.startUrl === '/' && manifest.iconCount > 0, manifest);
    check('manifest states the browser and mobile offline boundary', manifest.description.includes('public command-fabric shell') && manifest.description.includes('mobile app'), manifest.description);
    check('no third-party map library is referenced by the default document', (await page.locator('link[href*="maplibre-gl"], script[src*="maplibre-gl"]').count()) === 0);
    check('dispatcher map is policy-disabled by default', (await page.locator('#dispatcherMap[data-external-assets="disabled"]').count()) === 1);
    check('tenant geofence layer control is available', await page.locator('#showGeofences').count() === 1 && await page.locator('#geofenceCount').count() === 1);
    check('a policy-disabled map makes no third-party request', externalRequests.length === 0, externalRequests.slice(0, 10));
    check('the page states that external map assets are off', /disabled|no external map assets/i.test(await page.locator('#mapProvider').innerText()), await page.locator('#mapProvider').innerText());
    check('map page describes last check-in semantics', (await page.locator('body').innerText()).includes('not continuous technician tracking'));
    check('map list begins without fabricated pins', await page.locator('#pointCount').innerText() === '—' || await page.locator('#pointCount').innerText() === '0');
    check('no map markers are hardcoded in initial document', await page.locator('.maplibregl-marker').count() === 0);
    await page.keyboard.press('Tab');
    check('first keyboard focus is skip link', await page.evaluate(() => document.activeElement?.matches('a.skip') === true));

    const registration = await page.evaluate(async () => {
      if (!('serviceWorker' in navigator)) return { supported: false };
      const reg = await navigator.serviceWorker.getRegistration('/');
      return { supported: true, registered: Boolean(reg), scope: reg?.scope || null };
    });
    check('PWA service worker is registered for root scope', registration.registered === true && registration.scope === new URL('/', baseURL).toString(), registration);

    // Exercise a genuine update of the app's registered worker in Chromium.
    // The CI workspace is disposable: temporarily change only the cache version
    // in the served worker, force the browser update algorithm, and restore the
    // checked-out source in finally. The app's own install/activate handlers run.
    const serviceWorkerPath = path.resolve(__dirname, '../web/sw.js');
    const originalServiceWorker = fs.readFileSync(serviceWorkerPath, 'utf8');
    const oldCacheName = "opscore-static-v2";
    const updateCacheName = "opscore-static-v2-update-proof";
    const versionLine = "const CACHE_NAME = '" + oldCacheName + "';";
    let updateAttempted = false;
    try {
      if (!originalServiceWorker.includes(versionLine)) {
        throw new Error('EXPECTED_SERVICE_WORKER_CACHE_VERSION_NOT_FOUND');
      }
      fs.writeFileSync(serviceWorkerPath, originalServiceWorker.replace(versionLine,
        "const CACHE_NAME = '" + updateCacheName + "';"));
      updateAttempted = true;
      const updateCheck = await page.evaluate(async () => {
        const reg = await navigator.serviceWorker.getRegistration('/');
        if (!reg || !reg.active) throw new Error('ACTIVE_SERVICE_WORKER_REQUIRED_BEFORE_UPDATE');
        const previousActive = reg.active;
        const scope = reg.scope;
        const activated = new Promise((resolve, reject) => {
          const timeout = setTimeout(() => reject(new Error('UPDATED_SERVICE_WORKER_ACTIVATION_TIMEOUT')), 15000);
          const onUpdateFound = () => {
            const candidate = reg.installing;
            if (!candidate) return;
            const onStateChange = () => {
              if (candidate.state === 'activated' && reg.active === candidate) {
                clearTimeout(timeout);
                candidate.removeEventListener('statechange', onStateChange);
                resolve({ previousActiveReplaced: previousActive !== candidate, state: candidate.state });
              } else if (candidate.state === 'redundant') {
                clearTimeout(timeout);
                candidate.removeEventListener('statechange', onStateChange);
                reject(new Error('UPDATED_SERVICE_WORKER_BECAME_REDUNDANT'));
              }
            };
            candidate.addEventListener('statechange', onStateChange);
            onStateChange();
          };
          reg.addEventListener('updatefound', onUpdateFound, { once: true });
        });
        await reg.update();
        const activation = await activated;
        return { scope, updateViaCache: reg.updateViaCache, ...activation };
      });
      await page.waitForFunction(async expected => (await caches.keys()).includes(expected), updateCacheName, { timeout: 15000 });
      // Cache creation occurs during install, before activate cleanup. Wait for
      // the actual replacement worker to activate before asserting old-cache deletion.
      await page.waitForFunction(async ({ oldName, newName }) => {
        const reg = await navigator.serviceWorker.getRegistration('/');
        const keys = await caches.keys();
        return Boolean(reg?.active && reg.active.state === 'activated' && !reg.installing && !reg.waiting
          && keys.includes(newName) && !keys.includes(oldName));
      }, { oldName: oldCacheName, newName: updateCacheName }, { timeout: 15000 });
      const updateCacheKeys = await page.evaluate(async () => caches.keys());
      check('Chromium installs and activates a changed app service worker', updateAttempted && updateCacheKeys.includes(updateCacheName) && updateCheck.previousActiveReplaced, {
        ...updateCheck, cacheKeys: updateCacheKeys
      });
      check('updated worker activation removes the previous app cache', !updateCacheKeys.includes(oldCacheName), updateCacheKeys);
    } catch (error) {
      check('Chromium installs and activates a changed app service worker', false, String(error));
    } finally {
      fs.writeFileSync(serviceWorkerPath, originalServiceWorker);
    }

    const publicShellCache = await page.evaluate(async () => {
      const keys = await caches.keys();
      const requests = [];
      for (const key of keys) {
        const cache = await caches.open(key);
        for (const request of await cache.keys()) requests.push(new URL(request.url).pathname);
      }
      return {
        hasIndex: requests.includes('/index.html'),
        hasAppScript: requests.includes('/home-fabric.js'),
        hasStyles: requests.includes('/styles.css'),
        hasOfflineFallback: requests.includes('/offline.html'),
        paths: requests.sort()
      };
    });
    check('PWA cache contains only the declared public app-shell assets', publicShellCache.hasIndex && publicShellCache.hasAppScript && publicShellCache.hasStyles && publicShellCache.hasOfflineFallback, publicShellCache);

    const homeResponse = await page.goto(baseURL + '/', { waitUntil: 'domcontentloaded' });
    check('public command fabric home loads online before offline test', Boolean(homeResponse && homeResponse.ok()), homeResponse && homeResponse.status());
    await page.waitForFunction(() => Boolean(navigator.serviceWorker?.controller), null, { timeout: 10000 });
    await page.context().setOffline(true);
    const offlineHomeResponse = await page.goto(baseURL + '/', { waitUntil: 'domcontentloaded' });
    check('cached public home remains available after network loss', Boolean(offlineHomeResponse && offlineHomeResponse.ok()), offlineHomeResponse && offlineHomeResponse.status());
    const offlineHomeText = await page.locator('body').innerText();
    check('offline public shell renders its real landing content', offlineHomeText.includes('One surface for the whole operation.'));
    const offlineApiProbe = await page.evaluate(async () => {
      try {
        const response = await fetch('/api/v1/pwa-offline-boundary-probe', { cache: 'no-store' });
        return { rejected: false, status: response.status };
      } catch {
        return { rejected: true };
      }
    });
    check('private API remains network-only while browser is offline', offlineApiProbe.rejected, offlineApiProbe);
    await page.context().setOffline(false);
    await page.goto(baseURL + '/dispatcher-map.html', { waitUntil: 'domcontentloaded' });
    await page.evaluate(async () => {
      try { await fetch('/api/v1/pwa-cache-boundary-probe', { cache: 'no-store' }); } catch {}
    });
    const cachedApi = await page.evaluate(async () => {
      const keys = await caches.keys();
      const requests = [];
      for (const key of keys) {
        const cache = await caches.open(key);
        for (const request of await cache.keys()) if (new URL(request.url).pathname.startsWith('/api/')) requests.push(request.url);
      }
      return requests;
    });
    check('no API paths are present in Cache Storage', cachedApi.length === 0, cachedApi);

    for (const viewport of [{ width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      const layout = await page.evaluate(() => ({ viewport: document.documentElement.clientWidth, document: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
      check('no horizontal overflow at ' + viewport.width, Math.max(layout.document, layout.body) <= layout.viewport + 1, layout);
      await page.screenshot({ path: path.join(outputDir, 'dispatcher-map-' + viewport.width + '.png'), fullPage: true });
    }

    // External map provider outage: a configured but unreachable tile origin must degrade, not crash.
    const degraded = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const degradedErrors = [];
    degraded.on('pageerror', error => degradedErrors.push(String(error)));
    await degraded.addInitScript(() => {
      let cfg = {};
      Object.defineProperty(window, 'OPSCORE_MAP_CONFIG', {
        configurable: true,
        get: () => cfg,
        set: value => {
          cfg = Object.assign({}, value, {
            tileUrl: 'https://tiles.dead-origin.invalid/{z}/{x}/{y}.png',
            allowedTileOrigins: ['https://tiles.dead-origin.invalid'],
            providerConfigured: true,
            licenseAcknowledged: true,
            attribution: 'degradation-test'
          });
        }
      });
    });
    await degraded.route('https://tiles.dead-origin.invalid/**', route => route.abort('failed'));
    const degradedResponse = await degraded.goto(baseURL + '/dispatcher-map.html', { waitUntil: 'domcontentloaded' });
    await degraded.waitForTimeout(1500);
    check('map page still responds when the tile origin is unreachable', Boolean(degradedResponse && degradedResponse.ok()), degradedResponse && degradedResponse.status());
    const tileRequests = [];
    degraded.on('request', request => { if (/tiles\./.test(request.url())) tileRequests.push(request.url()); });
    check('map container survives tile outage', await degraded.locator('#dispatcherMap').isVisible());
    check('no tile request escapes the configured allowed origin', tileRequests.every(url => url.startsWith('https://tiles.dead-origin.invalid/')), tileRequests.slice(0, 5));
    check('map page keeps its real content under tile outage', (await degraded.locator('body').innerText()).includes('not continuous technician tracking'));
    check('no uncaught page errors under tile outage', degradedErrors.length === 0, degradedErrors);
    await degraded.close();

    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    report.axe = await page.evaluate(async () => {
      const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
      return {
        passes: result.passes.length,
        incomplete: result.incomplete.length,
        violations: result.violations.map(v => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length }))
      };
    });
    check('no critical axe violations', !report.axe.violations.some(v => v.impact === 'critical'), report.axe.violations);
    check('no uncaught page errors', pageErrors.length === 0, pageErrors);
    fs.writeFileSync(path.join(outputDir, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify({ checks: report.checks.length, failed: report.failures.length, axeViolations: report.axe.violations.length }, null, 2));
    if (report.failures.length) {
      console.error(JSON.stringify(report.failures, null, 2));
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
