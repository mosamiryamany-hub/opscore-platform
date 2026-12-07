'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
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
});
