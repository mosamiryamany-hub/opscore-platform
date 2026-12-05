'use strict';

// Section 2 / item 33 gate: `id-token: write` may exist only in allowlisted jobs,
// never at workflow level, and never inherited by any other job.
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const REPO_ROOT = path.resolve(__dirname, '..', '..');
const WORKFLOW_PATH = path.join(REPO_ROOT, '.github', 'workflows', 'vercel-deploy.yml');
const POLICY_PATH = path.join(REPO_ROOT, 'docs', 'security', 'OIDC_APPROVED_WORKFLOW_SCOPES.md');

const APPROVED_JOBS = ['deploy', 'release-sigstore-pr-acceptance'];

function parseWorkflow(text) {
  const lines = String(text).split(/\r?\n/);
  const top = { line: -1, perms: {} };
  const jobs = {};
  let currentJob = null;
  let i = 0;
  let inJobs = false;
  while (i < lines.length) {
    if (/^permissions:\s*$/.test(lines[i])) {
      top.line = i + 1;
      let j = i + 1;
      while (j < lines.length && /^\s{2}[a-z-]+:\s*\S+\s*$/.test(lines[j])) {
        const m = lines[j].match(/^\s{2}([a-z-]+):\s*(\S+)\s*$/);
        top.perms[m[1]] = m[2];
        j += 1;
      }
      i = j;
      continue;
    }
    if (/^jobs:\s*$/.test(lines[i])) { inJobs = true; i += 1; continue; }
    if (inJobs === false) { i += 1; continue; }
    const jobMatch = lines[i].match(/^  ([A-Za-z0-9_-]+):\s*$/);
    if (jobMatch) {
      currentJob = jobMatch[1];
      if (!jobs[currentJob]) jobs[currentJob] = { line: i + 1, perms: null };
      i += 1;
      continue;
    }
    if (/^    permissions:\s*$/.test(lines[i]) && currentJob) {
      const perms = {};
      let j = i + 1;
      while (j < lines.length && /^\s{6}[a-z-]+:\s*\S+\s*$/.test(lines[j])) {
        const m = lines[j].match(/^\s{6}([a-z-]+):\s*(\S+)\s*$/);
        perms[m[1]] = m[2];
        j += 1;
      }
      jobs[currentJob].perms = perms;
      i = j;
      continue;
    }
    i += 1;
  }
  return { top, jobs };
}

function jobsWithIdToken(text) {
  const { top, jobs } = parseWorkflow(text);
  const hits = [];
  if (top.perms['id-token']) hits.push({ job: '<workflow-level>', scope: top.perms['id-token'] });
  for (const [job, value] of Object.entries(jobs)) {
    if (value.perms && value.perms['id-token']) hits.push({ job, scope: value.perms['id-token'] });
  }
  return hits;
}

test('item33: workflow-level permissions never grant id-token', () => {
  const { top } = parseWorkflow(fs.readFileSync(WORKFLOW_PATH, 'utf8'));
  assert.ok(top.line > 0, 'workflow-level permissions block is required');
  assert.equal(top.perms['id-token'], undefined, 'id-token must not be granted at workflow level');
  assert.deepEqual(Object.keys(top.perms), ['contents'], 'workflow-level permissions must be contents only');
  assert.equal(top.perms.contents, 'read');
});

test('item33: exactly the allowlisted jobs can obtain an OIDC token', () => {
  const hits = jobsWithIdToken(fs.readFileSync(WORKFLOW_PATH, 'utf8'));
  assert.deepEqual(hits.map(h => h.job).sort(), [...APPROVED_JOBS].sort());
  assert.ok(hits.every(h => h.scope === 'write'), 'allowlisted jobs must request write');
});

test('item33: no other job inherits or declares id-token', () => {
  const text = fs.readFileSync(WORKFLOW_PATH, 'utf8');
  const { jobs } = parseWorkflow(text);
  const offenders = Object.entries(jobs)
    .filter(([job, v]) => !APPROVED_JOBS.includes(job) && v.perms && v.perms['id-token'])
    .map(([job]) => job);
  assert.deepEqual(offenders, [], 'unexpected job with id-token: ' + offenders.join(','));
  const inheriting = Object.entries(jobs).filter(([, v]) => v.perms === null).length;
  assert.ok(inheriting > 0, 'expected jobs that inherit only the workflow-level contents: read');
});

test('item33: the approved-scope policy document exists and stays in sync', () => {
  const doc = fs.readFileSync(POLICY_PATH, 'utf8');
  for (const job of APPROVED_JOBS) {
    assert.ok(doc.includes(job), `policy document must name the allowlisted job ${job}`);
  }
  assert.match(doc, /Fulcio|Rekor/, 'policy must justify the Sigstore keyless job');
  assert.match(doc, /Vercel/, 'policy must justify the Vercel deploy job');
  assert.match(doc, /required_reviewers/, 'policy must state the environment reviewer requirement');
});

test('item33 negative control: a third job with id-token is detected', () => {
  const text = fs.readFileSync(WORKFLOW_PATH, 'utf8');
  const lines = text.split(/\r?\n/);
  const jobsLine = lines.findIndex(l => /^jobs:\s*$/.test(l));
  assert.ok(jobsLine >= 0, 'workflow must declare jobs:');
  const injected = [
    ...lines.slice(0, jobsLine + 1),
    '  injected-control-job:',
    '    permissions:',
    '      contents: read',
    '      id-token: write',
    ...lines.slice(jobsLine + 1)
  ].join('\n');
  const hits = jobsWithIdToken(injected);
  assert.ok(hits.some(h => h.job === 'injected-control-job'),
    'detector must report the injected job, otherwise the gate is blind');
  assert.ok(hits.length > APPROVED_JOBS.length, 'injection must increase the hit count');
});
