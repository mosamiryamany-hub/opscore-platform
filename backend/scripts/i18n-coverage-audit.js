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
 * which case it fails on missing locale catalogs/notices/bundles, source-SHA drift,
 * incomplete visible-text maps or per-page/per-locale keys, unknown map entries,
 * placeholder mismatches, and pages that do not load the localization runtime.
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
const sourceFallbackPath = path.join(WEB, 'i18n', 'visible-source-fallbacks.json');
let sourceFallbackRegister = null;
try { sourceFallbackRegister = JSON.parse(fs.readFileSync(sourceFallbackPath, 'utf8')); } catch { /* strict gate reports invalid register */ }
const sourceFallbackKeys = new Set(
  sourceFallbackRegister && Array.isArray(sourceFallbackRegister.keys) ? sourceFallbackRegister.keys : []
);
const sourceFallbackAliases = new Map(
  sourceFallbackRegister && sourceFallbackRegister.aliases && typeof sourceFallbackRegister.aliases === 'object'
    ? Object.entries(sourceFallbackRegister.aliases)
    : []
);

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


/** Parse data-only languageCopy object literals without executing JavaScript. */
function parseLanguageCopyLiteral(literal) {
  const text = String(literal || '').trim();
  if (!text.startsWith('{') || !text.endsWith('}')) return null;
  // Reject executable constructs; languageCopy must be nested string maps only.
  if (/(\bfunction\b|\beval\b|\bnew\s+|=>|\bimport\b|\brequire\b|`)/.test(text)) return null;
  try {
    let json = text.replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)\s*:/g, '$1"$2":');
    json = json.replace(/'((?:\\.|[^'\\])*)'/g, (_, body) => {
      const unescaped = body.replace(/\\'/g, "'").replace(/\\"/g, '"').replace(/\\\\/g, '\\');
      return JSON.stringify(unescaped);
    });
    json = json.replace(/,\s*([}\]])/g, '$1');
    const value = JSON.parse(json);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
    return value;
  } catch {
    return null;
  }
}
function localLanguageCopyFor(pageFile) {
  const jsPath = pageFile.replace(/\.html$/, '.js');
  if (jsPath === pageFile || !fs.existsSync(jsPath)) return null;
  const src = fs.readFileSync(jsPath, 'utf8');
  const m = src.match(/const languageCopy=(\{[\s\S]*?\});\s*\n/);
  if (!m) return null;
  return parseLanguageCopyLiteral(m[1]);
}
function completeLocalCopy(pageFile, keys) {
  const copy = localLanguageCopyFor(pageFile);
  if (!copy || !copy.en || typeof copy.en !== 'object') return null;
  const enKeys = new Set(Object.keys(copy.en).filter((k) => typeof copy.en[k] === 'string' && copy.en[k].trim() !== ''));
  const missing = [...keys].filter((k) => !enKeys.has(k));
  if (missing.length) return { status: 'incomplete', missing };
  if (copy.ar && typeof copy.ar === 'object') {
    const arKeys = new Set(Object.keys(copy.ar).filter((k) => typeof copy.ar[k] === 'string' && copy.ar[k].trim() !== ''));
    const arGap = [...keys].filter((k) => !arKeys.has(k));
    if (arGap.length) return { status: 'incomplete', missing: arGap };
  }
  return { status: 'complete', missing: [] };
}

const visibleBundles = {};
for (const file of locales) {
  const code = file.replace(/\.json$/, '');
  const bundlePath = path.join(VISIBLE_TRANSLATIONS, `${code}.json`);
  try { visibleBundles[code] = JSON.parse(fs.readFileSync(bundlePath, 'utf8')); } catch { visibleBundles[code] = null; }
}
const visibleFlats = Object.fromEntries(Object.entries(visibleBundles).map(([code, bundle]) => [code, flat(bundle && bundle.visible ? { visible: bundle.visible } : {})]));

const rows = [];
for (const file of pageFiles()) {
  const html = fs.readFileSync(file, 'utf8');
  const rel = path.relative(WEB, file).split(path.sep).join('/');
  const keys = keysOf(html);
  const hardcoded = visibleStrings(html);
  const wiredLoader = html.includes('i18n-loader.js');
  const wiredSwitcher = html.includes('platform-language.js');
  const localCopyResolution = completeLocalCopy(file, keys);
  // data-i18n may resolve from either the legacy locale catalog or the
  // dedicated visible-text bundle merged into the locale dictionary at runtime.
  const englishVisibleFlat = visibleFlats.en || {};
  const missingInEn = localCopyResolution && localCopyResolution.status === 'complete'
    ? []
    : [...keys].filter((k) => !sourceFallbackKeys.has(k) && !sourceFallbackAliases.has(k) && !(k in enFlat) && !(k in englishVisibleFlat));
  const rtlAware = /dir\s*=\s*["']rtl|setAttribute\(\s*['"]dir['"]/.test(html) || wiredLoader;
  rows.push({
    page: rel,
    wired: wiredLoader || wiredSwitcher,
    loader: wiredLoader,
    switcher: wiredSwitcher,
    keyedStrings: keys.size,
    hardcodedStrings: hardcoded.length,
    keysMissingFromEn: missingInEn.length,
    localLanguageCopy: localCopyResolution ? localCopyResolution.status : 'none',
    localCopyMissing: localCopyResolution ? localCopyResolution.missing.slice(0, 8) : [],
    sampleMissing: missingInEn.slice(0, 8),
    rtlAware
  });
}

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
    provenance: code === localeManifest.baseLocale ? 'source' : 'machine_draft',
    nativeReviewStatus: localeManifest.nativeReviewStatus || 'unknown',
    machineNotice: Boolean(machineNoticeEntries.get(code)?.trim()),
    machineNoticeStatus: !visibleBundles[code] ? 'bundle_missing' : !machineNoticeEntries.get(code)?.trim() ? 'notice_missing' : visibleBundles[code].provenance === 'machine_draft' ? 'machine_draft_notice_present' : 'source_language_notice_present',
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
  machineNoticeLocales: localeRows.filter((l) => Boolean(visibleBundles[l.code]) && visibleBundles[l.code].provenance === 'machine_draft' && (Boolean(machineNoticeEntries.get(l.code)?.trim()) || visibleBundles[l.code].humanReviewStatus === 'not_native_reviewed')).length,
  sourceNoticeLocales: localeRows.filter((l) => Boolean(visibleBundles[l.code]) && visibleBundles[l.code].provenance === 'source' && Boolean(machineNoticeEntries.get(l.code)?.trim())).length,
  localesMissingMachineNotice: localeRows.filter((l) => !visibleBundles[l.code] || (!machineNoticeEntries.get(l.code)?.trim() && visibleBundles[l.code].humanReviewStatus !== 'not_native_reviewed')).length,
  sourceLocales: localeRows.filter((l) => l.provenance === 'source').length,
  machineDraftLocales: localeRows.filter((l) => l.provenance === 'machine_draft').length,
  sourceFallbackKeys: sourceFallbackKeys.size,
  sourceFallbackAliases: sourceFallbackAliases.size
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
const report = {
  generatedAt: new Date().toISOString(),
  totals,
  pages: rows,
  locales: localeRows,
  visibleCoverage: {
    sourceCommit: extractedManifest.sourceCommit || null,
    totals: extractedManifest.totals || {},
    pages: visibleCoverageByPage,
    locales: visibleCoverageByLocale,
    pageLocaleEntries: pageLocaleCoverage.length,
    sourceFallbacks: { count: sourceFallbackKeys.size, keys: [...sourceFallbackKeys].sort(), aliases: Object.fromEntries([...sourceFallbackAliases].sort(([a], [b]) => a.localeCompare(b))) }
  }
};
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
  const expectedLocales = (localeManifest.locales || []).map((locale) => locale.code);
  const expectedLocaleSet = new Set(expectedLocales);
  const approvedWebLocales = (localeManifest.locales || []).filter((locale) => locale.webSelectable === true).map((locale) => locale.code);
  const approvedWebLocaleSet = new Set(approvedWebLocales);
  const expectedApprovedWebLocales = ['ar','bn','de','el','en','fr','hi','id','it','ja','ko','nl','pl','pt','ru','th','tr','uk','ur','vi','yue','zh','zu'];
  if (approvedWebLocales.slice().sort().join('|') !== expectedApprovedWebLocales.join('|')) {
    problems.push('APPROVED_WEB_LOCALE_SCOPE_INVALID');
  }
  const expectedKeys = new Set((extractedManifest.strings || []).map((entry) => entry.key));
  const expectedShortKeys = new Set([...expectedKeys].map((key) => key.slice('visible.'.length)));
  if (!sourceFallbackRegister ||
      sourceFallbackRegister.schemaVersion !== 'opscore.visible-source-fallbacks.v1' ||
      !Array.isArray(sourceFallbackRegister.keys)) {
    problems.push('VISIBLE_SOURCE_FALLBACK_REGISTER_MISSING_OR_INVALID');
  } else {
    const fallbackLocaleCodes = [...new Set(sourceFallbackRegister.localeCodes || [])].sort();
    const approvedCodes = approvedWebLocales.slice().sort();
    if (fallbackLocaleCodes.join('|') !== approvedCodes.join('|')) {
      problems.push('VISIBLE_SOURCE_FALLBACK_LOCALE_SCOPE_INVALID');
    }
    for (const key of sourceFallbackKeys) {
      if (!/^visible\.[A-Za-z0-9_-]+$/.test(key)) problems.push(`VISIBLE_SOURCE_FALLBACK_KEY_INVALID:${key}`);
      if (expectedKeys.has(key)) problems.push(`VISIBLE_SOURCE_FALLBACK_IN_MANIFEST:${key}`);
    }
    if (sourceFallbackRegister.aliases !== undefined &&
        (!sourceFallbackRegister.aliases || typeof sourceFallbackRegister.aliases !== 'object' || Array.isArray(sourceFallbackRegister.aliases))) {
      problems.push('VISIBLE_SOURCE_FALLBACK_ALIAS_MAP_INVALID');
    }
    for (const [alias, canonical] of sourceFallbackAliases) {
      if (!/^visible\.[A-Za-z0-9_-]+$/.test(alias) || !/^visible\.[A-Za-z0-9_-]+$/.test(canonical)) {
        problems.push(`VISIBLE_SOURCE_FALLBACK_ALIAS_INVALID:${alias}`);
      }
      if (!sourceFallbackKeys.has(canonical)) problems.push(`VISIBLE_SOURCE_FALLBACK_ALIAS_TARGET_INVALID:${alias}:${canonical}`);
      if (expectedKeys.has(alias)) problems.push(`VISIBLE_SOURCE_FALLBACK_ALIAS_IN_MANIFEST:${alias}`);
    }
  }
  const visibleStringMapPath = path.join(WEB, 'i18n', 'visible-string-map.json');
  let visibleStringMap = null;
  try { visibleStringMap = JSON.parse(fs.readFileSync(visibleStringMapPath, 'utf8')); } catch { /* strict gate reports the missing map */ }
  const placeholderTokens = (value) => [...String(value).matchAll(/\{[a-zA-Z][a-zA-Z0-9_]*\}|\[[A-Z][A-Z0-9_:-]{1,80}\]/g)].map((match) => match[0]).sort();

  if (!visibleStringMap || visibleStringMap.schemaVersion !== 'opscore.visible-string-map.v1') {
    problems.push('VISIBLE_STRING_MAP_MISSING_OR_INVALID');
  } else {
    if (visibleStringMap.sourceCommit !== extractedManifest.sourceCommit) problems.push('VISIBLE_STRING_MAP_SOURCE_COMMIT_MISMATCH');
    if (!visibleStringMap.strings || typeof visibleStringMap.strings !== 'object' || Array.isArray(visibleStringMap.strings)) {
      problems.push('VISIBLE_STRING_MAP_PAYLOAD_INVALID');
    } else {
      for (const entry of extractedManifest.strings || []) {
        const source = String(entry.sourceText || '').replace(/\s+/g, ' ').trim();
        if (visibleStringMap.strings[source] !== entry.key) problems.push(`VISIBLE_STRING_MAP_ENTRY_MISSING_OR_MISMATCH:${entry.key}`);
      }
      const mappedKeys = new Set(Object.values(visibleStringMap.strings));
      for (const key of sourceFallbackKeys) {
        if (!mappedKeys.has(key)) problems.push(`VISIBLE_SOURCE_FALLBACK_UNKNOWN_KEY:${key}`);
      }
      for (const [source, key] of Object.entries(visibleStringMap.strings)) {
        if (!expectedKeys.has(key) && !sourceFallbackKeys.has(key)) {
          problems.push(`VISIBLE_STRING_MAP_UNKNOWN_KEY:${source.slice(0, 80)}:${key}`);
        }
      }
    }
  }

  if (expectedLocales.length !== localeManifest.localeCount || expectedLocaleSet.size !== expectedLocales.length) {
    problems.push(`LOCALE_MANIFEST_INVALID:declared=${localeManifest.localeCount}:actual=${expectedLocales.length}:unique=${expectedLocaleSet.size}`);
  }
  if (localeRows.length !== expectedLocales.length) {
    problems.push(`LOCALE_FILE_COUNT_MISMATCH:expected=${expectedLocales.length}:actual=${localeRows.length}`);
  }
  for (const code of expectedLocales) {
    if (!localeRows.some((locale) => locale.code === code)) problems.push(`LOCALE_CATALOG_MISSING:${code}`);
    // After DOM machine-notice retirement, website locales prove provenance via
    // visible-translation bundle metadata. Contact Center-only locales prove
    // catalog presence via locale files + manifest status; they do not ship
    // website visible bundles and must not be failed for that absence.
    if (!approvedWebLocaleSet.has(code)) continue;
    const bundleProvenance = visibleBundles[code] && (visibleBundles[code].provenance === 'machine_draft' || visibleBundles[code].provenance === 'source') && ['not_native_reviewed','source_language'].includes(visibleBundles[code].humanReviewStatus);
    const noticeEvidence = Boolean(machineNoticeEntries.get(code)?.trim()) || bundleProvenance;
    if (!noticeEvidence) problems.push(`TRANSLATION_PROVENANCE_EVIDENCE_MISSING_OR_EMPTY:${code}`);
  }
  for (const locale of localeRows) {
    if (!expectedLocaleSet.has(locale.code)) problems.push(`UNDECLARED_LOCALE_FILE:${locale.code}`);
    if (!approvedWebLocaleSet.has(locale.code)) continue;
    if (!locale.parsed) problems.push(`LOCALE_PARSE_FAILED:${locale.code}`);
    if (locale.provenance === 'unknown') problems.push(`LOCALE_PROVENANCE_UNKNOWN:${locale.code}`);

    const bundle = visibleBundles[locale.code];
    if (!bundle || typeof bundle !== 'object' || Array.isArray(bundle)) {
      problems.push(`VISIBLE_BUNDLE_MISSING_OR_INVALID:${locale.code}`);
      continue;
    }
    if (bundle.schemaVersion !== 'opscore.visible-translations.v1') problems.push(`VISIBLE_BUNDLE_SCHEMA_INVALID:${locale.code}`);
    if (bundle.locale !== locale.code) problems.push(`VISIBLE_BUNDLE_LOCALE_MISMATCH:${locale.code}:${bundle.locale}`);
    if (bundle.sourceCommit !== extractedManifest.sourceCommit) problems.push(`VISIBLE_BUNDLE_SOURCE_COMMIT_MISMATCH:${locale.code}`);
    const expectedProvenance = locale.code === localeManifest.baseLocale ? 'source' : 'machine_draft';
    if (bundle.provenance !== expectedProvenance) problems.push(`VISIBLE_BUNDLE_PROVENANCE_MISMATCH:${locale.code}:${bundle.provenance}:${expectedProvenance}`);
    if (typeof bundle.generatedAt !== 'string' || !Number.isFinite(Date.parse(bundle.generatedAt))) problems.push(`VISIBLE_BUNDLE_GENERATED_AT_INVALID:${locale.code}`);
    if (typeof bundle.provider !== 'string' || !bundle.provider.trim()) problems.push(`VISIBLE_BUNDLE_PROVIDER_MISSING:${locale.code}`);
    if (bundle.humanReviewStatus !== (locale.code === localeManifest.baseLocale ? 'source_language' : 'not_native_reviewed')) {
      problems.push(`VISIBLE_BUNDLE_REVIEW_STATUS_INVALID:${locale.code}`);
    }
    if (!bundle.visible || typeof bundle.visible !== 'object' || Array.isArray(bundle.visible)) {
      problems.push(`VISIBLE_BUNDLE_PAYLOAD_INVALID:${locale.code}`);
      continue;
    }
    const actualKeys = Object.keys(bundle.visible);
    const missingKeys = [...expectedShortKeys].filter((key) => typeof bundle.visible[key] !== 'string' || !bundle.visible[key].trim());
    const extraKeys = actualKeys.filter((key) => !expectedShortKeys.has(key));
    for (const fallbackKey of sourceFallbackKeys) {
      const shortKey = fallbackKey.slice('visible.'.length);
      if (Object.prototype.hasOwnProperty.call(bundle.visible, shortKey)) {
        problems.push(`VISIBLE_SOURCE_FALLBACK_BUNDLE_PRESENT:${locale.code}:${fallbackKey}`);
      }
    }
    for (const alias of sourceFallbackAliases.keys()) {
      const shortKey = alias.slice('visible.'.length);
      if (Object.prototype.hasOwnProperty.call(bundle.visible, shortKey)) {
        problems.push(`VISIBLE_SOURCE_FALLBACK_ALIAS_BUNDLE_PRESENT:${locale.code}:${alias}`);
      }
    }
    if (missingKeys.length) problems.push(`VISIBLE_BUNDLE_KEYS_MISSING:${locale.code}:${missingKeys.length}`);
    if (extraKeys.length) problems.push(`VISIBLE_BUNDLE_KEYS_EXTRA:${locale.code}:${extraKeys.length}`);
    if (bundle.totalKeys !== actualKeys.length || bundle.totalKeys !== expectedShortKeys.size) {
      problems.push(`VISIBLE_BUNDLE_KEY_COUNT_INVALID:${locale.code}:declared=${bundle.totalKeys}:actual=${actualKeys.length}:expected=${expectedShortKeys.size}`);
    }
    for (const entry of extractedManifest.strings || []) {
      const shortKey = entry.key.slice('visible.'.length);
      const value = bundle.visible[shortKey];
      if (typeof value !== 'string' || !value.trim()) continue;
      if (placeholderTokens(entry.sourceText).join('|') !== placeholderTokens(value).join('|')) {
        problems.push(`VISIBLE_BUNDLE_PLACEHOLDER_MISMATCH:${locale.code}:${entry.key}`);
      }
    }
  }

  if (rows.length !== (extractedManifest.pages || []).length) {
    problems.push(`EXTRACTED_PAGE_COUNT_MISMATCH:manifest=${(extractedManifest.pages || []).length}:actual=${rows.length}`);
  }
  const actualPages = new Set(rows.map((row) => row.page));
  for (const page of extractedManifest.pages || []) {
    if (!actualPages.has(page.page)) problems.push(`EXTRACTED_PAGE_MISSING:${page.page}`);
  }
  for (const r of rows) {
    if (!r.wired) problems.push(`UNWIRED_PAGE:${r.page}`);
    if (r.keysMissingFromEn > 0) problems.push(`KEY_NOT_IN_EN:${r.page}:${r.sampleMissing.join(',')}`);
    if (r.localLanguageCopy === 'incomplete') problems.push(`LOCAL_LANGUAGE_COPY_INCOMPLETE:${r.page}:${r.localCopyMissing.join(',')}`);
    const html = fs.readFileSync(path.join(WEB, r.page), 'utf8');
    for (const sourceText of visibleStrings(html)) {
      if (!visibleStringMap?.strings?.[sourceText]) problems.push(`VISIBLE_TEXT_NOT_IN_MANIFEST:${r.page}:${sourceText.slice(0, 100)}`);
    }
  }
  for (const page of visibleCoverageByPage) {
    for (const code of approvedWebLocales) {
      const coverage = page.locales[code];
      if (!coverage || coverage.percent !== 100) problems.push(`VISIBLE_TRANSLATION_INCOMPLETE:${page.page}:${code}:${coverage ? coverage.translated + '/' + coverage.total : 'missing'}`);
    }
  }
  if (problems.length) {
    console.error(problems.join('\n'));
    console.error(`I18N_STRICT_FAILED=${problems.length}`);
    process.exit(1);
  }
  console.log(`I18N_STRICT_PASSED pages=${rows.length} websiteLocales=${approvedWebLocales.length} contactCenterLocales=${localeRows.length} uniqueStrings=${expectedKeys.size}`);
}
