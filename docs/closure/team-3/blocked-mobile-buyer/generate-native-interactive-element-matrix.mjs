#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const repo = path.resolve(process.argv[2] || process.cwd());
const evidenceDir = path.join(repo, 'docs/closure/team-3/blocked-mobile-buyer');
const mobileRoot = path.join(repo, 'mobile');
const mainCommit = process.env.OPSC_MAIN_SHA;
if (!mainCommit) throw new Error('OPSC_MAIN_SHA is required');
const { findElements } = await import(pathToFileURL(path.join(mobileRoot, 'scripts/audit-native-acceptance.mjs')).href);

function listSourceFiles(root) {
  const output = [];
  function walk(relative = '') {
    const absolute = path.join(root, relative);
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const child = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (!['node_modules', '.expo', 'dist', 'assets'].includes(entry.name)) walk(child);
      } else if (entry.isFile() && /\.(?:js|mjs|json|jsx)$/.test(entry.name) && !entry.name.endsWith('package-lock.json')) {
        output.push(child);
      }
    }
  }
  walk();
  return output;
}

function readJsxAttribute(attributes, name) {
  const match = new RegExp(`(?:^|\\s)${name}\\s*=`).exec(attributes);
  if (!match) return null;
  let index = match.index + match[0].length;
  while (/\s/.test(attributes[index] || '')) index += 1;
  const start = index;
  const first = attributes[index];
  if (first === '"' || first === "'") {
    index += 1;
    while (index < attributes.length) {
      if (attributes[index] === '\\') { index += 2; continue; }
      if (attributes[index] === first) return attributes.slice(start + 1, index);
      index += 1;
    }
    return attributes.slice(start + 1);
  }
  if (first === '{') {
    let depth = 0;
    let quote = null;
    for (; index < attributes.length; index += 1) {
      const character = attributes[index];
      if (quote) {
        if (character === '\\') { index += 1; continue; }
        if (character === quote) quote = null;
        continue;
      }
      if (character === '"' || character === "'" || character === '`') { quote = character; continue; }
      if (character === '{') depth += 1;
      if (character === '}') {
        depth -= 1;
        if (depth === 0) return attributes.slice(start, index + 1);
      }
    }
  }
  while (index < attributes.length && !/\s|>/.test(attributes[index])) index += 1;
  return attributes.slice(start, index);
}

function hasTextContent(children) {
  if (!children) return false;
  const textNodes = [...children.matchAll(/>([^<>{}]*)[<]/g)].map(match => match[1].trim()).filter(Boolean);
  const expressions = [...children.matchAll(/\{([^}]*)\}/g)].map(match => match[1].trim());
  const literalWords = textNodes.some(text => /[A-Za-z\u0600-\u06FF]{2,}/.test(text));
  const expressiveNames = expressions.some(expr => /^[A-Za-z_$][A-Za-z0-9_$.]*$/.test(expr) && !/^(?:true|false|null|undefined)$/.test(expr));
  return literalWords || expressiveNames;
}

