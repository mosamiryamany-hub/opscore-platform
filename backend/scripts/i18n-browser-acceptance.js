'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const webRoot = path.resolve(__dirname, '..', 'web');
const baseURL = process.env.OPSC_UI_BASE_URL || 'http://127.0.0.1:4173';
const artifactDir = path.resolve(process.env.OPSC_I18N_ARTIFACT_DIR || 'i18n-browser-artifacts');
const localeSource = JSON.parse(fs.readFileSync(path.join(webRoot, 'i18n', 'site-locales.json'), 'utf8'));
const locales = localeSource.locales;
const visibleStringMap = JSON.parse(fs.readFileSync(path.join(webRoot, 'i18n', 'visible-string-map.json'), 'utf8'));
const sourceByVisibleId = new Map(Object.entries(visibleStringMap.strings).map(([source, id]) => [id, source]));
const visibleFallbacks = JSON.parse(fs.readFileSync(path.join(webRoot, 'i18n', 'visible-source-fallbacks.json'), 'utf8'));
const sourceFallbackIds = new Set(visibleFallbacks.keys || []);
ensureFallbackRegister();
function ensureFallbackRegister() {
  if (visibleFallbacks.schemaVersion !== 'opscore.visible-source-fallbacks.v1' || !Array.isArray(visibleFallbacks.keys)) throw new Error('VISIBLE_SOURCE_FALLBACK_REGISTER_INVALID');
  for (const id of sourceFallbackIds) if (!sourceByVisibleId.has(id)) throw new Error('VISIBLE_SOURCE_FALLBACK_NOT_MAPPED:' + id);
}
const visibleBundles = Object.fromEntries(locales.map(locale => [
  locale.code,
  JSON.parse(fs.readFileSync(path.join(webRoot, 'i18n', 'visible-translations', locale.code + '.json'), 'utf8'))
]));
const htmlPages = fs.readdirSync(webRoot, { withFileTypes: true })
  .filter(entry => entry.isFile() && entry.name.endsWith('.html'))
  .map(entry => entry.name)
  .filter(name => !/^contact-center(?:-room)?\.html$/i.test(name))
  .sort();
