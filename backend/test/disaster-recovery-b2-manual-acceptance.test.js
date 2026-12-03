'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');
const workflow = fs.readFileSync(path.join(root, '.github/workflows/disaster-recovery-operational-acceptance.yml'), 'utf8');
const script = fs.readFileSync(path.join(root, 'tests/disaster-recovery-operational-acceptance.sh'), 'utf8');

test('B2 paired-object writes require the exact manual workflow_dispatch confirmation', () => {
  assert.match(workflow, /workflow_dispatch:\s*\n\s+inputs:\s*\n\s+confirm_b2_write:/);
  assert.match(workflow, /I_AUTHORIZE_ONE_PAIRED_BUNDLE_WRITE/);
  assert.match(workflow, /github\.event_name == 'workflow_dispatch' && inputs\.confirm_b2_write == 'I_AUTHORIZE_ONE_PAIRED_BUNDLE_WRITE'/);
  assert.match(workflow, /github\.event_name != 'workflow_dispatch' \|\| inputs\.confirm_b2_write != 'I_AUTHORIZE_ONE_PAIRED_BUNDLE_WRITE'/);
});

test('B2 credentials are scoped only to the manually confirmed paired acceptance step', () => {
  const start = workflow.indexOf('      - name: Run paired-bundle upload, remote readback and restore against Backblaze B2');
  assert.ok(start >= 0, 'manual B2 acceptance step must exist');
  const end = workflow.indexOf('      - name: Upload immutable acceptance evidence', start);
  assert.ok(end > start, 'manual B2 step must end before evidence upload');
  const block = workflow.slice(start, end);
  for (const name of [
    'OPSC_BACKUP_B2_BUCKET_NAME',
    'OPSC_BACKUP_B2_S3_ENDPOINT_URL',
    'OPSC_BACKUP_B2_REGION',
    'OPSC_BACKUP_B2_APPLICATION_KEY_ID',
    'OPSC_BACKUP_B2_APPLICATION_KEY'
  ]) assert.ok(block.includes(name), 'missing expected secret binding: ' + name);
  assert.match(block, /if: github\.event_name == 'workflow_dispatch' && inputs\.confirm_b2_write == 'I_AUTHORIZE_ONE_PAIRED_BUNDLE_WRITE'/);
  assert.match(workflow, /permissions:\\s*\\n\\s+contents: read/);
  assert.doesNotMatch(workflow, /contents: write|git push|delete-object|bypass-governance-retention|rclone delete/);
  assert.doesNotMatch(script, /delete-object|bypass-governance-retention|rclone delete/);
});

test('paired B2 acceptance uploads and downloads using the production adapter and exact SHA pin', () => {
  assert.match(script, /if \[\[ "\$\{OPSC_DR_B2_ACCEPTANCE:-0\}" == "1" \]\]; then/);
  assert.match(script, /self-hosted-offhost-backup\.js" pack/);
  assert.match(script, /self-hosted-offhost-backup\.js" download/);
  assert.match(script, /OPSC_OFFHOST_EXPECTED_DOWNLOAD_SHA256/);
  assert.match(script, /B2_PAIRED_BUNDLE_SHA256_MISMATCH/);
  assert.match(script, /B2_PAIRED_BUNDLE_SIZE_MISMATCH/);
  assert.match(script, /RESTORE_BUNDLE="\$TMP\/b2-downloaded\.bundle\.aesgcm"/);
  assert.match(script, /cat "\$RESTORE_BUNDLE" \| node "\$BUNDLE" unpack/);
});

test('B2 evidence requires versioning, Governance Object Lock and adapter readback', () => {
  assert.match(script, /\.offHostBackup\.versioning == "ENABLED"/);
  assert.match(script, /\.offHostBackup\.objectLock == "GOVERNANCE"/);
  assert.match(script, /\.offHostBackup\.remoteReadback == "PASS"/);
  assert.match(script, /B2_PAIRED_BUNDLE_PASS/);
  assert.match(script, /b2-paired-bundle-roundtrip\.json/);
});
