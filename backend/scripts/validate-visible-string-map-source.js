'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const webRoot = path.resolve(__dirname, '..', 'web');
const artifactDir = path.resolve(process.env.OPSC_I18N_ARTIFACT_DIR || 'i18n-browser-artifacts');
const mapPath = path.join(webRoot, 'i18n', 'visible-string-map.json');
const visibleMap = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
const normalize = value => String(value || '').replace(/\s+/g, ' ').trim();

function collectSourceFiles(directory, out = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (['vendor', 'node_modules', 'visible-translations'].includes(entry.name)) continue;
      collectSourceFiles(absolute, out);
    } else if (/\.(html|js|mjs|css|json|svg)$/.test(entry.name) &&
        entry.name !== 'visible-string-map.json' &&
        (!absolute.includes(path.join('i18n', 'locales')) || ['en.json', 'manifest.json'].includes(entry.name))) {
      out.push(absolute);
    }
  }
  return out;
}

function collectHtmlFiles(directory, out = []) {
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const absolute = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      if (['i18n', 'vendor', 'node_modules'].includes(entry.name)) continue;
      collectHtmlFiles(absolute, out);
    } else if (entry.name.endsWith('.html')) out.push(absolute);
  }
  return out;
}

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
    for (const tag of ['script', 'style']) {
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
  let match;
  while ((match = re.exec(body))) {
    const value = normalize(match[1]);
    if (!value || !/[A-Za-z]{3,}/.test(value)) continue;
    if (/^[\s\d.,:;%$€£+\-/()]+$/.test(value)) continue;
    out.push(value);
  }
  return out;
}

function decodeHtmlEntities(value) {
  const named = {
    amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
    middot: '·', hellip: '…', mdash: '—', ndash: '–',
    lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”',
    copy: '©', reg: '®'
  };
  return String(value || '').replace(/&(#(?:x[0-9a-f]+|[0-9]+)|[a-z][a-z0-9]+);/gi, (entity, token) => {
    if (token[0] === '#') {
      const hex = token[1].toLowerCase() === 'x';
      const code = Number.parseInt(token.slice(hex ? 2 : 1), hex ? 16 : 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
    }
    return Object.prototype.hasOwnProperty.call(named, token.toLowerCase()) ? named[token.toLowerCase()] : entity;
  });
}

function htmlVariants(value) {
  return [
    value,
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
    JSON.stringify(value).slice(1, -1)
  ];
}

if (visibleMap.schemaVersion !== 'opscore.visible-string-map.v1' ||
    !visibleMap.strings || typeof visibleMap.strings !== 'object' || Array.isArray(visibleMap.strings)) {
  throw new Error('VISIBLE_STRING_MAP_INVALID');
}

const sourceFiles = collectSourceFiles(webRoot);
const htmlFiles = collectHtmlFiles(webRoot);
const sourceCorpus = sourceFiles.map(file => fs.readFileSync(file, 'utf8')).join('\n');
const decodedSourceCorpus = decodeHtmlEntities(sourceCorpus);
const sourceEntries = Object.entries(visibleMap.strings);
const referencedVisibleKeys = new Set(
  [...sourceCorpus.matchAll(/\\bvisible\\.\\d+\\b/g)].map(match => match[0])
);
const orphanedSourceEntries = [];
for (const [sourceText, key] of sourceEntries) {
  if (!referencedVisibleKeys.has(key) &&
      !htmlVariants(sourceText).some(variant => sourceCorpus.includes(variant)) &&
      !decodedSourceCorpus.includes(sourceText)) {
    orphanedSourceEntries.push({ key, sourceText: sourceText.slice(0, 160) });
  }
}

const currentVisibleStrings = new Set();
for (const file of htmlFiles) {
  for (const value of visibleStrings(fs.readFileSync(file, 'utf8'))) currentVisibleStrings.add(value);
}
const unmappedCurrentVisibleStrings = [...currentVisibleStrings]
  .filter(sourceText => !visibleMap.strings[sourceText])
  .sort();

let currentHead = null;
let sourceCommitIsAncestor = null;
try {
  currentHead = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  try {
    execFileSync('git', ['merge-base', '--is-ancestor', visibleMap.sourceCommit, 'HEAD'], { stdio: 'ignore' });
    sourceCommitIsAncestor = true;
  } catch {
    sourceCommitIsAncestor = false;
  }
} catch { /* local archive may omit .git */ }

const report = {
  schemaVersion: 'opscore.visible-string-map-source-validation.v1',
  generatedAt: new Date().toISOString(),
  sourceCommit: visibleMap.sourceCommit,
  currentHead,
  sourceCommitIsAncestor,
  sourceFiles: sourceFiles.length,
  htmlFiles: htmlFiles.length,
  sourceMapEntries: sourceEntries.length,
  currentVisibleStrings: currentVisibleStrings.size,
  mappedCurrentVisibleStrings: currentVisibleStrings.size - unmappedCurrentVisibleStrings.length,
  unmappedCurrentVisibleStrings,
  orphanedSourceMapEntries: orphanedSourceEntries.length,
  orphanedEntries: orphanedSourceEntries,
  orphanedSample: orphanedSourceEntries.slice(0, 30),
  status: unmappedCurrentVisibleStrings.length ? 'FAIL' : sourceCommitIsAncestor === false ? 'PASS_SOURCE_COVERAGE_BUT_SOURCE_SHA_STALE' : orphanedSourceEntries.length ? 'PASS_WITH_ORPHAN_REVIEW' : 'PASS'
};

fs.mkdirSync(artifactDir, { recursive: true });
const output = path.join(artifactDir, 'i18n-source-map-validation.json');
fs.writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
if (unmappedCurrentVisibleStrings.length) process.exitCode = 1;
