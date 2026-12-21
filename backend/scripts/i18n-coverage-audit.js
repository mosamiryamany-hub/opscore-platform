#!/usr/bin/env node
'use strict';
/*
 * Per-page, per-locale translation coverage audit for the web surfaces.
 * It reports facts only: which pages load a locale runtime, how many visible
 * strings are keyed (data-i18n), how many are still hardcoded English, and how
 * many catalog keys each locale resolves. It never rewrites content and never
 * turns a missing translation into a pass.
 *
 * Exit code 0 always (a register, not a gate) unless --strict is passed, in
 * which case it fails when any page is unwired or any keyed string is missing
 * from the Arabic reference pack.
 */
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.resolve(__dirname, '..', '..');
const WEB = path.join(REPO, 'backend', 'web');
const LOCALES = path.join(WEB, 'i18n', 'locales');
const VISIBLE_TRANSLATIONS = path.join(WEB, 'i18n', 'visible-translations');
const OUT_DIR = path.join(REPO, 'docs', 'baseline', 'i18n');
const strict = process.argv.includes('--strict');
const loaderSource = fs.readFileSync(path.join(WEB, 'i18n', 'i18n-loader.js'), 'utf8');
const noticeBlock = loaderSource.match(/const MACHINE_NOTICE = \{([\s\S]*?)\n  \};/);
const machineNoticeEntries = new Map(noticeBlock ? [...noticeBlock[1].matchAll(/^\s*"([^"]+)":\s*"([^"]*)",?$/gm)].filter((match) => match[2].trim()).map((match) => [match[1], match[2]]) : []);
const machineNoticeCodes = new Set(machineNoticeEntries.keys());
const localeManifestPath = path.join(LOCALES, 'manifest.json');
const localeManifest = JSON.parse(fs.readFileSync(localeManifestPath, 'utf8'));
const localeMetadata = new Map((localeManifest.locales || []).map((locale) => [locale.code, locale]));
const extractedManifestPath = path.join(OUT_DIR, 'EXTRACTED_STRING_MANIFEST.json');
const extractedManifest = fs.existsSync(extractedManifestPath)
  ? JSON.parse(fs.readFileSync(extractedManifestPath, 'utf8'))
  : { pages: [], strings: [], totals: { pageCount: 0, uniqueStrings: 0 } };

function pageFiles() {
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'i18n' || entry.name === 'node_modules') continue;
        walk(full);
      } else if (entry.name.endsWith('.html')) out.push(full);
    }
  };
  walk(WEB);
  return out.sort();
}

const HIDDEN_TAGS = Object.freeze(['script', 'style']);

// Strip comments and script/style regions with an explicit index scanner.
// Regex-based HTML filtering is incomplete sanitization and is rejected by
// CodeQL (js/incomplete-multi-character-sanitization, js/bad-tag-filter).
function stripNonVisibleRegions(html) {
  const lower = html.toLowerCase();
  let out = '';
  let i = 0;
  while (i < html.length) {
    if (html.startsWith('<!--', i)) {
      const end = html.indexOf('-->', i + 4);
      i = end === -1 ? html.length : end + 3;
      out += ' ';
      continue;
    }
    const lt = html.indexOf('<', i);
    if (lt === -1) {
      out += html.slice(i);
      break;
    }
    out += html.slice(i, lt);
    let skipped = false;
    for (const tag of HIDDEN_TAGS) {
      const open = '<' + tag;
      if (!lower.startsWith(open, lt)) continue;
      const boundary = html.charAt(lt + open.length);
      if (boundary !== '' && boundary !== '>' && boundary !== '/' && !/\s/.test(boundary)) continue;
      const closeAt = lower.indexOf('</' + tag, lt);
      const end = closeAt === -1 ? html.length : lower.indexOf('>', closeAt);
      i = end === -1 ? html.length : end + 1;
      out += ' ';
      skipped = true;
      break;
    }
    if (skipped) continue;
    out += html[lt];
    i = lt + 1;
  }
  return out;
}

function visibleStrings(html) {
  const body = stripNonVisibleRegions(html);
  const out = [];
  const re = />([^<>]{2,200})</g;
  let m;
  while ((m = re.exec(body))) {
    const text = m[1].replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (!/[A-Za-z]{3,}/.test(text)) continue;
    if (/^[\s\d.,:;%$€£+\-/()]+$/.test(text)) continue;
    out.push(text);
  }
  return out;
}

function keysOf(html) {
  const keys = new Set();
  for (const m of html.matchAll(/data-i18n(?:-html|-placeholder|-label|-title|-aria-label|-value)?="([^"]+)"/g)) keys.add(m[1]);
  return keys;
}

