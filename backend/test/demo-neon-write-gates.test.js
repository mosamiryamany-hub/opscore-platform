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
const SEED_SCRIPT_PATH = path.resolve(__dirname, '../scripts/seed-demo-postgres.js');
const SEED_SCRIPT = fs.readFileSync(SEED_SCRIPT_PATH, 'utf8');
const DEMO_CONFIRMATION = 'APPLY_DEMO_WRITES br-empty-forest-bl6pudf8 opscore_demo';

function stepBlock(name) {
  const marker = `      - name: ${name}\n`;
  const start = WORKFLOW.indexOf(marker);
  assert.notEqual(start, -1, `workflow step not found: ${name}`);
  const next = WORKFLOW.indexOf('\n      - name:', start + marker.length);
  return WORKFLOW.slice(start, next === -1 ? WORKFLOW.length : next);
}

test('Demo migration writes remain dispatch-only and target the authorized isolated branch', () => {
  assert.match(WORKFLOW, /workflow_dispatch:\s*\n\s+inputs:\s*\n\s+confirmation:/);
  assert.ok(
    WORKFLOW.includes("if: github.event_name == 'pull_request' || (github.ref == 'refs/heads/main' && (github.event_name == 'push' || github.event_name == 'workflow_dispatch'))"),
    'workflow dispatch and push must be restricted to main; pull requests remain read-only'
  );

  const dryRun = stepBlock('Verify migration plan and run dry-run');
  assert.doesNotMatch(dryRun, /^\s+if:/m, 'push and dispatch must both retain the read-only dry-run');

  const confirmation = stepBlock('Require explicit Demo write confirmation');
  assert.match(confirmation, /if: github\.event_name == 'workflow_dispatch'/);
  assert.ok(confirmation.includes(DEMO_CONFIRMATION), 'typed confirmation must pin the exact isolated Demo target');

  assert.match(SEED_SCRIPT, /projectId: 'steep-grass-96204086'/);
  assert.match(SEED_SCRIPT, /branchId: 'br-empty-forest-bl6pudf8'/);
  assert.match(SEED_SCRIPT, /host: 'ep-young-snow-bl0gyg3e\\.c-17\\.us-east-1\\.aws\\.neon\\.tech'/);
  assert.match(SEED_SCRIPT, /confirmation: 'opscore-customer-demo:br-empty-forest-bl6pudf8'/);
  assert.doesNotMatch(SEED_SCRIPT, /delicate-lake-72003710|br-divine-pine-bci896ws|ep-hidden-fog-bci5emef\\.c-16/,
    'Demo seed script must not retain retired Neon project, branch or host identities');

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
