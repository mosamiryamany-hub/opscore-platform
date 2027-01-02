#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..', '..');
const WEB = path.join(ROOT, 'backend', 'web');
const OUT = path.join(ROOT, 'docs', 'baseline', 'i18n');
const mapPath = path.join(WEB, 'i18n', 'visible-string-map.json');
const manifestPath = path.join(WEB, 'i18n', 'locales', 'manifest.json');
const visibleMap = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
const localeManifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const fallbackPath = path.join(WEB, 'i18n', 'visible-source-fallbacks.json');
const fallbackRegister = JSON.parse(fs.readFileSync(fallbackPath, 'utf8'));
if (fallbackRegister.schemaVersion !== 'opscore.visible-source-fallbacks.v1' ||
    !Array.isArray(fallbackRegister.keys)) {
  throw new Error('VISIBLE_SOURCE_FALLBACK_REGISTER_INVALID');
}
const sourceFallbackKeys = new Set(fallbackRegister.keys);

if (visibleMap.schemaVersion !== 'opscore.visible-string-map.v1' ||
    !visibleMap.strings || typeof visibleMap.strings !== 'object' ||
    !visibleMap.sourceCommit) {
  throw new Error('VISIBLE_STRING_MAP_INVALID');
}

function pageFiles() {
  const pages = [];
  function walk(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === 'i18n' || entry.name === 'node_modules') continue;
        walk(absolute);
      } else if (entry.name.endsWith('.html')) {
        pages.push(path.relative(WEB, absolute).split(path.sep).join('/'));
      }
    }
  }
  walk(WEB);
  return pages.sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
}

// Keep intentionally untranslated source fallbacks out of the extracted
// translation manifest. They remain explicitly registered and are validated
// by the strict audit; otherwise the same key is incorrectly both extracted
// and declared as a source fallback.
const strings = Object.entries(visibleMap.strings)
  .filter(([, key]) => !sourceFallbackKeys.has(key))
  .map(([sourceText, key]) => ({ key, sourceText }))
  .sort((a, b) => a.key.localeCompare(b.key) || a.sourceText.localeCompare(b.sourceText));
const pages = pageFiles().map(page => ({ page }));
const manifest = {
  schemaVersion: 'opscore.extracted-visible-string-manifest.v1',
  sourceCommit: visibleMap.sourceCommit,
  baseLocale: localeManifest.baseLocale || 'en',
  totals: {
    pageCount: pages.length,
    uniqueStrings: new Set(strings.map(entry => entry.key)).size,
    sourceEntries: strings.length
  },
  pages,
  strings
};

fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'EXTRACTED_STRING_MANIFEST.json'), JSON.stringify(manifest, null, 2) + '\n');
process.stdout.write('I18N_EXTRACTED_MANIFEST_GENERATED pages=' + pages.length +
  ' uniqueStrings=' + manifest.totals.uniqueStrings + ' sourceEntries=' + strings.length + '\n');
