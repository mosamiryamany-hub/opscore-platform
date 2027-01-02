'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const baseURL = process.env.OPSC_UI_BASE_URL || 'http://127.0.0.1:4173';
const pages = [
  'index.html', 'portal.html', 'store.html', 'commerce-store.html', 'customer-portal.html', 'warehouse-console.html', 'storefront.html', 'customer-admin.html', 'control-plane.html', 'control-rooms.html',
  'contact-center.html', 'contact-center-room.html', 'control-room.html', 'world-control-room.html', 'decision-simulation-room.html', 'dispatcher-map.html', 'executive-command-room.html', 'offline.html', 'workflow-command-room.html', 'supply-chain.html', 'digital-twin-room.html', 'legal.html',
  'privacy.html', 'refund.html', 'security.html', 'terms.html',
  'verify/database.html', 'verify/deployment.html', 'verify/release.html'
];
const viewports = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 }
];
const screenshotPages = new Set(['index.html', 'store.html', 'commerce-store.html', 'customer-portal.html', 'warehouse-console.html', 'storefront.html', 'portal.html', 'customer-admin.html', 'control-rooms.html', 'contact-center.html', 'contact-center-room.html', 'world-control-room.html']);
async function waitForArabicLocale(page) {
  await page.waitForFunction(() => Boolean(window.OpsCoreI18n && window.OpsCoreI18n.ready), null, { timeout: 15000 });
  await page.evaluate(() => window.OpsCoreI18n.ready);
  await page.waitForFunction(() =>
    window.OpsCoreI18n?.locale === 'ar' &&
    document.documentElement.lang === 'ar' &&
    document.documentElement.dir === 'rtl',
    null,
    { timeout: 10000 }
  );
}


