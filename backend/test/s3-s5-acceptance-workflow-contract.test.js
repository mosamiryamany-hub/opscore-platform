'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const repoRoot = path.resolve(__dirname, '../..');
function readWorkflow(relativePath) {
  return fs.readFileSync(path.join(repoRoot, relativePath), 'utf8');
}

test('S3-S5 acceptance forwards only the required Neon/Vercel secrets to PostgreSQL Preview acceptance', () => {
  const workflow = readWorkflow('.github/workflows/s3-s5-postgres-docker-acceptance.yml');
  assert.match(workflow, /permissions:\s*\n\s+contents:\s*read/);
  assert.doesNotMatch(workflow, /^\s*secrets:\s*inherit\s*$/m);
  assert.match(workflow, /postgres18-isolated-acceptance:[\s\S]*?uses:\s*\.\/\.github\/workflows\/digital-twin-postgres-live\.yml[\s\S]*?secrets:\s*\n\s+NEON_API_KEY:\s*\$\{\{\s*secrets\.NEON_API_KEY\s*\}\}[\s\S]*?VERCEL_TOKEN:\s*\$\{\{\s*secrets\.VERCEL_TOKEN\s*\}\}[\s\S]*?VERCEL_PROJECT_ID:\s*\$\{\{\s*secrets\.VERCEL_PROJECT_ID\s*\}\}/);
  assert.match(workflow, /uses:\s*\.\/\.github\/workflows\/self-hosted-local-acceptance\.yml/);
  assert.doesNotMatch(workflow, /self-hosted-docker-acceptance:[\s\S]*?secrets:/);
  const reusable = readWorkflow('.github/workflows/digital-twin-postgres-live.yml');
  assert.match(reusable, /workflow_call:[\s\S]*?NEON_API_KEY:[\s\S]*?VERCEL_TOKEN:[\s\S]*?VERCEL_PROJECT_ID:/);
});

test('self-hosted Docker acceptance does not require Neon, Vercel, or injected repository secrets', () => {
  const workflow = readWorkflow('.github/workflows/self-hosted-local-acceptance.yml');
  assert.doesNotMatch(workflow, /^\s*secrets:\s*inherit\s*$/m);
  assert.doesNotMatch(workflow, /\$\{\{\s*secrets\./);
  assert.doesNotMatch(workflow, /NEON_API_KEY|VERCEL_TOKEN|BACKBLAZE|B2_APPLICATION_KEY/);
});

test('PostgreSQL 18 acceptance executes a live injected migration failure rollback drill', () => {
  const workflow = readWorkflow('.github/workflows/digital-twin-postgres-live.yml');
  assert.match(workflow, /Inject a live migration failure and verify DDL plus ledger rollback/);
  assert.match(workflow, /node scripts\/test-postgres-migration-rollback-live\.js/);
  assert.ok(fs.existsSync(path.join(repoRoot, 'backend/scripts/test-postgres-migration-rollback-live.js')));
});
