import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  SCHEMA_VERSION,
  buildManifest,
  buildTreeDigest,
  compareDirectories,
  combineReports
} from './reproducible-bundle.mjs';

function workspace() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-repro-'));
}

function write(directory, relative, content) {
  const target = path.join(directory, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

test('a build-input manifest hashes the same inputs to the same digest, independent of walk order', () => {
  const a = workspace();
  const b = workspace();
  try {
    for (const directory of [a, b]) {
      write(directory, 'package.json', JSON.stringify({ name: 'opscore-mobile', version: '0.1.17' }));
      write(directory, 'package-lock.json', '{"lockfileVersion":3}');
      write(directory, 'App.js', 'export default function App(){return null}\n');
      write(directory, 'src/sync.js', 'export const flush = () => 1;\n');
      write(directory, 'node_modules/ignored.js', 'should not be hashed');
    }
    const manifestA = buildManifest(a);
    const manifestB = buildManifest(b);
    assert.equal(manifestA.schemaVersion, SCHEMA_VERSION);
    assert.equal(manifestA.digest, manifestB.digest);
    assert.equal(manifestA.fileCount, 4, 'node_modules must be excluded from build inputs');
    assert.equal(manifestA.package.version, '0.1.17');
    assert.match(manifestA.lockfileSha256, /^[a-f0-9]{64}$/);

    write(a, 'src/sync.js', 'export const flush = () => 2;\n');
    const changed = buildManifest(a);
    assert.notEqual(changed.digest, manifestA.digest, 'a changed source file must change the digest');
  } finally {
    fs.rmSync(a, { recursive: true, force: true });
    fs.rmSync(b, { recursive: true, force: true });
  }
});

test('two identical clean installs produce the same installed-tree digest', () => {
  const a = workspace();
  const b = workspace();
  try {
    for (const directory of [a, b]) {
      write(directory, 'node_modules/react/package.json', JSON.stringify({ version: '19.3.1' }));
      write(directory, 'node_modules/expo/package.json', JSON.stringify({ version: '58.0.26' }));
      write(directory, 'node_modules/.bin/expo', '#!/usr/bin/env node\n');
    }
    assert.equal(buildTreeDigest(a).digest, buildTreeDigest(b).digest);
    write(b, 'node_modules/expo/package.json', JSON.stringify({ version: '58.0.27' }));
    assert.notEqual(buildTreeDigest(a).digest, buildTreeDigest(b).digest);
  } finally {
    fs.rmSync(a, { recursive: true, force: true });
    fs.rmSync(b, { recursive: true, force: true });
  }
});

test('bundle comparison reports identical exports as identical', () => {
  const a = workspace();
  const b = workspace();
  try {
    for (const directory of [a, b]) {
      write(directory, '_expo/static/js/android/AppEntry.hbc', 'bundle-bytes');
      write(directory, 'assets/icon.png', 'png-bytes');
      write(directory, 'metadata.json', '{"version":0}');
    }
    const comparison = compareDirectories(a, b);
    assert.equal(comparison.identical, true);
    assert.equal(comparison.counts.changed, 0);
    assert.equal(comparison.comparedFileCount, 3);
    assert.match(comparison.digest, /^[a-f0-9]{64}$/);
  } finally {
    fs.rmSync(a, { recursive: true, force: true });
    fs.rmSync(b, { recursive: true, force: true });
  }
});

test('bundle comparison names every changed, missing and extra file', () => {
  const a = workspace();
  const b = workspace();
  try {
    write(a, '_expo/static/js/android/AppEntry.hbc', 'bundle-a');
    write(b, '_expo/static/js/android/AppEntry.hbc', 'bundle-b');
    write(a, 'assets/only-a.png', 'a');
    write(b, 'assets/only-b.png', 'b');
    write(a, 'metadata.json', '{"version":0}');
    write(b, 'metadata.json', '{"version":0}');
    const comparison = compareDirectories(a, b);
    assert.equal(comparison.identical, false);
    assert.deepEqual(comparison.counts, { onlyInA: 1, onlyInB: 1, changed: 1 });
    assert.equal(comparison.changed[0].path, '_expo/static/js/android/AppEntry.hbc');
    assert.notEqual(comparison.changed[0].sha256A, comparison.changed[0].sha256B);
  } finally {
    fs.rmSync(a, { recursive: true, force: true });
    fs.rmSync(b, { recursive: true, force: true });
  }
});

test('combined reports keep every named input so one artifact carries the whole proof', () => {
  const combined = combineReports([{ name: 'install-a', path: 'a.json', body: { digest: 'x' } }, { name: 'android', path: 'b.json', body: { identical: true } }]);
  assert.equal(combined.schemaVersion, SCHEMA_VERSION);
  assert.equal(combined.kind, 'report');
  assert.equal(combined.reports.length, 2);
  assert.equal(combined.reports[1].body.identical, true);
});