const screenshotPages = new Set(['index.html', 'control-room.html', 'world-control-room.html', 'digital-twin-room.html']);
// Product site surface = all root HTML except Contact Center (separate 100-locale scope).
// Inventory grew from 22 (main) to 26 with commerce-store, customer-portal, storefront, warehouse-console.
const EXPECTED_SITE_HTML_PAGES = 26;
const EXTRA_SITE_PAGES_SINCE_MAIN_22 = Object.freeze([
  'commerce-store.html',
  'customer-portal.html',
  'storefront.html',
  'warehouse-console.html'
]);

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}
function normalize(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

(async () => {
  fs.mkdirSync(artifactDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const report = {
    schemaVersion: 'opscore.i18n-browser-acceptance.v1',
    baseURL,
    pageCount: htmlPages.length,
    localeCount: locales.length,
    combinations: 0,
    passes: 0,
    failures: [],
    networkDiagnostics: [],
    pageResults: [],
    localeResults: [],
    screenshots: []
  };

  try {
    ensure(htmlPages.length === EXPECTED_SITE_HTML_PAGES, 'EXPECTED_' + EXPECTED_SITE_HTML_PAGES + '_SITE_HTML_PAGES_FOUND_' + htmlPages.length);
    for (const name of EXTRA_SITE_PAGES_SINCE_MAIN_22) {
      ensure(htmlPages.includes(name), 'EXPECTED_EXTRA_SITE_PAGE_MISSING_' + name);
    }
    ensure(locales.length === 23, 'EXPECTED_23_SITE_LOCALES_FOUND_' + locales.length);
    ensure(locales.some(item => item.code === 'en'), 'ENGLISH_LOCALE_MISSING');
    ensure(locales.some(item => item.code === 'ar' && item.dir === 'rtl'), 'ARABIC_RTL_LOCALE_MISSING');

    for (const file of htmlPages) {
      const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' });
      const page = await context.newPage();
      const pending = new Map();
      const requestHistory = [];
      const pageErrors = [];
      page.on('request', request => {
        const item = { url: request.url(), method: request.method(), startedAt: Date.now() };
        pending.set(request, item);
        requestHistory.push({ event: 'request', url: item.url, method: item.method, at: item.startedAt });
      });
      page.on('requestfinished', request => {
        pending.delete(request);
        requestHistory.push({ event: 'finished', url: request.url(), method: request.method(), at: Date.now() });
      });
      page.on('requestfailed', request => {
        pending.delete(request);
        requestHistory.push({ event: 'failed', url: request.url(), method: request.method(), failure: request.failure()?.errorText || 'unknown', at: Date.now() });
      });
      page.on('response', response => {
        requestHistory.push({ event: 'response', url: response.url(), status: response.status(), at: Date.now() });
      });
      page.on('pageerror', error => pageErrors.push(String(error)));

      await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== new URL(baseURL).origin) return route.abort();
        if (url.pathname.startsWith('/api/')) {
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, data: [], items: [] }) });
        }
        return route.continue();
      });

      let response;
      try {
        response = await page.goto(new URL(file, baseURL + '/').toString(), { waitUntil: 'domcontentloaded', timeout: 20000 });
      } catch (error) {
        report.failures.push({ file, kind: 'navigation', error: String(error) });
        await context.close();
        continue;
      }
      if (!response || !response.ok()) report.failures.push({ file, kind: 'http', status: response && response.status() });

      try {
        await page.waitForFunction(() => Boolean(window.OpsCoreI18n && window.OpsCoreI18n.ready), null, { timeout: 15000 });
        await page.evaluate(() => window.OpsCoreI18n.ready);
        await page.waitForSelector('#opscorePlatformLanguage', { state: 'visible', timeout: 15000 });
      } catch (error) {
        report.failures.push({ file, kind: 'i18n-readiness', error: String(error) });
        await context.close();
        continue;
      }

      const networkIdle = { reached: false, pending: [] };
      try {
        await page.waitForLoadState('networkidle', { timeout: 4000 });
        networkIdle.reached = true;
      } catch {
        networkIdle.pending = [...pending.values()].map(item => ({
          url: item.url,
          pendingMs: Date.now() - item.startedAt
        }));
      }
      networkIdle.requestTimeline = requestHistory.slice(-100);
      report.networkDiagnostics.push({ file, ...networkIdle });

      const picker = await page.locator('#opscorePlatformLanguage').evaluate(element => ({
        optionCount: element.options.length,
        value: element.value
      }));
      if (picker.optionCount !== 23 || picker.value !== 'en') {
        report.failures.push({ file, kind: 'picker-contract', picker });
      }

      const baseline = await page.evaluate(() => {
        const values = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const parent = node.parentElement;
          if (!parent || parent.closest('script,style,noscript,textarea,input,select,option,pre,code,[contenteditable="true"],[data-branding-platform],[data-i18n],[data-i18n-legacy-provenance]')) continue;
          if (!parent.getClientRects().length) continue;
          const value = (node.nodeValue || '').replace(/\s+/g, ' ').trim();
          if (value) values.push(value);
        }
        return values;
      });
      const baselineSet = new Set(baseline);
      const baselineMappedCounts = new Map();
      for (const sourceText of baseline) {
        if (!visibleStringMap.strings[normalize(sourceText)]) continue;
        const key = normalize(sourceText);
        baselineMappedCounts.set(key, (baselineMappedCounts.get(key) || 0) + 1);
      }
      const nonEnglishTranslationValues = new Set();
      for (const locale of locales.filter(item => item.code !== 'en')) {
        for (const [key, value] of Object.entries(visibleBundles[locale.code].visible || {})) {
          const normalized = normalize(value);
          const sourceText = sourceByVisibleId.get('visible.' + key);
          if (normalized && sourceText && normalized !== normalize(sourceText) && !baselineSet.has(normalized)) {
            nonEnglishTranslationValues.add(normalized);
          }
        }
      }

      const formProbe = await page.evaluate(() => {
        const element = [...document.querySelectorAll('input[type="text"],input:not([type]),textarea')]
          .find(item => !item.disabled && !item.readOnly && item.getClientRects().length);
        if (!element) return null;
        element.value = 'OPScore-i18n-persistence-probe';
        element.dispatchEvent(new Event('input', { bubbles: true }));
        element.dispatchEvent(new Event('change', { bubbles: true }));
        return { id: element.id, name: element.name, value: element.value };
      });

      for (const locale of locales) {
        try {
          await page.evaluate(async code => {
            await window.OpsCoreI18n.setLocale(code);
            const pickerElement = document.getElementById('opscorePlatformLanguage');
            if (pickerElement) pickerElement.value = window.OpsCoreI18n.locale;
          }, locale.code);
          await page.waitForFunction(code => window.OpsCoreI18n?.locale === code &&
            document.documentElement.lang === code &&
            document.documentElement.dir === (code === 'ar' || code === 'ur' ? 'rtl' : 'ltr'), locale.code, { timeout: 10000 });
          const state = await page.evaluate(() => ({
            locale: window.OpsCoreI18n.locale,
            lang: document.documentElement.lang,
            dir: document.documentElement.dir,
            pickerValue: document.getElementById('opscorePlatformLanguage')?.value
          }));
          ensure(state.locale === locale.code && state.lang === locale.code, 'LOCALE_STATE_MISMATCH');
          ensure(state.pickerValue === locale.code, 'PICKER_STATE_MISMATCH');
          if (state.dir !== locale.dir) throw new Error('DIRECTION_MISMATCH_EXPECTED_' + locale.dir + '_GOT_' + state.dir);

          const expectedCounts = new Map();
          let mappedTextNodes = 0;
          let expectedTranslatedNodes = 0;
          let sourceFallbackNodes = 0;
          const bundle = visibleBundles[locale.code];
          for (const sourceText of baseline) {
            const visibleId = visibleStringMap.strings[normalize(sourceText)];
            if (!visibleId) continue;
            mappedTextNodes += 1;
            const shortKey = visibleId.slice('visible.'.length);
            const bundleValue = normalize(bundle.visible?.[shortKey]);
            const isRegisteredSourceFallback = sourceFallbackIds.has(visibleId) && !bundleValue;
            const translated = bundleValue || (isRegisteredSourceFallback ? normalize(sourceText) : '');
            if (!translated) throw new Error('VISIBLE_TRANSLATION_MISSING:' + visibleId);
            if (locale.code !== 'en' && isRegisteredSourceFallback) sourceFallbackNodes += 1;
            if (locale.code !== 'en' && translated !== normalize(sourceText)) {
              expectedTranslatedNodes += 1;
              expectedCounts.set(translated, (expectedCounts.get(translated) || 0) + 1);
            }
          }
          const currentTextNodes = await page.evaluate(() => {
            const values = [];
            const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
            let node;
            while ((node = walker.nextNode())) {
              const parent = node.parentElement;
              if (!parent || parent.closest('script,style,noscript,textarea,input,select,option,pre,code,[contenteditable="true"],[data-branding-platform],[data-i18n],[data-i18n-legacy-provenance]')) continue;
              if (!parent.getClientRects().length) continue;
              const value = (node.nodeValue || '').replace(/\s+/g, ' ').trim();
              if (value) values.push(value);
            }
            return values;
          });
          const currentCounts = new Map();
          for (const value of currentTextNodes) {
            const key = normalize(value);
            currentCounts.set(key, (currentCounts.get(key) || 0) + 1);
          }
          const missingTranslatedNodes = [];
          for (const [translated, requiredCount] of expectedCounts) {
            const foundCount = currentCounts.get(translated) || 0;
            if (foundCount < requiredCount) missingTranslatedNodes.push({ translated, requiredCount, foundCount });
          }
          const missingTranslationCount = missingTranslatedNodes.reduce((sum, item) => sum + Math.max(0, item.requiredCount - item.foundCount), 0);
          report.localeResults.push({
            file,
            locale: locale.code,
            mappedTextNodes,
            expectedTranslatedNodes,
            sourceFallbackNodes,
            sourceFallbackOnly: locale.code !== 'en' && mappedTextNodes > 0 && sourceFallbackNodes === mappedTextNodes,
            visibleTranslationCoverage: locale.code === 'en' || mappedTextNodes === 0 ? 100 :
              Math.round((expectedTranslatedNodes / mappedTextNodes) * 10000) / 100,
            verifiedTranslatedNodes: Math.max(0, expectedTranslatedNodes - missingTranslationCount),
            missingTranslationCount,
            direction: state.dir
          });
          if (locale.code !== 'en' && mappedTextNodes > 0 && expectedTranslatedNodes === 0 && sourceFallbackNodes !== mappedTextNodes) {
            throw new Error('NO_VISIBLE_TEXT_TRANSLATION_APPLIED_WITHOUT_COMPLETE_SOURCE_FALLBACK_REGISTRATION');
          }
          if (missingTranslatedNodes.length) {
            throw new Error('VISIBLE_TEXT_TRANSLATION_INCOMPLETE:' + JSON.stringify(missingTranslatedNodes.slice(0, 10)));
          }
          report.combinations += 1;
          report.passes += 1;
        } catch (error) {
          report.failures.push({ file, locale: locale.code, kind: 'locale-switch', error: String(error) });
        }
      }

      const formAfterSwitches = formProbe ? await page.evaluate(probe => {
        const element = probe.id ? document.getElementById(probe.id) : [...document.querySelectorAll('input,textarea')].find(item => item.name === probe.name);
        return element ? element.value : null;
      }, formProbe) : null;
      if (formProbe && formAfterSwitches !== formProbe.value) {
        report.failures.push({ file, kind: 'form-state-lost', expected: formProbe.value, actual: formAfterSwitches });
      }

      const expectedPersistedLocale = locales[locales.length - 1].code;
      await page.reload({ waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForFunction(() => Boolean(window.OpsCoreI18n && window.OpsCoreI18n.ready), null, { timeout: 15000 });
      await page.evaluate(() => window.OpsCoreI18n.ready);
      await page.waitForFunction(code => window.OpsCoreI18n?.locale === code, expectedPersistedLocale, { timeout: 10000 });
      const localePersistence = await page.evaluate(() => ({
        stored: localStorage.getItem('opscore.locale'),
        active: window.OpsCoreI18n.locale,
        lang: document.documentElement.lang
      }));
      if (localePersistence.stored !== expectedPersistedLocale || localePersistence.active !== expectedPersistedLocale) {
        report.failures.push({ file, kind: 'locale-persistence-failed', expected: expectedPersistedLocale, localePersistence });
      }

      await page.evaluate(async () => window.OpsCoreI18n.setLocale('en'));
      await page.waitForFunction(() => window.OpsCoreI18n?.locale === 'en' && document.documentElement.lang === 'en' && document.documentElement.dir === 'ltr');

      const englishTextNodes = await page.evaluate(() => {
        const values = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const parent = node.parentElement;
          if (!parent || parent.closest('script,style,noscript,textarea,input,select,option,pre,code,[contenteditable="true"],[data-branding-platform],[data-i18n],[data-i18n-legacy-provenance]')) continue;
          if (!parent.getClientRects().length) continue;
          const value = (node.nodeValue || '').replace(/\s+/g, ' ').trim();
          if (value) values.push(value);
        }
        return values;
      });
      const englishCounts = new Map();
      for (const value of englishTextNodes) {
        const key = normalize(value);
        englishCounts.set(key, (englishCounts.get(key) || 0) + 1);
      }
      const missingMappedEnglish = [];
      for (const [sourceText, requiredCount] of baselineMappedCounts) {
        const foundCount = englishCounts.get(sourceText) || 0;
        if (foundCount < requiredCount) missingMappedEnglish.push({ sourceText, requiredCount, foundCount });
      }
      const translatedResiduals = [...new Set(englishTextNodes.map(normalize).filter(value =>
        nonEnglishTranslationValues.has(value) && !baselineSet.has(value)
      ))];
      const englishResidualCount = missingMappedEnglish.length + translatedResiduals.length;
      if (englishResidualCount) {
        report.failures.push({
          file,
          kind: 'english-reset-visible-residuals',
          missingMappedEnglish: missingMappedEnglish.slice(0, 20),
          translatedResiduals: translatedResiduals.slice(0, 20),
          count: englishResidualCount
        });
      }

      const rtlChecks = [];
      await page.evaluate(async () => window.OpsCoreI18n.setLocale('ar'));
      const visualGeometry = await page.evaluate(() => {
        const arrow = document.querySelector('.surface__go');
        const table = [...document.querySelectorAll('table')].find(item => !item.closest('[dir="ltr"]'));
        const cell = table?.querySelector('th,td');
        return {
          arrowPresent: Boolean(arrow),
          arrowContent: arrow ? getComputedStyle(arrow, '::after').content : null,
          tablePresent: Boolean(table),
          tableDirection: table ? getComputedStyle(table).direction : null,
          tableCellAlignment: cell ? getComputedStyle(cell).textAlign : null
        };
      });
      if (visualGeometry.arrowPresent && !String(visualGeometry.arrowContent).includes('←')) {
        report.failures.push({ file, kind: 'rtl-arrow-direction', visualGeometry });
      }
      if (visualGeometry.tablePresent &&
          (visualGeometry.tableDirection !== 'rtl' || !['start', 'right'].includes(visualGeometry.tableCellAlignment))) {
        report.failures.push({ file, kind: 'rtl-table-direction-or-alignment', visualGeometry });
      }
      for (const viewport of [{ name: 'mobile', width: 390, height: 844 }, { name: 'tablet', width: 768, height: 1024 }, { name: 'desktop', width: 1440, height: 900 }]) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        const layout = await page.evaluate(() => ({
          lang: document.documentElement.lang,
          dir: document.documentElement.dir,
          bodyDirection: getComputedStyle(document.body).direction,
          viewportWidth: document.documentElement.clientWidth,
          documentWidth: document.documentElement.scrollWidth,
          bodyWidth: document.body.scrollWidth,
          rootMetrics: {
            htmlClientWidth: document.documentElement.clientWidth,
            htmlOffsetWidth: document.documentElement.offsetWidth,
            bodyClientWidth: document.body.clientWidth,
            bodyOffsetWidth: document.body.offsetWidth,
            bodyRect: (() => { const rect = document.body.getBoundingClientRect(); return { left: rect.left, right: rect.right, width: rect.width }; })(),
            bodyBoxSizing: getComputedStyle(document.body).boxSizing,
            bodyWidthStyle: getComputedStyle(document.body).width,
            bodyPadding: getComputedStyle(document.body).paddingInline,
            bodyMargin: getComputedStyle(document.body).marginInline,
            bodyOverflowX: getComputedStyle(document.body).overflowX
          },
          directChildren: [...document.body.children].map(element => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return {
              tag: element.tagName.toLowerCase(), id: element.id || '',
              className: typeof element.className === 'string' ? element.className : '',
              left: Math.round(rect.left * 100) / 100,
              right: Math.round(rect.right * 100) / 100,
              width: Math.round(rect.width * 100) / 100,
              scrollWidth: element.scrollWidth, clientWidth: element.clientWidth,
              boxSizing: style.boxSizing, widthStyle: style.width,
              marginInline: style.marginInline, paddingInline: style.paddingInline,
              overflowX: style.overflowX, position: style.position
            };
          }),
          scrollOverflowCandidates: [...document.body.querySelectorAll('*')].map(element => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            return {
              tag: element.tagName.toLowerCase(), id: element.id || '',
              className: typeof element.className === 'string' ? element.className : '',
              left: Math.round(rect.left * 100) / 100,
              right: Math.round(rect.right * 100) / 100,
              width: Math.round(rect.width * 100) / 100,
              scrollWidth: element.scrollWidth, clientWidth: element.clientWidth,
              delta: element.scrollWidth - element.clientWidth,
              overflowX: style.overflowX, whiteSpace: style.whiteSpace,
              position: style.position, display: style.display
            };
          }).filter(element => element.scrollWidth > element.clientWidth + 1)
            .sort((a, b) => b.delta - a.delta).slice(0, 20),
          overflowOffenders: [...document.body.querySelectorAll('*')].map(element => {
            const rect = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            const ancestors = [];
            let parent = element.parentElement;
            for (let depth = 0; parent && depth < 5; depth += 1, parent = parent.parentElement) {
              const parentRect = parent.getBoundingClientRect();
              const parentStyle = getComputedStyle(parent);
              ancestors.push({
                tag: parent.tagName.toLowerCase(),
                id: parent.id || '',
                className: typeof parent.className === 'string' ? parent.className : '',
                left: Math.round(parentRect.left),
                right: Math.round(parentRect.right),
                width: Math.round(parentRect.width),
                boxSizing: parentStyle.boxSizing,
                widthStyle: parentStyle.width,
                maxWidth: parentStyle.maxWidth,
                marginInline: parentStyle.marginInline,
                paddingInline: parentStyle.paddingInline,
                overflowX: parentStyle.overflowX
              });
            }
            return {
              tag: element.tagName.toLowerCase(),
              id: element.id || '',
              className: typeof element.className === 'string' ? element.className : '',
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
              scrollWidth: element.scrollWidth,
              clientWidth: element.clientWidth,
              boxSizing: style.boxSizing,
              widthStyle: style.width,
              maxWidth: style.maxWidth,
              marginInline: style.marginInline,
              paddingInline: style.paddingInline,
              overflowX: style.overflowX,
              position: style.position,
              display: style.display,
              ancestors
            };
          }).filter(element => element.width > 0 &&
            (element.right > document.documentElement.clientWidth + 1 || element.left < -1))
            .sort((a, b) => b.right - a.right).slice(0, 12)
        }));
        const overflow = Math.max(layout.documentWidth, layout.bodyWidth) > layout.viewportWidth + 1;
        rtlChecks.push({ viewport: viewport.name, ...layout, overflow });
        if (layout.dir !== 'rtl' || layout.bodyDirection !== 'rtl' || overflow) {
          report.failures.push({ file, kind: 'rtl-layout', viewport: viewport.name, layout });
        }
        if (screenshotPages.has(file)) {
          const name = file.replace(/\.html$/, '') + '-ar-' + viewport.name + '.png';
          await page.screenshot({ path: path.join(artifactDir, name), fullPage: true });
          report.screenshots.push(name);
        }
      }

      const i18nPageErrors = pageErrors.filter(error => /i18n|OpsCoreI18n|setLocale|translateVisibleText|visibleText/i.test(error));
      if (i18nPageErrors.length) report.failures.push({ file, kind: 'i18n-page-errors', errors: i18nPageErrors });
      report.pageResults.push({
        file,
        localesPassed: locales.length,
        visibleTextSourceKeys: baseline.filter(sourceText => Boolean(visibleStringMap.strings[normalize(sourceText)])).length,
        pickerOptions: picker.optionCount,
        formProbePresent: Boolean(formProbe),
        formPersisted: !formProbe || formAfterSwitches === formProbe.value,
        localePersistence,
        runtimeWarnings: pageErrors.filter(error => !/i18n|OpsCoreI18n|setLocale|translateVisibleText|visibleText/i.test(error)),
        englishResidualCount,
        rtlChecks,
        visualGeometry,
        networkIdle
      });
      await context.close();
    }
  } catch (error) {
    report.failures.push({ kind: 'harness', error: String(error && error.stack ? error.stack : error) });
  } finally {
    await browser.close();
  }

  const output = path.join(artifactDir, 'report.json');
  fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  const summary = {
    pages: report.pageResults.length,
    locales: locales.length,
    combinations: report.combinations,
    passes: report.passes,
    failures: report.failures.length,
    sourceFallbackOnlyCombinations: report.localeResults.filter(item => item.sourceFallbackOnly).length,
    sourceFallbackVisibleNodes: report.localeResults.reduce((sum, item) => sum + item.sourceFallbackNodes, 0),
    minimumNonEnglishVisibleTranslationCoverage: Math.min(...report.localeResults
      .filter(item => item.locale !== 'en' && item.mappedTextNodes > 0)
      .map(item => item.visibleTranslationCoverage)),
    networkIdleTimeouts: report.networkDiagnostics.filter(item => !item.reached).length,
    screenshots: report.screenshots.length,
    report: output
  };
  console.log(JSON.stringify(summary, null, 2));
  if (report.failures.length || report.combinations !== EXPECTED_SITE_HTML_PAGES * 23) {
    console.error(JSON.stringify(report.failures, null, 2));
    process.exitCode = 1;
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
