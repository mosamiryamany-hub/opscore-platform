#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..', '..');
const web = path.join(root, 'backend', 'web');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'docs', 'baseline', 'i18n', 'EXTRACTED_STRING_MANIFEST.json'), 'utf8'));
const localeManifest = JSON.parse(fs.readFileSync(path.join(web, 'i18n', 'locales', 'manifest.json'), 'utf8'));
const outDir = path.join(web, 'i18n', 'visible-translations');
const args = process.argv.slice(2);
function arg(name) { const i = args.indexOf(name); return i < 0 ? null : args[i + 1] || null; }
function fail(message) { console.error('VISIBLE_TRANSLATION_GENERATOR_FAIL ' + message); process.exitCode = 1; }
function tokens(value) { return [...String(value).matchAll(/\\{[a-zA-Z][a-zA-Z0-9_]*\\}|\\[[A-Z][A-Z0-9_:-]{1,80}\\]/g)].map(x => x[0]).sort(); }
function bundleFor(code, input, provider) {
  const meta = localeManifest.locales.find(item => item.code === code);
  if (!meta) throw new Error('LOCALE_NOT_IN_MANIFEST:' + code);
  const translations = input.translations || input;
  if (!translations || typeof translations !== 'object' || Array.isArray(translations)) throw new Error('TRANSLATIONS_OBJECT_REQUIRED:' + code);
  const expected = new Map(manifest.strings.map(item => [item.key, item.sourceText]));
  const keys = Object.keys(translations);
  const missing = [...expected.keys()].filter(key => typeof translations[key] !== 'string' || !translations[key].trim());
  const extra = keys.filter(key => !expected.has(key));
  if (missing.length || extra.length) throw new Error('KEY_SET_MISMATCH:' + code + ':missing=' + missing.length + ':extra=' + extra.length);
  const visible = {};
  for (const [key, source] of expected) {
    const value = translations[key].trim();
    if (tokens(source).join('|') !== tokens(value).join('|')) throw new Error('PLACEHOLDER_MISMATCH:' + code + ':' + key);
    visible[key.slice('visible.'.length)] = value;
  }
  return {
    schemaVersion: 'opscore.visible-translations.v1',
    locale: code,
    sourceCommit: manifest.sourceCommit,
    provenance: code === 'en' ? 'source' : 'machine_draft',
    provider: code === 'en' ? 'source' : provider,
    nativeReviewStatus: code === 'en' ? 'source_language' : 'not_native_reviewed',
    generatedAt: new Date().toISOString(),
    totalKeys: Object.keys(visible).length,
    visible
  };
}
try {
  fs.mkdirSync(outDir, { recursive: true });
  const provider = arg('--provider') || 'external-machine-translation';
  if (args.includes('--all')) {
    const inputDir = arg('--input-dir');
    if (!inputDir) throw new Error('--input-dir-required');
    const errors = [];
    for (const locale of localeManifest.locales.filter(item => item.code !== 'en')) {
      const file = path.join(inputDir, locale.code + '.json');
      try {
        if (!fs.existsSync(file)) throw new Error('INPUT_MISSING:' + locale.code);
        const result = bundleFor(locale.code, JSON.parse(fs.readFileSync(file, 'utf8')), provider);
        fs.writeFileSync(path.join(outDir, locale.code + '.json'), JSON.stringify(result, null, 2) + '\\n');
      } catch (error) { errors.push(String(error.message || error)); }
    }
    if (errors.length) throw new Error(errors.join('\\n'));
    console.log('VISIBLE_TRANSLATION_BUNDLES_GENERATED=' + (localeManifest.locales.length - 1));
  } else {
    const code = arg('--locale');
    const inputPath = arg('--input');
    if (!code) throw new Error('--locale-required');
    let input;
    if (code === 'en') input = { translations: Object.fromEntries(manifest.strings.map(item => [item.key, item.sourceText])) };
    else {
      if (!inputPath) throw new Error('--input-required');
      input = JSON.parse(fs.readFileSync(path.resolve(inputPath), 'utf8'));
    }
    const result = bundleFor(code, input, provider);
    const output = path.join(outDir, code + '.json');
    fs.writeFileSync(output, JSON.stringify(result, null, 2) + '\\n');
    console.log('VISIBLE_TRANSLATION_BUNDLE=' + path.relative(root, output));
    console.log('VISIBLE_TRANSLATION_KEYS=' + result.totalKeys);
  }
} catch (error) { fail(error.message || String(error)); }
