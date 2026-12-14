'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawnSync } = require('node:child_process');
const ROOT = path.resolve(__dirname, '..', '..');
const WF = path.join(ROOT, '.github', 'workflows');
const ALLOWED_WRITES = new Map([
  ['codeql.yml:security-events', 'CodeQL SARIF upload requires security-events: write'],
  ['mobile-native-ux-dependency-resolution.yml:contents', 'workflow commits its generated dependency-resolution result'],
  ['mobile-sdk58-resolution.yml:contents', 'workflow commits its generated SDK resolution result'],
  ['vercel-deploy.yml:id-token', 'Vercel OIDC identity exchange requires id-token: write'],
  ['opscore-secure-release.yml:id-token', 'secure release OIDC identity exchange requires id-token: write'],
  ['opscore-final-deployment-binding.yml:id-token', 'deployment identity binding requires id-token: write'],
  ['team5-live-platform-evidence.yml:actions', 'workflow uploads and downloads its retained buyer evidence artifact']
]);
function parseYaml(file) {
  const ruby = "require 'yaml'; require 'json'; d=YAML.safe_load(File.read(ARGV[0]), aliases: true); abort('workflow root must be a mapping') unless d.is_a?(Hash); puts JSON.generate({'workflow'=>d['permissions'], 'jobs'=>d.fetch('jobs', {})})";
  const r = spawnSync('ruby', ['-e', ruby, file], { encoding: 'utf8' });
  assert.equal(r.status, 0, 'YAML parse failed for ' + file + ': ' + r.stderr);
  return JSON.parse(r.stdout);
}
function permissionMap(value, label) {
  if (value === 'read-all') return { __all: 'read' };
  assert.ok(value && typeof value === 'object' && !Array.isArray(value), label + ': explicit permission mapping required');
  for (const [scope, level] of Object.entries(value)) {
    assert.match(scope, /^[a-z-]+$/, label + ': invalid permission scope');
    assert.ok(['read', 'write', 'none'].includes(level), label + ': invalid permission level for ' + scope);
  }
  return value;
}
function allWorkflows() { return fs.readdirSync(WF).filter(n => n.endsWith('.yml') || n.endsWith('.yaml')).sort(); }
test('item216 semantic matrix parses every workflow and resolves job-level permission inheritance', () => {
  const names = allWorkflows();
  assert.ok(names.length >= 40, 'expected full workflow inventory, got ' + names.length);
  for (const name of names) {
    const parsed = parseYaml(path.join(WF, name));
    const workflow = permissionMap(parsed.workflow, name + ': workflow');
    assert.notEqual(parsed.workflow, 'write-all', name + ': workflow write-all forbidden');
    for (const [jobName, job] of Object.entries(parsed.jobs || {})) {
      const effective = job && Object.prototype.hasOwnProperty.call(job, 'permissions') ? job.permissions : workflow;
      assert.notEqual(effective, 'write-all', name + '/' + jobName + ': effective write-all forbidden');
      const map = permissionMap(effective, name + '/' + jobName + ': effective');
      for (const [scope, level] of Object.entries(map)) {
        if (level === 'write') {
          const reason = ALLOWED_WRITES.get(name + ':' + scope);
          assert.ok(reason, name + '/' + jobName + ': unjustified write grant ' + scope + ':write');
        }
      }
    }
  }
});
test('item216 inheritance semantics: job without permissions inherits workflow map; job map replaces it', () => {
  const fixture = ['name: fixture','permissions:','  contents: read','  actions: read','jobs:','  inherited:','    runs-on: ubuntu-latest','  override:','    runs-on: ubuntu-latest','    permissions:','      contents: none','      checks: write'].join('\n');
  const ruby = "require 'yaml'; require 'json'; d=YAML.safe_load(STDIN.read, aliases: true); w=d['permissions']; puts JSON.generate(d['jobs'].transform_values { |j| j.key?('permissions') ? j['permissions'] : w })";
  const r = spawnSync('ruby', ['-e', ruby], { input: fixture, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const effective = JSON.parse(r.stdout);
  assert.deepEqual(effective.inherited, { contents: 'read', actions: 'read' });
  assert.deepEqual(effective.override, { contents: 'none', checks: 'write' });
});
test('team5 live evidence workflow uses only supported GITHUB_TOKEN permissions and records blocked admin reads', () => {
  const parsed = parseYaml(path.join(WF, 'team5-live-platform-evidence.yml'));
  const permissions = parsed.jobs['signed-buyer-artifact'].permissions;
  assert.equal(permissions.administration, undefined);
  assert.equal(permissions.contents, 'read');
  assert.equal(permissions.deployments, 'read');
  assert.equal(permissions.actions, 'write');
});
test('buyer evidence signing uses the same stable key id default in every step', () => {
  const parsed = parseYaml(path.join(WF, 'team5-live-platform-evidence.yml'));
  const signingSteps = parsed.jobs['signed-buyer-artifact'].steps.filter(
    step => step.env && Object.prototype.hasOwnProperty.call(step.env, 'BUYER_EVIDENCE_HMAC_KEY')
  );
  assert.equal(signingSteps.length, 3);
  for (const step of signingSteps) {
    assert.equal(step.env.BUYER_EVIDENCE_HMAC_KEY_ID, "${{ vars.BUYER_EVIDENCE_HMAC_KEY_ID || 'repo-ci' }}");
  }
});
test('item217: production mutation workflows pin their protected GitHub environments', () => {
  const protect = fs.readFileSync(path.join(WF, 'protect-production-neon-branch.yml'), 'utf8');
  const del = fs.readFileSync(path.join(WF, 'ops-delete-named-neon-branches.yml'), 'utf8');
  assert.match(protect, /environment:\s*production-neon/);
  assert.match(del, /environment:\s*admin-cleanup/);
});
test('item214: preview migration workflow cannot use production-neon environment', () => {
  const apply = fs.readFileSync(path.join(WF, 'apply-preview-migrations.yml'), 'utf8');
  assert.doesNotMatch(apply, /environment:\s*production-neon/);
});

function temporaryYaml(t, source) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-team5-yaml-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  const file = path.join(directory, 'fixture.yml');
  fs.writeFileSync(file, source, 'utf8');
  return file;
}
test('YAML parser preserves folded text and blank-line paragraph boundaries', (t) => {
  const file = temporaryYaml(t, [
    'name: fixture',
    '',
    'permissions:',
    '  contents: read',
    '',
    'jobs:',
    '  folded:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - name: folded command',
    '        run: >-',
    '          echo first',
    '',
    '          echo second',
    ''
  ].join('\\n'));
  const parsed = parseYaml(file);
  assert.equal(parsed.jobs.folded.steps[0].run, 'echo first\\necho second');
});
test('YAML parser rejects invalid indentation instead of accepting a partial workflow', (t) => {
  const file = temporaryYaml(t, [
    'name: invalid',
    'jobs:',
    '  broken:',
    '    runs-on: ubuntu-latest',
    '      permissions:',
    '        contents: read',
    ''
  ].join('\\n'));
  assert.throws(() => parseYaml(file), /YAML parse failed/);
});
