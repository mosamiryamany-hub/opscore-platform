'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const WORKFLOW_PATH = path.resolve(
  __dirname,
  '../../.github/workflows/opscore-customer-demo-neon-migrations.yml'
);
const WORKFLOW = fs.readFileSync(WORKFLOW_PATH, 'utf8');
const DEMO_CONFIRMATION = 'APPLY_DEMO_WRITES br-solitary-paper-bl38xdgr opscore_demo';

function stepBlock(name) {
  const marker = `      - name: ${name}\n`;
  const start = WORKFLOW.indexOf(marker);
  assert.notEqual(start, -1, `workflow step not found: ${name}`);
  const next = WORKFLOW.indexOf('\n      - name:', start + marker.length);
  return WORKFLOW.slice(start, next === -1 ? WORKFLOW.length : next);
}

test('Demo migration writes remain dispatch-only and target the authorized isolated branch', () => {
  assert.match(WORKFLOW, /workflow_dispatch:\s*\n\s+inputs:\s*\n\s+confirmation:/);
  assert.ok(WORKFLOW.includes(`description: Type ${DEMO_CONFIRMATION} to authorize writes`), 'dispatch input must describe the exact pinned Demo target');
  assert.ok(
    WORKFLOW.includes("if: github.event_name == 'pull_request' || (github.ref == 'refs/heads/main' && (github.event_name == 'push' || github.event_name == 'workflow_dispatch'))"),
    'workflow dispatch and push must be restricted to main; pull requests remain read-only'
  );

  const dryRun = stepBlock('Verify migration plan and run dry-run');
  assert.doesNotMatch(dryRun, /^\s+if:/m, 'push and dispatch must both retain the read-only dry-run');
  assert.match(dryRun, /runtimeRolePreflight/, 'dry-run evidence must state whether the restricted runtime role exists');
  assert.match(dryRun, /GITHUB_EVENT_NAME.*workflow_dispatch/, 'manual apply must be blocked unless runtime role preflight passes');
  assert.match(dryRun, /ABSENT_REQUIRES_BOOTSTRAP_BEFORE_APPLY/, 'a read-only PR dry-run may report a missing runtime role without pretending it is ready');

  const confirmation = stepBlock('Require explicit Demo write confirmation');
  assert.match(confirmation, /if: github\.event_name == 'workflow_dispatch'/);
  assert.ok(confirmation.includes(DEMO_CONFIRMATION), 'typed confirmation must pin the exact isolated Demo target');

  const dispatchOnlySteps = [
    'Apply and verify migrations on the isolated Demo branch only',
    'Load active Demo HMAC key without logging secret material',
    'Verify signed RLS purposes on the real Neon Demo branch',
    'Generate one-time synthetic Demo credentials',
    'Seed synthetic customer Demo data on the isolated Neon branch'
  ];

  for (const name of dispatchOnlySteps) {
    const block = stepBlock(name);
    assert.match(
      block,
      /^\s+if: github\.event_name == 'workflow_dispatch'\s*$/m,
      `${name} must require explicit workflow_dispatch`
    );
  }

  const httpAcceptance = stepBlock('Verify authenticated customer journeys against Neon-backed HTTP server');
  assert.match(
    httpAcceptance,
    /^\s+if: github\.event_name == 'workflow_dispatch' && steps\.seed\.outputs\.new_seed == 'true'\s*$/m
  );

  const privateCredentials = stepBlock('Upload private one-day Demo credentials artifact');
  assert.match(
    privateCredentials,
    /^\s+if: github\.event_name == 'workflow_dispatch' && steps\.seed\.outputs\.new_seed == 'true'\s*$/m
  );

  const evidence = stepBlock('Upload exact-run Demo migration evidence');
  assert.match(evidence, /^\s+if: always\(\)\s*$/m, 'dry-run evidence must be retained for every eligible event');
});