function styleKeyOf(attributes) {
  const direct = /style=\{S\.([A-Za-z0-9_]+)\}/.exec(attributes);
  if (direct) return direct[1];
  const array = /style=\{\[\s*S\.([A-Za-z0-9_]+)/.exec(attributes);
  return array ? array[1] : null;
}

function styleDeclarationSummary(block) {
  if (!block) return null;
  const declarations = [];
  for (const property of ['minHeight', 'height', 'paddingVertical', 'padding']) {
    const match = new RegExp(`(?:^|[,\\{\\s])${property}\\s*:\\s*(\\d+)`).exec(block);
    if (match) declarations.push(`${property}=${match[1]}`);
  }
  return declarations.length ? declarations.join('; ') : null;
}

function findStyleBlock(source, styleKey) {
  const pattern = new RegExp(`(?:^|[,{\\s])${styleKey}\\s*:\\s*\\{`, 'm');
  const match = pattern.exec(source);
  if (!match) return null;
  const start = match.index + match[0].length - 1;
  let depth = 0;
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    else if (source[index] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  return null;
}

function measureDeclaredTargetHeight(block) {
  if (!block) return null;
  const values = {};
  for (const [name, raw] of Object.entries({
    minHeight: /minHeight\s*:\s*(\d+)/.exec(block),
    height: /(?:^|[,\{\s])height\s*:\s*(\d+)/.exec(block),
    paddingVertical: /paddingVertical\s*:\s*(\d+)/.exec(block),
    padding: /(?:^|[,\{\s])padding\s*:\s*(\d+)/.exec(block)
  })) if (raw) values[name] = Number(raw[1]);
  if (values.minHeight) return { points: values.minHeight, basis: 'minHeight' };
  if (values.height) return { points: values.height, basis: 'height' };
  const vertical = values.paddingVertical || values.padding;
  if (vertical) return { points: vertical * 2, basis: values.paddingVertical ? '2 × paddingVertical' : '2 × padding' };
  return null;
}

const sourceFiles = listSourceFiles(mobileRoot)
  .filter(file => /\.(?:js|mjs)$/.test(file) && !file.startsWith('scripts/'))
  .sort();
const sources = Object.fromEntries(sourceFiles.map(file => [file, fs.readFileSync(path.join(mobileRoot, file), 'utf8')]));
const sourceDigest = crypto.createHash('sha256')
  .update(Object.entries(sources).map(([file, source]) => `${file} ${crypto.createHash('sha256').update(source).digest('hex')}`).sort().join('\n'))
  .digest('hex');
const audit = JSON.parse(fs.readFileSync(path.join(evidenceDir, 'native-acceptance-audit.json'), 'utf8'));
if (audit.sourceDigest !== sourceDigest) throw new Error(`SOURCE_DIGEST_MISMATCH audit=${audit.sourceDigest} matrix=${sourceDigest}`);

const matrix = [];
for (const [file, source] of Object.entries(sources)) {
  for (const tagName of ['TouchableOpacity', 'Pressable']) {
    for (const element of findElements(source, tagName)) {
      const role = readJsxAttribute(element.attributes, 'accessibilityRole');
      const label = readJsxAttribute(element.attributes, 'accessibilityLabel');
      const nameSource = label !== null ? `accessibilityLabel=${label}` : hasTextContent(element.children) ? 'visible/text expression child' : 'not statically detected';
      const sourceStyleAttribute = readJsxAttribute(element.attributes, 'style');
      const styleKey = styleKeyOf(element.attributes);
      const alternativeStyleKey = /^\{\s*styles\.([A-Za-z0-9_]+)/.exec(sourceStyleAttribute || '')?.[1] ?? null;
      const styleBlockKey = styleKey ?? alternativeStyleKey;
      const styleBlock = styleBlockKey ? findStyleBlock(source, styleBlockKey) : null;
      const target = styleBlock ? measureDeclaredTargetHeight(styleBlock) : null;
      const targetStatus = styleKey
        ? (!target ? 'NOT_MEASURED_BY_DECLARATION_RULE' : target.points >= 44 ? 'PASS_DECLARED_44PT' : 'FAIL_DECLARED_UNDERSIZED')
        : sourceStyleAttribute === null
          ? 'NOT_MEASURED_NO_STYLE_PROP'
          : 'NOT_MEASURED_UNSUPPORTED_STYLE_PREFIX';
      const line = source.slice(0, element.start).split('\n').length;
      matrix.push({
        index: matrix.length + 1,
        sourceFile: `mobile/${file}`,
        line,
        element: tagName,
        accessibilityRole: role ?? 'MISSING',
        accessibleNameSource: nameSource,
        sourceStyleAttribute: sourceStyleAttribute ?? 'not set on interactive element',
        styleReference: styleKey ? `S.${styleKey}` : alternativeStyleKey ? `styles.${alternativeStyleKey}` : 'no style object reference',
        originalAuditRecognizesStyle: Boolean(styleKey),
        supplementalStyleDeclaration: styleDeclarationSummary(styleBlock),
        declaredTouchTargetPt: styleKey ? target?.points ?? null : null,
        supplementalPaddingDerivedPt: !styleKey ? target?.points ?? null : null,
        touchTargetBasis: target?.basis ?? null,
        staticRoleNameResult: role !== null && nameSource !== 'not statically detected' ? 'PASS' : 'FAIL',
        staticTouchTargetResult: targetStatus,
        deviceAcceptance: 'EXTERNAL-BLOCKED — TalkBack/VoiceOver, focus order, rendered target size and keyboard behavior not run on a device'
      });
    }
  }
}
if (matrix.length !== 26) throw new Error(`ELEMENT_COUNT_MISMATCH expected=26 actual=${matrix.length}`);
if (matrix.some(row => row.staticRoleNameResult !== 'PASS')) throw new Error('STATIC_ROLE_OR_NAME_FAILURE');

const jsonPath = path.join(evidenceDir, 'native-interactive-element-matrix.json');
fs.writeFileSync(jsonPath, `${JSON.stringify({
  generatedAt: new Date().toISOString(),
  mainCommit,
  sourceDigest,
  count: matrix.length,
  note: 'Static source inventory; it does not measure rendered geometry or device accessibility behavior.',
  elements: matrix
}, null, 2)}\n`);
const columns = ['index','sourceFile','line','element','accessibilityRole','accessibleNameSource','sourceStyleAttribute','styleReference','originalAuditRecognizesStyle','supplementalStyleDeclaration','declaredTouchTargetPt','supplementalPaddingDerivedPt','touchTargetBasis','staticRoleNameResult','staticTouchTargetResult','deviceAcceptance'];
const quote = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
const csv = [columns.join(','), ...matrix.map(row => columns.map(column => quote(row[column])).join(','))].join('\n') + '\n';
fs.writeFileSync(path.join(evidenceDir, 'native-interactive-element-matrix.csv'), csv);
console.log(JSON.stringify({mainCommit, sourceDigest, count: matrix.length, targetStatuses: matrix.reduce((acc, row) => (acc[row.staticTouchTargetResult] = (acc[row.staticTouchTargetResult] || 0) + 1, acc), {})}, null, 2));
