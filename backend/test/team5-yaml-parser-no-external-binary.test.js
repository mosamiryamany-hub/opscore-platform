'use strict';
// Regression guard for the root cause of the team5 matrix outage: the workflow
// permission matrix used to shell out to `ruby -ryaml`. Ruby is not present on
// every runner, so four assertions failed with spawn ENOENT while the policy
// itself was fine. The parser must stay dependency-free and in-process.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { parseWorkflow, parseYamlText } = require('../scripts/lib/yaml-subset');

const ROOT = path.resolve(__dirname, '..', '..');
const WF = path.join(ROOT, '.github', 'workflows');

test('workflow permission matrix does not depend on an external ruby binary', () => {
  const source = fs.readFileSync(path.join(__dirname, 'team5_workflow_permissions_matrix.test.js'), 'utf8');
  assert.equal(/spawnSync\(\s*'ruby'/.test(source), false, 'matrix test must not spawn ruby');
  assert.equal(/require\('node:child_process'\)/.test(source), false, 'matrix test must not spawn child processes');
  assert.match(source, /scripts\/lib\/yaml-subset/, 'matrix test must use the in-repo parser');
});

test('in-repo parser resolves every workflow file in the repository', () => {
  const files = fs.readdirSync(WF).filter((n) => n.endsWith('.yml') || n.endsWith('.yaml')).sort();
  assert.ok(files.length >= 30, 'expected the workflow directory to hold a real workflow set, saw ' + files.length);
  const failed = [];
  for (const name of files) {
    try {
      const parsed = parseWorkflow(fs.readFileSync(path.join(WF, name), 'utf8'), name);
      assert.ok(parsed.jobs && typeof parsed.jobs === 'object', name + ': jobs must be a mapping');
    } catch (error) {
      failed.push(name + ': ' + error.message);
    }
  }
  assert.deepEqual(failed, [], 'parser must resolve every workflow: ' + failed.join(' | '));
});

test('in-repo parser keeps permission inheritance and folded-scalar semantics', () => {
  const doc = parseYamlText([
    'permissions:',
    '  contents: read',
    'jobs:',
    '  inherited:',
    '    runs-on: ubuntu-latest',
    '  own:',
    '    runs-on: ubuntu-latest',
    '    permissions:',
    '      checks: write',
    '    steps:',
    '      - name: folded',
    '        run: >-',
    '          echo first',
    '',
    '          echo second'
  ].join('\n'));
  assert.deepEqual(doc.permissions, { contents: 'read' });
  assert.equal(Object.prototype.hasOwnProperty.call(doc.jobs.inherited, 'permissions'), false);
  assert.deepEqual(doc.jobs.own.permissions, { checks: 'write' });
  assert.equal(doc.jobs.own.steps[0].run, 'echo first\necho second');
});
