import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runAudit, readOpeningTag, findElements, SCHEMA_VERSION } from './audit-native-acceptance.mjs';

const root = path.resolve(import.meta.dirname, '..');

function tempCopy() {
  const target = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-mobile-audit-'));
  fs.cpSync(root, target, {
    recursive: true,
    filter: source => {
      const relative = path.relative(root, source);
      if (!relative) return true;
      const top = relative.split(path.sep)[0];
      return !['node_modules', '.expo', 'dist', '.git'].includes(top);
    }
  });
  return target;
}

test('the mobile source tree passes every static native acceptance check', () => {
  const report = runAudit(root);
  assert.equal(report.schemaVersion, SCHEMA_VERSION);
  assert.equal(report.scope, 'SOURCE_CONTRACT_ONLY');
  assert.equal(report.summary.fail, 0, JSON.stringify(report.checks.filter(check => check.status === 'FAIL'), null, 2));
  assert.ok(report.summary.pass >= 15, `expected at least 15 passing source checks, got ${report.summary.pass}`);
  assert.ok(report.interactiveElementCount >= 20);
  assert.match(report.sourceDigest, /^[a-f0-9]{64}$/);
  const touchTargets = report.checks.find(check => check.id === 'A11Y-03');
  assert.equal(touchTargets.status, 'PASS');
  assert.ok(report.interactiveElements.length >= 26, 'existing controls cannot disappear from the audit');
  assert.equal(report.interactiveElementCount, report.interactiveElements.length);
  assert.ok(touchTargets.detail.includes(`interactiveElements=${report.interactiveElements.length} `));
  assert.match(touchTargets.detail, /declaredStylesChecked=\d+ minimumWidthAndHeight=48pt/);
  for (const element of report.interactiveElements) {
    assert.ok(element.componentFile && element.sourceLine && element.elementType);
    assert.ok(element.accessibilityRole);
    assert.ok(element.accessibleName);
    assert.notEqual(element.accessibleNameSource, 'missing');
    assert.notEqual(element.sourceHeightStatus, 'MISSING_STYLE');
    assert.equal(element.sourceWidthStatus, 'PASS_SOURCE_DECLARATION');
    assert.equal(element.sourceHeightStatus, 'PASS_SOURCE_DECLARATION');
    assert.equal(element.sourceGeometryStatus, 'MINIMUM_DECLARED_ON_BOTH_AXES');
    assert.equal(element.renderedMeasurementStatus, 'DEVICE_REQUIRED');
  }
});

test('the three previously unmeasured controls declare 48pt minimum width and height', () => {
  const report = runAudit(root);
  const expected = [
    ['src/components/CommandDashboard.js', 'S.viewAllButton'],
    ['src/components/NativeMapScreen.native.js', 'styles.dismissButton'],
    ['src/components/NativeMapScreen.native.js', 'styles.back']
  ];
  for (const [componentFile, styleReference] of expected) {
    const element = report.interactiveElements.find(row => row.componentFile === componentFile && row.styleReference === styleReference);
    assert.ok(element, `missing matrix row for ${componentFile}:${styleReference}`);
    assert.equal(element.declaredMinimumWidth, 48);
    assert.equal(element.declaredMinimumHeight, 48);
    assert.equal(element.sourceGeometryStatus, 'MINIMUM_DECLARED_ON_BOTH_AXES');
  }
});

