#!/usr/bin/env node
/**
 * Static native acceptance audit for the OpsCore mobile package.
 *
 * Scope, stated plainly: this audit proves source-level declarations only.
 * It cannot prove screen-reader speech, focus order, keyboard navigation,
 * measured frame times on low-end hardware, real permission prompts, or
 * signing. Those stay DEVICE_REQUIRED and are never reported as PASS here.
 *
 * Usage: node scripts/audit-native-acceptance.mjs [--out <file>] [--root <mobile dir>]
 * Exit code: 0 when no source check fails, 1 when a source check fails.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const SCHEMA_VERSION = 'opscore.mobile-native-acceptance-audit.v1';
const MIN_TOUCH_TARGET = 48;
const INTERACTIVE_TAGS = ['TouchableOpacity', 'Pressable'];

function sha256(text) {
  return crypto.createHash('sha256').update(text).digest('hex');
}

function listSourceFiles(root) {
  const results = [];
  const walk = (relative) => {
    const absolute = relative ? path.join(root, relative) : root;
    for (const entry of fs.readdirSync(absolute, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const child = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (['node_modules', '.expo', 'dist', 'assets'].includes(entry.name)) continue;
        walk(child);
      } else if (entry.isFile() && /\.(?:js|mjs|json|jsx)$/.test(entry.name) && !entry.name.endsWith('package-lock.json')) {
        results.push(child);
      }
    }
  };
  walk('');
  return results;
}

/**
 * Reads an opening JSX tag starting at `source[from] === '<'`. Tracks string
 * literals plus {}, () and [] nesting so attribute expressions with arrows,
 * ternaries and template literals do not terminate the tag early.
 */
export function readOpeningTag(source, from) {
  let index = from + 1;
  let depth = 0;
  let quote = null;
  while (index < source.length) {
    const character = source[index];
    if (quote) {
      if (character === '\\') { index += 2; continue; }
      if (character === quote) quote = null;
      index += 1;
      continue;
    }
    if (character === '"' || character === "'" || character === '`') { quote = character; index += 1; continue; }
    if (character === '{' || character === '(' || character === '[') { depth += 1; index += 1; continue; }
    if (character === '}' || character === ')' || character === ']') { depth -= 1; index += 1; continue; }
    if (character === '>' && depth === 0) {
      const selfClosing = source[index - 1] === '/';
      return { attributes: source.slice(from, index + 1), end: index + 1, selfClosing };
    }
    index += 1;
  }
  return null;
}

export function findElements(source, tagName) {
  const elements = [];
  const opener = new RegExp(`<${tagName}(?=[\\s/>])`, 'g');
  let match;
  while ((match = opener.exec(source))) {
    const tag = readOpeningTag(source, match.index);
    if (!tag) continue;
    let children = '';
    if (!tag.selfClosing) {
      const closer = `</${tagName}>`;
      const nested = new RegExp(`<${tagName}(?=[\\s/>])`, 'g');
      nested.lastIndex = tag.end;
      let cursor = tag.end;
      let depth = 1;
      let nextNested = nested.exec(source);
      while (cursor < source.length) {
        const closeIndex = source.indexOf(closer, cursor);
        if (closeIndex === -1) break;
        const nextOpen = nextNested && nextNested.index < closeIndex ? nextNested : null;
        if (nextOpen) {
          const nestedTag = readOpeningTag(source, nextOpen.index);
          if (nestedTag && !nestedTag.selfClosing) {
            depth += 1;
            nested.lastIndex = nestedTag.end;
            nextNested = nested.exec(source);
          } else {
            nextNested = nested.exec(source);
          }
          cursor = nestedTag ? nestedTag.end : nextOpen.index + 1;
          continue;
        }
        depth -= 1;
        cursor = closeIndex + closer.length;
        if (depth === 0) {
          children = source.slice(tag.end, closeIndex);
          break;
        }
        nextNested = nested.exec(source);
      }
    }
    elements.push({ start: match.index, attributes: tag.attributes, children });
    opener.lastIndex = tag.end;
  }
  return elements;
}

function hasTextContent(children) {
  if (!children) return false;
  const textNodes = [...children.matchAll(/>([^<>{}]*)[<]/g)].map(match => match[1].trim()).filter(Boolean);
  const expressions = [...children.matchAll(/\{([^}]*)\}/g)].map(match => match[1].trim());
  const literalWords = textNodes.some(text => /[A-Za-z\u0600-\u06FF]{2,}/.test(text));
  const expressiveNames = expressions.some(expr => /^[A-Za-z_$][A-Za-z0-9_$.]*$/.test(expr) && !/^(?:true|false|null|undefined)$/.test(expr));
  return literalWords || expressiveNames;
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