const locales = fs.readdirSync(LOCALES).filter((f) => f.endsWith('.json') && f !== 'manifest.json').sort();
const catalogs = {};
for (const file of locales) {
  const code = file.replace(/\.json$/, '');
  try { catalogs[code] = JSON.parse(fs.readFileSync(path.join(LOCALES, file), 'utf8')); } catch (e) { catalogs[code] = null; }
}
const flat = (obj, prefix = '') => {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') Object.assign(out, flat(v, key));
    else out[key] = v;
  }
  return out;
};
const catalogFlats = Object.fromEntries(Object.entries(catalogs).map(([code, catalog]) => [code, flat(catalog || {})]));
const enFlat = catalogFlats.en || {};
const enKeys = Object.keys(enFlat);

const rows = [];
for (const file of pageFiles()) {
  const html = fs.readFileSync(file, 'utf8');
  const rel = path.relative(WEB, file).split(path.sep).join('/');
  const keys = keysOf(html);
  const hardcoded = visibleStrings(html);
  const wiredLoader = html.includes('i18n-loader.js');
  const wiredSwitcher = html.includes('platform-language.js');
  const missingInEn = [...keys].filter((k) => !(k in enFlat));
  const rtlAware = /dir\s*=\s*["']rtl|setAttribute\(\s*['"]dir['"]/.test(html) || wiredLoader;
  rows.push({
    page: rel,
    wired: wiredLoader || wiredSwitcher,
    loader: wiredLoader,
    switcher: wiredSwitcher,
    keyedStrings: keys.size,
    hardcodedStrings: hardcoded.length,
    keysMissingFromEn: missingInEn.length,
    sampleMissing: missingInEn.slice(0, 8),
    rtlAware
  });
}

const visibleBundles = {};
for (const file of locales) {
  const code = file.replace(/\.json$/, '');
  const bundlePath = path.join(VISIBLE_TRANSLATIONS, `${code}.json`);
  try { visibleBundles[code] = JSON.parse(fs.readFileSync(bundlePath, 'utf8')); } catch { visibleBundles[code] = null; }
}
const visibleFlats = Object.fromEntries(Object.entries(visibleBundles).map(([code, bundle]) => [code, flat(bundle && bundle.visible ? { visible: bundle.visible } : {})]));

const localeRows = locales.map((f) => {
  const code = f.replace(/\.json$/, '');
  const cat = catalogs[code];
  const f2 = catalogFlats[code] || {};
  const keys = Object.keys(f2);
  const nonEmpty = keys.filter((k) => typeof f2[k] === 'string' && f2[k].trim() !== '').length;
  const identicalToEn = keys.filter((k) => f2[k] === enFlat[k]).length;
  return {
    code,
    parsed: Boolean(cat),
    keys,
    coverageOfEnglish: enKeys.length ? +(keys.length / enKeys.length * 100).toFixed(1) : 0,
    nonEmpty,
    identicalToEnglish: identicalToEn,
    provenance: localeMetadata.get(code)?.status || 'unknown',
    nativeReviewStatus: localeManifest.nativeReviewStatus || 'unknown',
    machineNotice: machineNoticeCodes.has(code),
    visibleBundleParsed: Boolean(visibleBundles[code]),
    visibleBundleKeys: Object.keys(visibleFlats[code] || {}).length
  };
});

const totals = {
  pages: rows.length,
  wiredPages: rows.filter((r) => r.wired).length,
  unwiredPages: rows.filter((r) => !r.wired).length,
  hardcodedStrings: rows.reduce((a, r) => a + r.hardcodedStrings, 0),
  keyedStrings: rows.reduce((a, r) => a + r.keyedStrings, 0),
  locales: localeRows.length,
  localesParsed: localeRows.filter((l) => l.parsed).length,
  englishCatalogKeys: enKeys.length,
  machineNoticeLocales: localeRows.filter((l) => machineNoticeCodes.has(l.code) && machineNoticeEntries.get(l.code)?.trim()).length,
  localesMissingMachineNotice: localeRows.filter((l) => !machineNoticeCodes.has(l.code) || !machineNoticeEntries.get(l.code)?.trim()).length,
  sourceLocales: localeRows.filter((l) => l.provenance === 'source').length,
  machineDraftLocales: localeRows.filter((l) => l.provenance === 'machine_draft').length
};

const pageLocaleCoverage = (extractedManifest.strings || []).flatMap((entry) =>
  (entry.pages || []).map((page) => ({
    page,
    key: entry.key,
    sourceText: entry.sourceText,
    locales: Object.fromEntries(localeRows.map((locale) => {
      const catalog = visibleFlats[locale.code] || {};
      const translated = catalog[entry.key];
      return [locale.code, {
        translated: locale.provenance === 'source' || (typeof translated === 'string' && translated.trim() !== ''),
        status: locale.provenance === 'source' ? 'source' : (typeof translated === 'string' && translated.trim() !== '' ? (visibleBundles[locale.code]?.provenance || 'machine_draft') : 'missing')
      }];
    }))
  }))
);
const visibleCoverageByPage = (extractedManifest.pages || []).map((page) => {
  const entries = pageLocaleCoverage.filter((entry) => entry.page === page.page);
  return {
    page: page.page,
    uniqueVisibleStrings: entries.length,
    locales: Object.fromEntries(localeRows.map((locale) => {
      const translated = entries.filter((entry) => entry.locales[locale.code]?.translated).length;
      return [locale.code, { translated, total: entries.length, percent: entries.length ? +(translated / entries.length * 100).toFixed(1) : 100 }];
    }))
  };
});

const visibleCoverageByLocale = localeRows.map((locale) => {
  const translated = pageLocaleCoverage.filter((entry) => entry.locales[locale.code]?.translated).length;
  return { locale: locale.code, translated, total: pageLocaleCoverage.length, percent: pageLocaleCoverage.length ? +(translated / pageLocaleCoverage.length * 100).toFixed(1) : 100, bundlePresent: Boolean(visibleBundles[locale.code]) };
});
const report = { generatedAt: new Date().toISOString(), totals, pages: rows, locales: localeRows, visibleCoverage: { sourceCommit: extractedManifest.sourceCommit || null, totals: extractedManifest.totals || {}, pages: visibleCoverageByPage, locales: visibleCoverageByLocale, pageLocaleEntries: pageLocaleCoverage.length } };
fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'I18N_COVERAGE_REGISTER.json'), JSON.stringify(report, null, 2) + '\n');