test('a declared width below 48pt fails A11Y-03', () => {
  const copy = tempCopy();
  try {
    const target = path.join(copy, 'src', 'components', 'CommandDashboard.js');
    const source = fs.readFileSync(target, 'utf8');
    const tampered = source.replace('viewAllButton:{minHeight:48,minWidth:48', 'viewAllButton:{minHeight:48,minWidth:24');
    assert.notEqual(tampered, source);
    fs.writeFileSync(target, tampered);
    const report = runAudit(copy);
    const touchTarget = report.checks.find(check => check.id === 'A11Y-03');
    assert.equal(touchTarget.status, 'FAIL');
    assert.match(touchTarget.detail, /undersizedWidth=.*viewAllButton=24<=minWidth/);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('a missing static width declaration fails A11Y-03', () => {
  const copy = tempCopy();
  try {
    const target = path.join(copy, 'src', 'components', 'CommandDashboard.js');
    const source = fs.readFileSync(target, 'utf8');
    const tampered = source.replace('viewAllButton:{minHeight:48,minWidth:48,justifyContent:\'center\',alignItems:\'center\',paddingHorizontal:8}', 'viewAllButton:{minHeight:48,justifyContent:\'center\',alignItems:\'center\'}');
    assert.notEqual(tampered, source);
    fs.writeFileSync(target, tampered);
    const report = runAudit(copy);
    const touchTarget = report.checks.find(check => check.id === 'A11Y-03');
    assert.equal(touchTarget.status, 'FAIL');
    assert.match(touchTarget.detail, /unknownWidth=.*viewAllButton=unknown_width/);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('padding-only width is insufficient and fails A11Y-03', () => {
  const copy = tempCopy();
  try {
    const target = path.join(copy, 'src', 'components', 'CommandDashboard.js');
    const source = fs.readFileSync(target, 'utf8');
    const tampered = source.replace('viewAllButton:{minHeight:48,minWidth:48,', 'viewAllButton:{minHeight:48,');
    assert.notEqual(tampered, source);
    fs.writeFileSync(target, tampered);
    const report = runAudit(copy);
    const row = report.interactiveElements.find(element => element.styleReference === 'S.viewAllButton');
    assert.ok(row);
    assert.equal(row.declaredMinimumWidth, null);
    assert.equal(row.sourceWidthStatus, 'PADDING_LOWER_BOUND_BELOW_MINIMUM_CONTENT_EXCLUDED');
    assert.equal(report.checks.find(check => check.id === 'A11Y-03').status, 'FAIL');
    assert.equal(row.renderedMeasurementStatus, 'DEVICE_REQUIRED');
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('device, signing, store, rendered touch-target and measured-performance acceptance is never reported as PASS', () => {
  const report = runAudit(root);
  const deviceChecks = report.checks.filter(check => check.area === 'device');
  assert.ok(deviceChecks.length >= 4);
  for (const check of deviceChecks) assert.equal(check.status, 'DEVICE_REQUIRED', `${check.id} must stay DEVICE_REQUIRED`);
  const screenReader = report.checks.find(check => check.id === 'A11Y-06');
  assert.equal(screenReader.status, 'DEVICE_REQUIRED');
  const renderedTargets = report.checks.find(check => check.id === 'A11Y-07');
  assert.equal(renderedTargets.status, 'DEVICE_REQUIRED');
  assert.ok(renderedTargets.detail.includes(`all ${report.interactiveElements.length} interactive elements`));
});

test('a widened permission set fails the audit instead of passing silently', () => {
  const copy = tempCopy();
  try {
    const appJsonPath = path.join(copy, 'app.json');
    const appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8'));
    appJson.expo.android.permissions.push('ACCESS_BACKGROUND_LOCATION');
    appJson.expo.android.blockedPermissions = appJson.expo.android.blockedPermissions.filter(permission => permission !== 'android.permission.RECORD_AUDIO');
    fs.writeFileSync(appJsonPath, JSON.stringify(appJson, null, 2));
    const report = runAudit(copy);
    assert.ok(report.summary.fail >= 2);
    const failedIds = report.checks.filter(check => check.status === 'FAIL').map(check => check.id);
    assert.ok(failedIds.includes('PERM-01'));
    assert.ok(failedIds.includes('PERM-02'));
    assert.ok(failedIds.includes('PERM-04'));
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('an interactive element without a role or accessible name is caught', () => {
  const copy = tempCopy();
  try {
    const target = path.join(copy, 'src', 'components', 'MissionRoom.js');
    const source = fs.readFileSync(target, 'utf8');
    const tampered = source.replace(
      '<TouchableOpacity accessibilityRole="button" accessibilityLabel={`${label} filter`}',
      '<TouchableOpacity'
    );
    assert.notEqual(tampered, source);
    fs.writeFileSync(target, tampered);
    const report = runAudit(copy);
    const failedIds = report.checks.filter(check => check.status === 'FAIL').map(check => check.id);
    assert.ok(failedIds.includes('A11Y-01'), `expected A11Y-01 to fail, got ${failedIds.join(',')}`);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('an undersized declared touch target is caught', () => {
  const copy = tempCopy();
  try {
    const target = path.join(copy, 'src', 'components', 'MissionRoom.js');
    const source = fs.readFileSync(target, 'utf8');
    const tampered = source.replace(/(filter\s*:\s*\{[^}]*?minHeight\s*:\s*)48/, '$1' + '24');
    assert.notEqual(tampered, source);
    fs.writeFileSync(target, tampered);
    const report = runAudit(copy);
    const touchTarget = report.checks.find(check => check.id === 'A11Y-03');
    assert.equal(touchTarget.status, 'FAIL');
    assert.match(touchTarget.detail, /filter=24/);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('a styles.* reference is measured and an undersized map back target is caught', () => {
  const copy = tempCopy();
  try {
    const target = path.join(copy, 'src', 'components', 'NativeMapScreen.native.js');
    const source = fs.readFileSync(target, 'utf8');
    const tampered = source.replace('back: {minHeight: 48', 'back: {minHeight: 24');
    assert.notEqual(tampered, source);
    fs.writeFileSync(target, tampered);
    const report = runAudit(copy);
    const touchTarget = report.checks.find(check => check.id === 'A11Y-03');
    assert.equal(touchTarget.status, 'FAIL');
    assert.match(touchTarget.detail, /NativeMapScreen\.native\.js:styles\.back=24<=minHeight/);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('an interactive element without a style declaration is not omitted from touch-target classification', () => {
  const copy = tempCopy();
  try {
    const target = path.join(copy, 'src', 'components', 'CommandDashboard.js');
    const source = fs.readFileSync(target, 'utf8');
    const tampered = source.replace('onPress={onOpenMission} style={S.viewAllButton}', 'onPress={onOpenMission}');
    assert.notEqual(tampered, source);
    fs.writeFileSync(target, tampered);
    const report = runAudit(copy);
    const touchTarget = report.checks.find(check => check.id === 'A11Y-03');
    assert.equal(touchTarget.status, 'FAIL');
    assert.match(touchTarget.detail, /CommandDashboard\.js:TouchableOpacity@\d+=missing_style/);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('the JSX tag reader ignores attribute expressions, strings and nested braces', () => {
  const source = '<TouchableOpacity onPress={() => setShowSignup(false)} style={[S.a,b&&S.b]} accessibilityLabel="Close {dialog}">';
  const tag = readOpeningTag(source, 0);
  assert.ok(tag);
  assert.equal(tag.end, source.length);
  assert.equal(tag.selfClosing, false);
  assert.match(tag.attributes, /accessibilityLabel="Close \{dialog\}"/);
});

test('element scanning pairs each opener with its own children, not a sibling element', () => {
  const source = [
    '<View>',
    '<TouchableOpacity accessibilityRole="button" accessibilityLabel="One"><Text>First</Text></TouchableOpacity>',
    '<TouchableOpacity accessibilityRole="button" accessibilityLabel="Two"><Text>Second</Text></TouchableOpacity>',
    '</View>'
  ].join('\n');
  const elements = findElements(source, 'TouchableOpacity');
  assert.equal(elements.length, 2);
  assert.match(elements[0].children, /First/);
  assert.doesNotMatch(elements[0].children, /Second/);
  assert.match(elements[1].children, /Second/);
});