function styleReferenceOf(attributes) {
  const direct = /\bstyle\s*=\s*\{\s*(S|styles)\.([A-Za-z0-9_]+)/.exec(attributes);
  if (direct) return { namespace: direct[1], key: direct[2] };
  const array = /\bstyle\s*=\s*\{\s*\[\s*(S|styles)\.([A-Za-z0-9_]+)/.exec(attributes);
  return array ? { namespace: array[1], key: array[2] } : null;
}

function measureDeclaredTargetHeight(styleBlock) {
  if (!styleBlock) return null;
  const values = {};
  for (const [name, raw] of Object.entries({
    minHeight: /minHeight\s*:\s*(\d+)/.exec(styleBlock),
    height: /(?:^|[,{\s])height\s*:\s*(\d+)/.exec(styleBlock),
    paddingVertical: /paddingVertical\s*:\s*(\d+)/.exec(styleBlock),
    padding: /(?:^|[,{\s])padding\s*:\s*(\d+)/.exec(styleBlock)
  })) {
    if (raw) values[name] = Number(raw[1]);
  }
  if (values.minHeight) return { height: values.minHeight, basis: 'minHeight' };
  if (values.height) return { height: values.height, basis: 'height' };
  const vertical = values.paddingVertical || values.padding;
  if (vertical) return { height: vertical * 2, basis: vertical === values.padding ? 'padding' : 'paddingVertical', excludesContent: true };
  return null;
}

function measureDeclaredTargetWidth(styleBlock) {
  if (!styleBlock) return null;
  const values = {};
  for (const [name, raw] of Object.entries({
    minWidth: /minWidth\s*:\s*(\d+)/.exec(styleBlock),
    width: /(?:^|[,\{\s])width\s*:\s*(\d+)/.exec(styleBlock),
    paddingHorizontal: /paddingHorizontal\s*:\s*(\d+)/.exec(styleBlock),
    padding: /(?:^|[,\{\s])padding\s*:\s*(\d+)/.exec(styleBlock)
  })) {
    if (raw) values[name] = Number(raw[1]);
  }
  if (values.minWidth) return { width: values.minWidth, basis: 'minWidth' };
  if (values.width) return { width: values.width, basis: 'width' };
  const horizontal = values.paddingHorizontal || values.padding;
  if (horizontal) return { width: horizontal * 2, basis: horizontal === values.padding ? 'padding' : 'paddingHorizontal', excludesContent: true };
  return null;
}

function buildInteractiveElementMatrix(interactive, sources) {
  return interactive.map((element, index) => {
    const styleReference = styleReferenceOf(element.attributes);
    const styleKey = styleReference ? `${styleReference.namespace}.${styleReference.key}` : null;
    const styleBlock = styleReference ? findStyleBlock(sources[element.file] || '', styleReference.key) : null;
    const height = measureDeclaredTargetHeight(styleBlock);
    const width = measureDeclaredTargetWidth(styleBlock);
    const role = /\baccessibilityRole\s*=\s*(["'])(.*?)\1/.exec(element.attributes)?.[2] || null;
    const literalLabel = /\baccessibilityLabel\s*=\s*(["'])(.*?)\1/.exec(element.attributes)?.[2] || null;
    const hasLabelAttribute = /\baccessibilityLabel\s*=/.test(element.attributes);
    const visibleText = [...element.children.matchAll(/>([^<>{}]*)[<]/g)]
      .map(match => match[1].trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
    const accessibleNameSource = literalLabel ? 'literal accessibilityLabel'
      : hasLabelAttribute ? 'dynamic accessibilityLabel'
        : hasTextContent(element.children) ? 'visible text child' : 'missing';
    const accessibleName = literalLabel || (hasLabelAttribute ? 'dynamic accessibilityLabel expression'
      : visibleText || (hasTextContent(element.children) ? 'visible text or expression child' : 'missing'));
    const heightStatus = !styleReference || !styleBlock ? 'MISSING_STYLE'
      : !height ? 'HEIGHT_NOT_STATICALLY_DECLARED'
        : height.height < MIN_TOUCH_TARGET ? 'BELOW_MINIMUM' : 'PASS_SOURCE_DECLARATION';
    const widthStatus = !width ? 'WIDTH_NOT_STATICALLY_DECLARED'
      : width.excludesContent
        ? width.width < MIN_TOUCH_TARGET ? 'PADDING_LOWER_BOUND_BELOW_MINIMUM_CONTENT_EXCLUDED' : 'PADDING_LOWER_BOUND_AT_LEAST_MINIMUM'
        : width.width < MIN_TOUCH_TARGET ? 'DECLARED_BELOW_MINIMUM' : 'PASS_SOURCE_DECLARATION';
    const sourceLine = element.line || (sources[element.file].slice(0, element.start).match(/\n/g) || []).length + 1;
    return {
      index: index + 1,
      componentFile: element.file,
      sourceLine,
      elementType: element.tagName,
      accessibilityRole: role,
      accessibleName,
      accessibleNameSource,
      styleReference: styleKey,
      declaredMinimumWidth: width && !width.excludesContent ? width.width : null,
      sourceWidthLowerBound: width?.width ?? null,
      declaredWidthBasis: width?.basis ?? null,
      sourceWidthStatus: widthStatus,
      declaredMinimumHeight: height?.height ?? null,
      declaredHeightBasis: height?.basis ?? null,
      sourceHeightStatus: heightStatus,
      sourceGeometryStatus: widthStatus === 'PASS_SOURCE_DECLARATION' && heightStatus === 'PASS_SOURCE_DECLARATION'
        ? 'MINIMUM_DECLARED_ON_BOTH_AXES' : 'PARTIAL_SOURCE_DECLARATION',
      renderedWidthDp: null,
      renderedHeightDp: null,
      renderedMeasurementStatus: 'DEVICE_REQUIRED'
    };
  });
}

function check(id, area, title, evaluate) {
  const outcome = evaluate();
  return { id, area, title, status: outcome.status, detail: outcome.detail };
}

function pass(detail) { return { status: 'PASS', detail }; }
function fail(detail) { return { status: 'FAIL', detail }; }
function deviceRequired(detail) { return { status: 'DEVICE_REQUIRED', detail }; }

export function runAudit(root) {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const exists = file => fs.existsSync(path.join(root, file));
  const appJson = JSON.parse(read('app.json')).expo;
  const packageJson = JSON.parse(read('package.json'));
  const lockfile = JSON.parse(read('package-lock.json'));
  const eas = exists('eas.json') ? JSON.parse(read('eas.json')) : {};
  const privacyManifest = exists('PrivacyInfo.xcprivacy') ? read('PrivacyInfo.xcprivacy') : '';
  const networkPolicy = exists('plugins/with-android-network-policy.js') ? read('plugins/with-android-network-policy.js') : '';
  const sourceFiles = listSourceFiles(root).filter(file => /\.(?:js|mjs)$/.test(file) && !file.startsWith('scripts/'));
  const sources = Object.fromEntries(sourceFiles.map(file => [file, read(file)]));

  const checks = [];

  checks.push(check('PERM-01', 'permissions', 'Android declares only the field permissions the app uses', () => {
    const declared = [...(appJson.android?.permissions || [])].sort();
    const expected = ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION', 'CAMERA'];
    return JSON.stringify(declared) === JSON.stringify(expected)
      ? pass(`declared=${declared.join(',')}`)
      : fail(`declared=${declared.join(',')} expected=${expected.join(',')}`);
  }));

  checks.push(check('PERM-02', 'permissions', 'Media, storage, overlay and background-location permissions are blocked', () => {
    const blocked = appJson.android?.blockedPermissions || [];
    const required = [
      'android.permission.READ_MEDIA_IMAGES',
      'android.permission.READ_MEDIA_VIDEO',
      'android.permission.READ_MEDIA_VISUAL_USER_SELECTED',
      'android.permission.READ_EXTERNAL_STORAGE',
      'android.permission.WRITE_EXTERNAL_STORAGE',
      'android.permission.ACCESS_BACKGROUND_LOCATION',
      'android.permission.RECORD_AUDIO',
      'android.permission.SYSTEM_ALERT_WINDOW'
    ];
    const missing = required.filter(permission => !blocked.includes(permission));
    return missing.length === 0 ? pass(`blocked=${required.length}`) : fail(`missing=${missing.join(',')}`);
  }));

  checks.push(check('PERM-03', 'permissions', 'Camera plugin does not request audio recording', () => {
    const cameraPlugin = (appJson.plugins || []).find(plugin => (Array.isArray(plugin) ? plugin[0] : plugin) === 'expo-camera');
    const options = Array.isArray(cameraPlugin) ? cameraPlugin[1] : {};
    return options?.recordAudioAndroid === false && options?.barcodeScannerEnabled === true
      ? pass('recordAudioAndroid=false barcodeScannerEnabled=true')
      : fail(`cameraPluginOptions=${JSON.stringify(options || {})}`);
  }));

  checks.push(check('PERM-04', 'permissions', 'No background location mode is enabled on either platform', () => {
    const problems = [];
    if ((appJson.android?.permissions || []).includes('ACCESS_BACKGROUND_LOCATION')) problems.push('android.permission.ACCESS_BACKGROUND_LOCATION declared');
    const categories = JSON.stringify(appJson);
    for (const flag of ['isAndroidBackgroundLocationEnabled', 'isIosBackgroundLocationEnabled']) {
      const pattern = new RegExp(`${flag}\\\\s*:\\\\s*true`);
      if (pattern.test(categories)) problems.push(`${flag}=true`);
    }
    const backgroundModes = appJson.ios?.infoPlist?.UIBackgroundModes || [];
    if (backgroundModes.some(mode => String(mode).toLowerCase().includes('location'))) problems.push('UIBackgroundModes includes location');
    return problems.length ? fail(problems.join('; ')) : pass('foreground-only location: no background permission, flag or iOS background location mode');
  }));

  checks.push(check('PERM-05', 'permissions', 'Android manifest blocks cleartext traffic', () => {
    if (/usesCleartextTraffic[^\n]{0,40}=\s*['"]false['"]/.test(networkPolicy)) return pass('android:usesCleartextTraffic=false set by the network policy plugin');
    if (/cleartextTrafficPermitted['"?]*\s*[:=]\s*['"]?false/.test(networkPolicy)) return pass('cleartextTrafficPermitted=false declared');
    return fail('network policy plugin does not force cleartext traffic off');
  }));

  checks.push(check('PERM-06', 'permissions', 'Android backup is disabled and the secure store is excluded from backup', () => {
    const secureStore = (appJson.plugins || []).find(plugin => (Array.isArray(plugin) ? plugin[0] : plugin) === 'expo-secure-store');
    const secureStoreOptions = Array.isArray(secureStore) ? secureStore[1] : {};
    return appJson.android?.allowBackup === false && secureStoreOptions?.configureAndroidBackup === true
      ? pass('allowBackup=false configureAndroidBackup=true')
      : fail(`allowBackup=${appJson.android?.allowBackup} configureAndroidBackup=${secureStoreOptions?.configureAndroidBackup}`);
  }));

  checks.push(check('PERM-07', 'permissions', 'iOS usage descriptions exist for every requested capability', () => {
    const info = appJson.ios?.infoPlist || {};
    const required = ['NSLocationWhenInUseUsageDescription', 'NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription', 'NSFaceIDUsageDescription'];
    const missing = required.filter(key => !String(info[key] || '').trim());
    return missing.length === 0 ? pass(`descriptions=${required.length}`) : fail(`missing=${missing.join(',')}`);
  }));

  checks.push(check('PERM-08', 'permissions', 'iOS privacy manifest declares every accessed API category with a reason code', () => {
    const types = [...privacyManifest.matchAll(/NSPrivacyAccessedAPICategory[A-Za-z]+/g)].map(match => match[0]);
    const reasons = [...privacyManifest.matchAll(/<string>([A-Z0-9]{4}\.\d+)<\/string>/g)].map(match => match[1]);
    if (!types.length) return fail('declared=none');
    if (reasons.length < types.length) return fail(`categories=${types.join(',')} reasonCodes=${reasons.join(',') || 'none'}`);
    if (!/NSPrivacyTracking<\/key>\s*<false\/>/.test(privacyManifest)) return fail('NSPrivacyTracking is not explicitly false');
    return pass(`categories=${types.join(',')} reasonCodes=${reasons.join(',')}`);
  }));

  const interactive = [];
  for (const [file, source] of Object.entries(sources)) {
    for (const tagName of INTERACTIVE_TAGS) {
      for (const element of findElements(source, tagName)) interactive.push({ file, tagName, ...element });
    }
  }
  interactive.sort((a, b) => a.file.localeCompare(b.file) || a.start - b.start);
  const interactiveMatrix = buildInteractiveElementMatrix(interactive, sources);

  checks.push(check('A11Y-01', 'accessibility', 'Every interactive element declares an accessibility role', () => {
    const missing = interactive.filter(element => !/accessibilityRole\s*=/.test(element.attributes));
    return missing.length === 0
      ? pass(`interactiveElements=${interactive.length}`)
      : fail(`${missing.length}/${interactive.length} without role: ${missing.slice(0, 6).map(element => `${element.file}:${element.tagName}@${element.start}`).join(' ')}`);
  }));

  checks.push(check('A11Y-02', 'accessibility', 'Every interactive element exposes an accessible name', () => {
    const unnamed = interactive.filter(element => !/accessibilityLabel\s*=/.test(element.attributes) && !hasTextContent(element.children));
    return unnamed.length === 0
      ? pass(`interactiveElements=${interactive.length}`)
      : fail(`${unnamed.length}/${interactive.length} without label or text child: ${unnamed.slice(0, 6).map(element => `${element.file}:${element.tagName}@${element.start}`).join(' ')}`);
  }));

  checks.push(check('A11Y-03', 'accessibility', `Source-declared horizontal and vertical touch targets are at least ${MIN_TOUCH_TARGET}pt`, () => {
    const undersizedHeight = interactiveMatrix
      .filter(element => element.sourceHeightStatus === 'BELOW_MINIMUM')
      .map(element => `${element.componentFile}:${element.styleReference}=${element.declaredMinimumHeight}<=${element.declaredHeightBasis}`);
    const unknownHeight = interactiveMatrix
      .filter(element => element.sourceHeightStatus === 'HEIGHT_NOT_STATICALLY_DECLARED')
      .map(element => `${element.componentFile}:${element.styleReference}=unknown_height`);
    const undersizedWidth = interactiveMatrix
      .filter(element => ['DECLARED_BELOW_MINIMUM', 'PADDING_LOWER_BOUND_BELOW_MINIMUM_CONTENT_EXCLUDED'].includes(element.sourceWidthStatus))
      .map(element => `${element.componentFile}:${element.styleReference}=${element.sourceWidthLowerBound}<=${element.declaredWidthBasis || 'unknown_width'}`);
    const unknownWidth = interactiveMatrix
      .filter(element => element.sourceWidthStatus === 'WIDTH_NOT_STATICALLY_DECLARED')
      .map(element => `${element.componentFile}:${element.styleReference}=unknown_width`);
    const unclassified = interactiveMatrix
      .filter(element => element.sourceHeightStatus === 'MISSING_STYLE' || !element.styleReference)
      .map(element => `${element.componentFile}:${element.elementType}@${element.sourceLine}=missing_style`);
    const incompleteMatrix = interactiveMatrix.length !== interactive.length
      ? [`matrix_rows=${interactiveMatrix.length} interactive_elements=${interactive.length}`] : [];
    if (undersizedHeight.length || unknownHeight.length || undersizedWidth.length || unknownWidth.length || unclassified.length || incompleteMatrix.length) {
      return fail(`undersizedHeight=${undersizedHeight.join(' ') || 'none'} unknownHeight=${unknownHeight.join(' ') || 'none'} undersizedWidth=${undersizedWidth.join(' ') || 'none'} unknownWidth=${unknownWidth.join(' ') || 'none'} unclassified=${unclassified.join(' ') || 'none'} matrix=${incompleteMatrix.join(' ') || 'complete'}`);
    }
    const declaredStyles = new Set(interactiveMatrix.map(element => `${element.componentFile}:${element.styleReference}`));
    return pass(`interactiveElements=${interactiveMatrix.length} declaredStylesChecked=${declaredStyles.size} minimumWidthAndHeight=${MIN_TOUCH_TARGET}pt`);
  }));

  checks.push(check('A11Y-04', 'accessibility', 'Dynamic type scaling is not disabled', () => {
    const offenders = Object.entries(sources)
      .filter(([, source]) => /allowFontScaling\s*=\s*\{?\s*false/.test(source))
      .map(([file]) => file);
    return offenders.length ? fail(`files=${offenders.join(',')}`) : pass('no allowFontScaling={false}');
  }));

  checks.push(check('A11Y-05', 'accessibility', 'Sync and authentication failures are announced as alerts', () => {
    const alertCount = Object.values(sources).reduce((total, source) => total + [...source.matchAll(/accessibilityRole="alert"/g)].length, 0);
    return alertCount >= 3 ? pass(`alertElements=${alertCount}`) : fail(`alertElements=${alertCount}`);
  }));

  checks.push(check('A11Y-06', 'accessibility', 'Screen reader speech, focus order and keyboard navigation on device', () =>
    deviceRequired('requires VoiceOver/TalkBack, hardware or emulator keyboard, and recorded focus order on a real build')));

  checks.push(check('A11Y-07', 'accessibility', 'Rendered touch target width and height measured on device', () =>
    deviceRequired(`requires rendered width and height measurements for all ${interactive.length} interactive elements on target hardware`)));

  checks.push(check('COMPAT-01', 'compatibility', 'Expo SDK, React Native and React versions agree with the lockfile', () => {
    const locked = version => lockfile.packages?.[`node_modules/${version}`]?.version;
    const pairs = [['expo', '58'], ['react-native', '0.88.1'], ['react', '19.3.1']];
    const problems = [];
    for (const [name, expected] of pairs) {
      const declared = String(packageJson.dependencies?.[name] || '');
      const resolved = locked(name);
      if (!declared.includes(expected)) problems.push(`${name}@${declared || 'missing'}!=${expected}`);
      if (!String(resolved || '').startsWith(expected.split('.')[0] === '58' ? '58.' : expected)) problems.push(`${name} lock=${resolved || 'missing'}`);
    }
    return problems.length ? fail(problems.join(' ')) : pass(`expo=${locked('expo')} react-native=${locked('react-native')} react=${locked('react')}`);
  }));

  checks.push(check('COMPAT-02', 'compatibility', 'EAS build profiles cover development, internal preview and production', () => {
    const profiles = Object.keys(eas.build || {});
    const missing = ['development', 'preview', 'production'].filter(profile => !profiles.includes(profile));
    const production = eas.build?.production || {};
    return missing.length === 0 && production.android?.buildType === 'app-bundle'
      ? pass(`profiles=${profiles.join(',')} productionAndroid=${production.android.buildType}`)
      : fail(`profiles=${profiles.join(',')} missing=${missing.join(',')} buildType=${production.android?.buildType}`);
  }));

  checks.push(check('COMPAT-03', 'compatibility', 'The new architecture is not disabled in configuration', () => {
    return appJson.newArchEnabled === false ? fail('newArchEnabled=false') : pass('newArchEnabled not disabled');
  }));

  checks.push(check('DEVICE-01', 'device', 'Signed Android artifact installed, upgraded and launched', () =>
    deviceRequired('owner-held upload key + physical/emulator device install and in-place upgrade')));

  checks.push(check('DEVICE-02', 'device', 'Signed iOS artifact installed on a registered device', () =>
    deviceRequired('owner-held Apple certificate, provisioning profile and a physical device')));

  checks.push(check('DEVICE-03', 'device', 'Real runtime permission prompts for camera, location and photos', () =>
    deviceRequired('requires granting, denying and revoking each permission on device')));

  checks.push(check('DEVICE-04', 'device', 'Measured low-end device performance and weak-network behaviour', () =>
    deviceRequired('requires measured frame times and throttled-network runs on supported hardware')));

  const summary = {
    pass: checks.filter(item => item.status === 'PASS').length,
    fail: checks.filter(item => item.status === 'FAIL').length,
    deviceRequired: checks.filter(item => item.status === 'DEVICE_REQUIRED').length
  };
  return {
    schemaVersion: SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    commit: process.env.GITHUB_SHA || process.env.OPSC_COMMIT || null,
    scope: 'SOURCE_CONTRACT_ONLY',
    scopeStatement: 'Static source audit. Device, signing, store and measured-performance acceptance is not claimed.',
    package: { name: packageJson.name, version: packageJson.version },
    sourceDigest: sha256(Object.entries(sources).map(([file, source]) => `${file} ${sha256(source)}`).sort().join('\n')),
    interactiveElementCount: interactive.length,
    interactiveElements: interactiveMatrix,
    minimumTouchTarget: MIN_TOUCH_TARGET,
    summary,
    checks
  };
}

function parseArgs(argv) {
  const args = { root: path.resolve(import.meta.dirname, '..'), out: null };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === '--out') { args.out = argv[index + 1]; index += 1; }
    else if (token === '--root') { args.root = argv[index + 1]; index += 1; }
    else throw new Error(`UNEXPECTED_ARGUMENT:${token}`);
  }
  return args;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (invokedDirectly) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const report = runAudit(args.root);
    const serialized = `${JSON.stringify(report, null, 2)}\n`;
    if (args.out) {
      fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
      fs.writeFileSync(args.out, serialized);
    }
    process.stdout.write(serialized);
    process.exitCode = report.summary.fail === 0 ? 0 : 1;
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ ok: false, reason: String(error?.message || error) })}\n`);
    process.exitCode = 2;
  }
}
