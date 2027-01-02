'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const sourceScript = path.resolve(__dirname, '../scripts/validate-visible-string-map-source.js');

test('visible source-map audit recognizes active keys and decodes HTML entities', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-visible-map-'));
  const scriptDir = path.join(root, 'backend', 'scripts');
  const webDir = path.join(root, 'backend', 'web');
  const i18nDir = path.join(webDir, 'i18n');
  const artifactDir = path.join(root, 'artifacts');
  fs.mkdirSync(scriptDir, { recursive: true });
  fs.mkdirSync(i18nDir, { recursive: true });
  fs.copyFileSync(sourceScript, path.join(scriptDir, 'validate-visible-string-map-source.js'));

  fs.writeFileSync(path.join(i18nDir, 'visible-string-map.json'), JSON.stringify({
    schemaVersion: 'opscore.visible-string-map.v1',
    sourceCommit: 'source-sha',
    strings: {
      'Text only represented by an active translation key': 'visible.0001',
      'OpsCore · standalone surface': 'visible.0002',
      'Genuinely unused historical wording': 'visible.0003'
    }
  }));
  fs.writeFileSync(path.join(webDir, 'index.html'),
    '<!doctype html><html><body><h1 data-i18n="visible.0001"></h1></body></html>');
  fs.writeFileSync(path.join(webDir, 'dynamic-copy.js'),
    'const label = "OpsCore &middot; standalone surface";');

  const run = spawnSync(process.execPath, [path.join(scriptDir, 'validate-visible-string-map-source.js')], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env, OPSC_I18N_ARTIFACT_DIR: artifactDir }
  });
  try {
    assert.equal(run.status, 0, run.stderr || run.stdout);
    const report = JSON.parse(fs.readFileSync(path.join(artifactDir, 'i18n-source-map-validation.json'), 'utf8'));
    assert.equal(report.unmappedCurrentVisibleStrings.length, 0);
    assert.equal(report.orphanedSourceMapEntries, 1);
    assert.deepEqual(report.orphanedEntries.map(entry => entry.key), ['visible.0003']);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