(async () => {
  const browser = await chromium.launch({ headless: true });
  const blockingAxeImpacts = new Set(['critical', 'serious']);
  const report = { schemaVersion: 'opscore.ui-browser-audit.v1', baseURL, pages: [], axe: [], failures: [] };
  const outputDir = path.resolve(process.env.OPSC_UI_ARTIFACT_DIR || 'ui-browser-artifacts');
  fs.mkdirSync(outputDir, { recursive: true });
  try {
    for (const file of pages) {
      const context = await browser.newContext({ viewport: viewports[0], serviceWorkers: 'block' });
      const page = await context.newPage();
      const pageErrors = [];
      const navigationEvents = [];
      page.on('pageerror', error => pageErrors.push(String(error)));
      page.on('request', request => navigationEvents.push({ event: 'request', url: request.url(), resourceType: request.resourceType() }));
      page.on('response', response => navigationEvents.push({ event: 'response', url: response.url(), status: response.status() }));
      page.on('requestfailed', request => navigationEvents.push({ event: 'requestfailed', url: request.url(), failure: request.failure()?.errorText || 'unknown' }));
      await page.route('**/*', route => {
        const requestUrl = new URL(route.request().url());
        if (requestUrl.origin !== new URL(baseURL).origin) return route.abort();
        // Static visual/accessibility harness only: provide an inert, empty API response.
        // Backend integration and tenant-data proofs run in their separate live-Postgres jobs.
        if (requestUrl.pathname.startsWith('/api/')) {
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({ ok: true, data: [], items: [], results: [] })
          });
        }
        return route.continue();
      });
      let response;
      try {
        response = await page.goto(new URL(file, baseURL + '/').toString(), { waitUntil: 'domcontentloaded', timeout: 30000 });
      } catch (error) {
        const navigationState = await page.evaluate(() => ({
          readyState: document.readyState,
          title: document.title,
          bodyTextLength: document.body?.innerText?.length || 0,
          scripts: [...document.scripts].map(script => ({ src: script.src || '(inline)', defer: script.defer, async: script.async, type: script.type || 'classic' })),
          resources: performance.getEntriesByType('resource').slice(-50).map(entry => ({ name: entry.name, durationMs: Math.round(entry.duration), transferSize: entry.transferSize || 0 }))
        })).catch(stateError => ({ snapshotError: String(stateError) }));
        throw new Error('BROWSER_NAVIGATION_DIAGNOSTIC:' + JSON.stringify({ file, error: String(error), navigationState, navigationEvents: navigationEvents.slice(-80), pageErrors }));
      }
      if (!response || !response.ok()) report.failures.push({ file, kind: 'http', status: response && response.status() });
      const structure = await page.evaluate(() => {
        const main = document.querySelector('main');
        const skipLinks = [...document.querySelectorAll('a.skip, a.cs-skip, a.hub-skip')];
        const validSkip = skipLinks.find(a => {
          const href = a.getAttribute('href') || '';
          return href.startsWith('#') && Boolean(document.getElementById(href.slice(1)));
        });
        return {
          mainCount: document.querySelectorAll('main').length,
          skipCount: validSkip ? 1 : 0,
          skipTarget: Boolean(validSkip),
          skipHref: validSkip?.getAttribute('href') || null,
          mainId: main?.id || null,
          title: document.title
        };
      });
      if (structure.mainCount !== 1 || structure.skipCount !== 1 || !structure.skipTarget) report.failures.push({ file, kind: 'landmark-or-skip-link', structure });
      await page.keyboard.press('Tab');
      const firstFocus = await page.evaluate(() => ({
        isSkip: document.activeElement?.matches('a.skip, a.cs-skip, a.hub-skip') || false,
        visible: Boolean(document.activeElement && document.activeElement.getClientRects().length)
      }));
      if (!firstFocus.isSkip || !firstFocus.visible) report.failures.push({ file, kind: 'keyboard-skip-link', firstFocus });
      if (['store.html', 'portal.html', 'order-fulfillment.html', 'supply-chain.html'].includes(file)) {
        const sharedStateAvailable = await page.evaluate(() => Boolean(window.OpscSurfaceState && typeof window.OpscSurfaceState.setState === 'function'));
        if (!sharedStateAvailable) report.failures.push({ file, kind: 'shared-surface-state-runtime-missing' });
      }
      if (['customer-portal.html', 'warehouse-console.html', 'storefront.html'].includes(file)) {
        const sharedKitAvailable = await page.evaluate(() => Boolean(window.OpsHub && typeof window.OpsHub.api === 'function'));
        if (!sharedKitAvailable) report.failures.push({ file, kind: 'shared-hub-runtime-missing' });
      }
      if (file === 'commerce-store.html') {
        const standaloneRuntimeAvailable = await page.evaluate(() => Boolean(window.OpsStoreLocale && typeof window.OpsStoreLocale.t === 'function'));
        if (!standaloneRuntimeAvailable) report.failures.push({ file, kind: 'commerce-store-localization-runtime-missing' });
      }

      if (file === 'supply-chain.html') {
        // Wait for the initial unauthenticated /api/v1/me bootstrap to finish before
        // exposing the workspace. Otherwise establish() can hide appPanel after the
        // audit forces it visible, making keyboard focus checks race nondeterministically.
        await page.waitForFunction(() => document.getElementById('loginMessage')?.textContent.trim().length > 0,
          null, { timeout: 5000 });
      }
      if (file === 'supply-chain.html' || file === 'order-fulfillment.html') {
        await page.evaluate(() => {
          const loginPanel = document.getElementById('loginPanel');
          const appPanel = document.getElementById('appPanel');
          if (!loginPanel || !appPanel) throw new Error('WAREHOUSE_WORKSPACE_PANEL_MISSING');
          loginPanel.hidden = true;
          appPanel.hidden = false;
        });
        await page.waitForFunction(() => {
          const panel = document.getElementById('appPanel');
          return panel && !panel.hidden && document.getElementById('inventory-tab')?.getClientRects().length > 0;
        }, null, { timeout: 5000 });
      }
      if (file === 'supply-chain.html') {
        await page.locator('#inventory-tab').focus();
        await page.keyboard.press('ArrowRight');
        const rightArrow = await page.evaluate(() => ({
          focused: document.activeElement?.id,
          selected: document.activeElement?.getAttribute('aria-selected'),
          panelHidden: document.getElementById('tab-warehouses')?.hidden,
          previousPanelHidden: document.getElementById('tab-inventory')?.hidden
        }));
        if (rightArrow.focused !== 'warehouses-tab' || rightArrow.selected !== 'true' || rightArrow.panelHidden || !rightArrow.previousPanelHidden) {
          report.failures.push({ file, kind: 'warehouse-tab-arrow-right', result: rightArrow });
        }
        await page.keyboard.press('End');
        const endKey = await page.evaluate(() => ({ focused: document.activeElement?.id, selected: document.activeElement?.getAttribute('aria-selected') }));
        if (endKey.focused !== 'cycle-counts-tab' || endKey.selected !== 'true') report.failures.push({ file, kind: 'warehouse-tab-end', result: endKey });
        await page.keyboard.press('Home');
        const homeKey = await page.evaluate(() => ({ focused: document.activeElement?.id, selected: document.activeElement?.getAttribute('aria-selected') }));
        if (homeKey.focused !== 'inventory-tab' || homeKey.selected !== 'true') report.failures.push({ file, kind: 'warehouse-tab-home', result: homeKey });
        await page.evaluate(() => {
          document.documentElement.dir = 'rtl';
          document.getElementById('inventory-tab').focus();
        });
        await page.keyboard.press('ArrowRight');
        const rtlRight = await page.evaluate(() => ({
          focused: document.activeElement?.id,
          selected: document.activeElement?.getAttribute('aria-selected'),
          panelHidden: document.getElementById('tab-cycle-counts')?.hidden,
          previousPanelHidden: document.getElementById('tab-inventory')?.hidden
        }));
        if (rtlRight.focused !== 'cycle-counts-tab' || rtlRight.selected !== 'true' || rtlRight.panelHidden || !rtlRight.previousPanelHidden) {
          report.failures.push({ file, kind: 'warehouse-tab-rtl-arrow-right', result: rtlRight });
        }
        await page.evaluate(() => { document.documentElement.dir = 'ltr'; });
        report.pages.push({ file, viewport: 'keyboard-tabs', rightArrow, endKey, homeKey, rtlRight });
      }
      for (const viewport of viewports) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        const layout = await page.evaluate(() => {
          const viewportWidth = document.documentElement.clientWidth;
          const offenders = [...document.querySelectorAll('body *')].map(el => {
            const rect = el.getBoundingClientRect();
            const css = getComputedStyle(el);
            return {
              tag: el.tagName.toLowerCase(),
              id: el.id || '',
              className: typeof el.className === 'string' ? el.className.slice(0, 120) : '',
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
              minWidth: css.minWidth,
              whiteSpace: css.whiteSpace,
              overflowX: css.overflowX
            };
          }).filter(item => item.right > viewportWidth + 1 || item.left < -1)
            .sort((a, b) => b.right - a.right).slice(0, 12);
          return {
            viewportWidth,
            documentWidth: document.documentElement.scrollWidth,
            bodyWidth: document.body.scrollWidth,
            offenders
          };
        });
        const overflow = Math.max(layout.documentWidth, layout.bodyWidth) > layout.viewportWidth + 1;
        if (overflow) report.failures.push({ file, kind: 'horizontal-overflow', viewport: viewport.name, layout });
        if (screenshotPages.has(file)) await page.screenshot({ path: path.join(outputDir, file.replaceAll('/', '_') + '-' + viewport.name + '.png'), fullPage: true });
        report.pages.push({ file, viewport: viewport.name, ...layout, overflow });
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      if (['store.html', 'portal.html', 'order-fulfillment.html', 'supply-chain.html'].includes(file)) {
        const workspaceBootstrap = file === 'supply-chain.html'
          ? page.waitForResponse(response => response.url().includes('/api/v1/me'), { timeout: 10000 }).catch(() => null)
          : null;
        await page.evaluate(() => localStorage.setItem('opscore.locale', 'ar'));
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
        if (workspaceBootstrap) await workspaceBootstrap;
        await waitForArabicLocale(page);
        // The static server returns 404 for /api/v1/me. Wait until establish() has
        // handled that response and populated the login error before opening the panel.
        if (file === 'supply-chain.html') {
          await page.waitForFunction(() => document.getElementById('loginMessage')?.textContent.trim().length > 0, null, { timeout: 5000 });
        }
        if (file === 'supply-chain.html' || file === 'order-fulfillment.html') {
          await page.evaluate(() => {
            const loginPanel = document.getElementById('loginPanel');
            const appPanel = document.getElementById('appPanel');
            if (!loginPanel || !appPanel) throw new Error('WAREHOUSE_WORKSPACE_PANEL_MISSING');
            loginPanel.hidden = true;
            appPanel.hidden = false;
          });
          await page.waitForFunction(() => {
            const panel = document.getElementById('appPanel');
            return panel && !panel.hidden && document.getElementById('inventory-tab')?.getClientRects().length > 0;
          }, null, { timeout: 5000 }).catch(() => {});
        }
        const rtlSurface = await page.evaluate(() => ({
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          viewportWidth: document.documentElement.clientWidth,
          documentWidth: document.documentElement.scrollWidth,
          hasArabic: /[\u0600-\u06FF]/.test(document.body.innerText),
          heroText: document.querySelector('h1')?.textContent.trim() || '',
          overflowOffenders: [...document.body.querySelectorAll('*')].map(element => {
            const rect = element.getBoundingClientRect();
            return {
              tag: element.tagName.toLowerCase(),
              id: element.id || '',
              className: typeof element.className === 'string' ? element.className : '',
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
              position: getComputedStyle(element).position,
              display: getComputedStyle(element).display,
              visibility: getComputedStyle(element).visibility
            };
          }).filter(element => element.width > 0 && (element.right > document.documentElement.clientWidth + 1 || element.left < -1))
            .sort((a, b) => b.right - a.right).slice(0, 12)
        }));
        const expectedHero = {
          'store.html': 'المنتجات والتوريد والطلبات.',
          'portal.html': 'الخدمات والدعم ومتابعة التسليم.',
          'order-fulfillment.html': 'مكتب تنفيذ الطلبات',
          'supply-chain.html': 'عمليات المستودعات'
        }[file];
        report.pages.push({ file, viewport: 'rtl-desktop', ...rtlSurface, overflow: rtlSurface.documentWidth > rtlSurface.viewportWidth + 1 });
        if (rtlSurface.lang !== 'ar' || rtlSurface.dir !== 'rtl' || !rtlSurface.hasArabic || rtlSurface.heroText !== expectedHero || rtlSurface.documentWidth > rtlSurface.viewportWidth + 1) {
          report.failures.push({ file, kind: 'surface-rtl-localization', rtlSurface });
        }
        if (file === 'supply-chain.html') {
          await page.evaluate(() => {
            window.__opscoreTabKeyTrace = [];
            document.addEventListener('keydown', event => {
              if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
                window.__opscoreTabKeyTrace.push({
                  key: event.key,
                  targetId: event.target?.id || '',
                  activeIdAtBubble: document.activeElement?.id || '',
                  direction: document.documentElement.dir,
                  defaultPrevented: event.defaultPrevented
                });
              }
            });
          });
          await page.locator('#inventory-tab').focus();
          const rtlFocusBeforeLeft = await page.evaluate(() => ({
            activeId: document.activeElement?.id || '',
            direction: document.documentElement.dir,
            tabCount: document.querySelectorAll('[role="tab"][data-tab]').length,
            appPanelHidden: document.getElementById('appPanel')?.hidden,
            targetRectCount: document.getElementById('inventory-tab')?.getClientRects().length || 0
          }));
          await page.keyboard.press('ArrowLeft');
          const rtlArrowLeft = await page.evaluate(() => ({
            focused: document.activeElement?.id || '',
            selected: document.activeElement?.getAttribute('aria-selected') ?? null,
            trace: window.__opscoreTabKeyTrace.slice()
          }));
          if (rtlArrowLeft.focused !== 'warehouses-tab' || rtlArrowLeft.selected !== 'true') {
            report.failures.push({ file, kind: 'warehouse-tab-rtl-arrow-left', before: rtlFocusBeforeLeft, result: rtlArrowLeft });
          }
          await page.keyboard.press('ArrowRight');
          const rtlArrowRight = await page.evaluate(() => ({
            focused: document.activeElement?.id || '',
            selected: document.activeElement?.getAttribute('aria-selected') ?? null,
            trace: window.__opscoreTabKeyTrace.slice()
          }));
          if (rtlArrowRight.focused !== 'inventory-tab' || rtlArrowRight.selected !== 'true') {
            report.failures.push({ file, kind: 'warehouse-tab-rtl-arrow-right', result: rtlArrowRight });
          }
          report.pages.push({ file, viewport: 'rtl-keyboard-tabs', rtlFocusBeforeLeft, rtlArrowLeft, rtlArrowRight });
        }
      }
      if (['commerce-store.html', 'customer-portal.html', 'warehouse-console.html', 'storefront.html'].includes(file)) {
        await page.evaluate(() => localStorage.setItem('opscore.locale', 'ar'));
        await page.reload({ waitUntil: 'domcontentloaded', timeout: 30000 });
        await waitForArabicLocale(page);
        const rtlSurface = await page.evaluate(() => {
          const viewportWidth = document.documentElement.clientWidth;
          const offenders = [...document.body.querySelectorAll('*')].map(element => {
            const rect = element.getBoundingClientRect();
            const css = getComputedStyle(element);
            return {
              tag: element.tagName.toLowerCase(),
              id: element.id || '',
              className: typeof element.className === 'string' ? element.className.slice(0, 160) : '',
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
              scrollWidth: element.scrollWidth,
              clientWidth: element.clientWidth,
              minWidth: css.minWidth,
              maxWidth: css.maxWidth,
              whiteSpace: css.whiteSpace,
              position: css.position,
              display: css.display,
              overflowX: css.overflowX
            };
          }).filter(element => element.width > 0 &&
            (element.right > viewportWidth + 1 || element.left < -1 || element.width > viewportWidth + 1))
            .sort((a, b) => b.right - a.right || b.width - a.width).slice(0, 20);
          return {
            lang: document.documentElement.lang,
            dir: document.documentElement.dir,
            viewportWidth,
            documentWidth: document.documentElement.scrollWidth,
            bodyWidth: document.body.scrollWidth,
            hasArabic: /[\\u0600-\\u06FF]/.test(document.body.innerText),
            mainId: document.querySelector('main')?.id || '',
            offenders
          };
        });
        report.pages.push({ file, viewport: 'rtl-desktop', ...rtlSurface, overflow: rtlSurface.documentWidth > rtlSurface.viewportWidth + 1 });
        if (rtlSurface.dir !== 'rtl' || !rtlSurface.hasArabic || rtlSurface.documentWidth > rtlSurface.viewportWidth + 1) {
          report.failures.push({ file, kind: 'standalone-surface-rtl-localization', rtlSurface });
        }
      }
      if (file === 'contact-center.html') {
        await page.evaluate(async () => {
          if (window.OpsCoreI18n && typeof window.OpsCoreI18n.setLocale === 'function') await window.OpsCoreI18n.setLocale('ar');
          else document.documentElement.dir = 'rtl';
        });
        const rtl = await page.evaluate(() => ({
          lang: document.documentElement.lang, dir: document.documentElement.dir,
          viewportWidth: document.documentElement.clientWidth, documentWidth: document.documentElement.scrollWidth
        }));
        report.pages.push({ file, viewport: 'rtl-desktop', ...rtl, overflow: rtl.documentWidth > rtl.viewportWidth + 1 });
        if (rtl.dir !== 'rtl' || rtl.documentWidth > rtl.viewportWidth + 1) report.failures.push({ file, kind: 'rtl-layout', rtl });
      }
      await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
      const axe = await page.evaluate(async () => {
        const result = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
        return {
          violations: result.violations.map(v => ({
            id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length,
            examples: v.nodes.slice(0, 3).map(n => ({ target: n.target, summary: n.failureSummary }))
          })),
          passes: result.passes.length, incomplete: result.incomplete.length
        };
      });
      report.axe.push({ file, ...axe });
      for (const violation of axe.violations.filter(v => blockingAxeImpacts.has(v.impact))) report.failures.push({
        file, kind: 'axe-blocking', impact: violation.impact, violation: violation.id,
        nodes: violation.nodes, examples: violation.examples
      });
      if (pageErrors.length) report.failures.push({ file, kind: 'page-errors', errors: pageErrors });
      await context.close();
    }
  } finally { await browser.close(); }
  const out = path.join(outputDir, 'report.json');
  fs.writeFileSync(out, JSON.stringify(report, null, 2));
  console.log(JSON.stringify({
    schemaVersion: report.schemaVersion, pages: pages.length, viewportChecks: report.pages.length,
    axeScans: report.axe.length, axeViolations: report.axe.reduce((sum, item) => sum + item.violations.length, 0),
    failures: report.failures.length, report: out
  }, null, 2));
  if (report.failures.length) { console.error(JSON.stringify(report.failures, null, 2)); process.exitCode = 1; }
})().catch(error => { console.error(error); process.exitCode = 1; });
