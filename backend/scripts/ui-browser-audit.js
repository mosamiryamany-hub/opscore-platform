'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const baseURL = process.env.OPSC_UI_BASE_URL || 'http://127.0.0.1:4173';
const pages = [
  'index.html', 'portal.html', 'store.html', 'customer-admin.html', 'control-plane.html', 'control-rooms.html',
  'contact-center.html', 'contact-center-room.html', 'control-room.html', 'world-control-room.html', 'decision-simulation-room.html', 'dispatcher-map.html', 'executive-command-room.html', 'offline.html', 'workflow-command-room.html', 'supply-chain.html', 'digital-twin-room.html', 'legal.html',
  'privacy.html', 'refund.html', 'security.html', 'terms.html',
  'verify/database.html', 'verify/deployment.html', 'verify/release.html'
];
const viewports = [
  { name: 'mobile', width: 390, height: 844 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 }
];
const screenshotPages = new Set(['index.html', 'store.html', 'portal.html', 'customer-admin.html', 'control-rooms.html', 'contact-center.html', 'contact-center-room.html', 'world-control-room.html']);

(async () => {
  const browser = await chromium.launch({ headless: true });
  const blockingAxeImpacts = new Set(['critical', 'serious']);
  const report = { schemaVersion: 'opscore.ui-browser-audit.v1', baseURL, pages: [], axe: [], failures: [] };
  const outputDir = path.resolve(process.env.OPSC_UI_ARTIFACT_DIR || 'ui-browser-artifacts');
  fs.mkdirSync(outputDir, { recursive: true });
  try {
    for (const file of pages) {
      const page = await browser.newPage({ viewport: viewports[0] });
      const pageErrors = [];
      page.on('pageerror', error => pageErrors.push(String(error)));
      let mockedAuthMode = 'local';
      if (file === 'control-plane.html') {
        await page.route('**/api/v1/auth/oidc/config', route => route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify(mockedAuthMode === 'local'
            ? { enabled: false, reason: 'AUTH_MODE_OIDC_REQUIRED' }
            : { enabled: false, reason: 'OWNER_APPROVAL_EMAIL_NOT_CONFIGURED' })
        }));
        await page.route('**/api/v1/me', route => route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ error: { code: 'UNAUTHENTICATED' } })
        }));
      }
      const response = await page.goto(new URL(file, baseURL + '/').toString(), { waitUntil: 'networkidle', timeout: 30000 });
      if (file === 'control-plane.html') {
        await page.waitForFunction(() => {
          const form = document.getElementById('loginForm');
          const invite = document.getElementById('showInvitationForm');
          const oidc = document.getElementById('oidcLogin');
          return form && invite && oidc && !form.hidden && !invite.hidden && oidc.hidden;
        }, null, { timeout: 5000 }).catch(() => {});
        const localAuthUi = await page.evaluate(() => ({
          loginVisible: !document.getElementById('loginForm')?.hidden,
          invitationVisible: !document.getElementById('showInvitationForm')?.hidden,
          oidcHidden: document.getElementById('oidcLogin')?.hidden
        }));
        if (!localAuthUi.loginVisible || !localAuthUi.invitationVisible || !localAuthUi.oidcHidden) {
          report.failures.push({ file, kind: 'local-auth-login-ui', result: localAuthUi });
        }
        mockedAuthMode = 'oidc';
        await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
        await page.waitForFunction(() => {
          const form = document.getElementById('loginForm');
          const invite = document.getElementById('showInvitationForm');
          const oidc = document.getElementById('oidcLogin');
          return form && invite && oidc && form.hidden && invite.hidden && !oidc.hidden;
        }, null, { timeout: 5000 }).catch(() => {});
        const oidcFailClosedUi = await page.evaluate(() => ({
          loginHidden: document.getElementById('loginForm')?.hidden,
          invitationHidden: document.getElementById('showInvitationForm')?.hidden,
          oidcVisible: !document.getElementById('oidcLogin')?.hidden,
          ownerApprovalMessage: document.getElementById('oidcMessage')?.textContent || ''
        }));
        if (!oidcFailClosedUi.loginHidden || !oidcFailClosedUi.invitationHidden || !oidcFailClosedUi.oidcVisible) {
          report.failures.push({ file, kind: 'oidc-only-fail-closed-login-ui', result: oidcFailClosedUi });
        }
        report.pages.push({ file, viewport: 'auth-mode-ui', localAuthUi, oidcFailClosedUi });
      }
      if (!response || !response.ok()) report.failures.push({ file, kind: 'http', status: response && response.status() });
      const structure = await page.evaluate(() => ({
        mainCount: document.querySelectorAll('#main').length,
        skipCount: [...document.querySelectorAll('a.skip')].filter(a => a.getAttribute('href') === '#main').length,
        skipTarget: Boolean(document.querySelector('#main')),
        title: document.title
      }));
      if (structure.mainCount !== 1 || structure.skipCount !== 1 || !structure.skipTarget) report.failures.push({ file, kind: 'landmark-or-skip-link', structure });
      await page.keyboard.press('Tab');
      const firstFocus = await page.evaluate(() => ({
        isSkip: document.activeElement?.matches('a.skip') || false,
        visible: Boolean(document.activeElement && document.activeElement.getClientRects().length)
      }));
      if (!firstFocus.isSkip || !firstFocus.visible) report.failures.push({ file, kind: 'keyboard-skip-link', firstFocus });
      if (['store.html', 'portal.html', 'order-fulfillment.html', 'supply-chain.html'].includes(file)) {
        const sharedStateAvailable = await page.evaluate(() => Boolean(window.OpscSurfaceState && typeof window.OpscSurfaceState.setState === 'function'));
        if (!sharedStateAvailable) report.failures.push({ file, kind: 'shared-surface-state-runtime-missing' });
      }
      if (file === 'supply-chain.html' || file === 'order-fulfillment.html') {
        await page.evaluate(() => {
          document.getElementById('loginPanel').hidden = true;
          document.getElementById('appPanel').hidden = false;
        });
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
        report.pages.push({ file, viewport: 'keyboard-tabs', rightArrow, endKey, homeKey });
      }
      for (const viewport of viewports) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        const layout = await page.evaluate(() => ({
          viewportWidth: document.documentElement.clientWidth,
          documentWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth
        }));
        const overflow = Math.max(layout.documentWidth, layout.bodyWidth) > layout.viewportWidth + 1;
        const overflowElements = overflow ? await page.evaluate(() => [...document.querySelectorAll('body *')].map(el => {
          const r = el.getBoundingClientRect(), cs = getComputedStyle(el);
          return { tag: el.tagName.toLowerCase(), id: el.id || '', className: typeof el.className === 'string' ? el.className.slice(0,120) : '', left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth, minWidth: cs.minWidth, whiteSpace: cs.whiteSpace, position: cs.position, overflowX: cs.overflowX };
        }).filter(x => x.width > 0 && (x.right > innerWidth + 1 || x.left < -1 || x.scrollWidth > x.clientWidth + 1)).sort((a,b) => Math.max(b.right-innerWidth, b.scrollWidth-b.clientWidth) - Math.max(a.right-innerWidth, a.scrollWidth-a.clientWidth)).slice(0,12)) : [];
        if (overflow) report.failures.push({ file, kind: 'horizontal-overflow', viewport: viewport.name, layout, overflowElements });
        if (screenshotPages.has(file)) await page.screenshot({ path: path.join(outputDir, file.replaceAll('/', '_') + '-' + viewport.name + '.png'), fullPage: true });
        report.pages.push({ file, viewport: viewport.name, ...layout, overflow });
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      if (['store.html', 'portal.html', 'order-fulfillment.html', 'supply-chain.html'].includes(file)) {
        await page.evaluate(() => localStorage.setItem('opscore.locale', 'ar'));
        await page.reload({ waitUntil: 'networkidle', timeout: 30000 });
        if (file === 'supply-chain.html' || file === 'order-fulfillment.html') {
          await page.evaluate(() => {
            document.getElementById('loginPanel').hidden = true;
            document.getElementById('appPanel').hidden = false;
          });
        }
        const rtlSurface = await page.evaluate(() => ({
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          viewportWidth: document.documentElement.clientWidth,
          documentWidth: document.documentElement.scrollWidth,
          hasArabic: /[\u0600-\u06FF]/.test(document.body.innerText),
          heroText: document.querySelector('h1')?.textContent.trim() || ''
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
          await page.locator('#inventory-tab').focus();
          await page.keyboard.press('ArrowLeft');
          const rtlArrowLeft = await page.evaluate(() => ({ focused: document.activeElement?.id, selected: document.activeElement?.getAttribute('aria-selected') }));
          if (rtlArrowLeft.focused !== 'warehouses-tab' || rtlArrowLeft.selected !== 'true') report.failures.push({ file, kind: 'warehouse-tab-rtl-arrow-left', result: rtlArrowLeft });
          await page.keyboard.press('ArrowRight');
          const rtlArrowRight = await page.evaluate(() => ({ focused: document.activeElement?.id, selected: document.activeElement?.getAttribute('aria-selected') }));
          if (rtlArrowRight.focused !== 'inventory-tab' || rtlArrowRight.selected !== 'true') report.failures.push({ file, kind: 'warehouse-tab-rtl-arrow-right', result: rtlArrowRight });
          report.pages.push({ file, viewport: 'rtl-keyboard-tabs', rtlArrowLeft, rtlArrowRight });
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
      for (const violation of axe.violations.filter(v => blockingAxeImpacts.has(v.impact))) report.failures.push({ file, kind: 'axe-blocking', impact: violation.impact, violation: violation.id, nodes: violation.nodes });
      if (pageErrors.length) report.failures.push({ file, kind: 'page-errors', errors: pageErrors });
      await page.close();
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