const md = [];
md.push('# i18n Coverage Register', '');
md.push(`Generated: ${report.generatedAt}`, '');
md.push('This register is evidence, not a claim. A page counts as translated only when its visible');
md.push('strings are keyed and every locale resolves those keys; a locale selector alone proves nothing.', '');
md.push('## Totals', '', '| Metric | Value |', '| --- | --- |');
for (const [k, v] of Object.entries(totals)) md.push(`| ${k} | ${v} |`);
md.push('', '## Per page', '', '| Page | Wired | Keyed | Hardcoded | Missing in en | RTL-aware |', '| --- | --- | --- | --- | --- | --- |');
for (const r of rows.sort((a, b) => b.hardcodedStrings - a.hardcodedStrings)) {
  md.push(`| ${r.page} | ${r.wired ? 'yes' : 'NO'} | ${r.keyedStrings} | ${r.hardcodedStrings} | ${r.keysMissingFromEn} | ${r.rtlAware ? 'yes' : 'no'} |`);
}
md.push('', '## Per locale', '', '| Locale | Parsed | Keys | % of en | Identical to en | Machine notice | Provenance | Human review | Visible strings |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const l of localeRows) {
  const visible = visibleCoverageByLocale.find(item => item.locale === l.code);
  md.push(`| ${l.code} | ${l.parsed ? 'yes' : 'NO'} | ${l.keys.length} | ${l.coverageOfEnglish}% | ${l.identicalToEnglish} | ${l.machineNotice ? 'yes' : 'no'} | ${l.provenance} | ${l.nativeReviewStatus} | ${visible?.translated || 0}/${visible?.total || 0} (${visible?.percent || 0}%) |`);
}
fs.writeFileSync(path.join(OUT_DIR, 'I18N_COVERAGE_REGISTER.md'), md.join('\n') + '\n');

console.log(JSON.stringify(totals));
if (strict) {
  const problems = [];
  for (const r of rows) {
    if (!r.wired) problems.push(`UNWIRED_PAGE:${r.page}`);
    if (r.keysMissingFromEn > 0) problems.push(`KEY_NOT_IN_EN:${r.page}:${r.sampleMissing.join(',')}`);
  }
  for (const l of localeRows) if (!l.parsed) problems.push(`LOCALE_PARSE_FAILED:${l.code}`);
  for (const page of visibleCoverageByPage) {
    for (const [code, coverage] of Object.entries(page.locales)) {
      if (coverage.percent !== 100) problems.push(`VISIBLE_TRANSLATION_INCOMPLETE:${page.page}:${code}:${coverage.translated}/${coverage.total}`);
    }
  }
  if (localeRows.some((l) => l.provenance === 'unknown')) problems.push('LOCALE_PROVENANCE_UNKNOWN');
  for (const locale of localeRows) if (!machineNoticeCodes.has(locale.code)) problems.push(`MACHINE_NOTICE_MISSING:${locale.code}`);
  if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
}
