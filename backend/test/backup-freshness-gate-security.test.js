'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  assertSafeOutputPath,
  resolveOutputPath,
  writeOutputSafely
} = require('../scripts/backup-freshness-gate');

function withRunnerTemp(callback) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-freshness-'));
  const previous = process.env.RUNNER_TEMP;
  const previousOutput = process.env.OPSC_FRESHNESS_OUTPUT;
  process.env.RUNNER_TEMP = root;
  try {
    callback(root);
  } finally {
    if (previous === undefined) delete process.env.RUNNER_TEMP;
    else process.env.RUNNER_TEMP = previous;
    if (previousOutput === undefined) delete process.env.OPSC_FRESHNESS_OUTPUT;
    else process.env.OPSC_FRESHNESS_OUTPUT = previousOutput;
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('freshness output accepts only a JSON file under a trusted temporary root', () => {
  withRunnerTemp((root) => {
    const output = path.join(root, 'backup-freshness.json');
    assert.equal(assertSafeOutputPath(output), output);
    process.env.OPSC_FRESHNESS_OUTPUT = output;
    assert.equal(resolveOutputPath(), output);
  });
});

test('freshness output rejects paths outside trusted temporary roots', () => {
  withRunnerTemp(() => {
    assert.throws(
      () => assertSafeOutputPath(path.join(os.homedir(), 'opscore-freshness.json')),
      /OUTPUT_PATH_NOT_ALLOWED/
    );
  });
});

test('freshness output rejects symbolic links and never follows them', () => {
  withRunnerTemp((root) => {
    const sentinel = path.join(root, 'sentinel.txt');
    const output = path.join(root, 'backup-freshness.json');
    fs.writeFileSync(sentinel, 'unchanged', { mode: 0o600 });
    fs.symlinkSync(sentinel, output);
    assert.throws(() => writeOutputSafely(output, 'attacker-controlled'), /OUTPUT_PATH_NOT_ALLOWED/);
    assert.equal(fs.readFileSync(sentinel, 'utf8'), 'unchanged');
  });
});

test('freshness output is created exclusively with owner-only permissions', () => {
  withRunnerTemp((root) => {
    const output = path.join(root, 'backup-freshness.json');
    writeOutputSafely(output, '{"status":"PASS"}\n');
    assert.equal(fs.readFileSync(output, 'utf8'), '{"status":"PASS"}\n');
    assert.equal(fs.statSync(output).mode & 0o777, 0o600);
    assert.throws(() => writeOutputSafely(output, '{"status":"BREACH"}\n'), (error) => error.code === 'EEXIST');
  });
});
