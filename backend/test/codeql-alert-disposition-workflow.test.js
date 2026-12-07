'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

test('CodeQL false-positive dismissal is main-only, SARIF-gated and alert-ID scoped', () => {
  const workflow = fs.readFileSync(
    path.resolve(__dirname, '../../.github/workflows/codeql.yml'),
    'utf8'
  );
  assert.match(workflow, /github\.event_name == 'push' && github\.ref == 'refs\/heads\/main' && matrix\.language == 'javascript-typescript'/);
  assert.match(workflow, /codeql-results\/javascript\.sarif/);
  assert.match(workflow, /suppressedLines\.size !== 3/);
  assert.match(workflow, /const alertNumbers = \[18, 39, 40\]/);
  assert.match(workflow, /dismissed_reason: 'false positive'/);
  assert.match(workflow, /security-events: write/);
  assert.ok(
    workflow.indexOf('Preserve CodeQL SARIF for review') <
      workflow.indexOf('Dismiss reviewed opaque-token fingerprint false positives'),
    'SARIF artifact must be preserved before any dismissal API call'
  );
  const marker = '          script: |\n';
  const start = workflow.indexOf(marker);
  assert.ok(start >= 0, 'main-only dismissal script must exist');
  const scriptBody = workflow.slice(start + marker.length);
  const script = scriptBody
    .split(/\r?\n/)
    .map(line => line.startsWith('            ') ? line.slice(12) : line)
    .join('\n');
  assert.doesNotThrow(() => new vm.Script('(async () => {\n' + script + '\n})'), 'dismissal script must be valid async JavaScript');
});
