'use strict';

// Defect prevented: a backup that silently ships an empty or unreachable
// attachment tree, so a restore "succeeds" with the database only.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { assertAttachmentPresence, walkFiles } = require('../scripts/self-hosted-backup-bundle.js');

function tree(files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'opscore-attach-'));
  fs.chmodSync(root, 0o700);
  for (const [rel, body] of Object.entries(files)) {
    const target = path.join(root, rel);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, body, { mode: 0o600 });
  }
  return root;
}

test('an empty attachment set is refused instead of producing a database-only bundle', () => {
  assert.throws(() => assertAttachmentPresence([]), /ATTACHMENT|EMPTY|MISSING/);
});

test('a populated attachment set is accepted', () => {
  assert.doesNotThrow(() => assertAttachmentPresence([{ path: 'master.dat', type: 'file', bytes: 1, sha256: 'x' }]));
});

test('walkFiles captures nested directories and files with digests', async () => {
  const root = tree({ 'a/b/c.dat': 'payload-c', 'a/b/d.dat': 'payload-d' });
  try {
    const snapshot = await walkFiles(root, 1 << 20);
    const files = snapshot.entries.filter(entry => entry.type === 'file').map(entry => entry.path).sort();
    assert.deepEqual(files, ['a/b/c.dat', 'a/b/d.dat']);
    assert.ok(snapshot.totalBytes >= 16);
    for (const entry of snapshot.entries.filter(e => e.type === 'file')) {
      assert.match(entry.sha256, /^[0-9a-f]{64}$/, 'every attachment must carry a content digest');
    }
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});

test('a missing attachment root fails closed rather than yielding an empty manifest', async () => {
  const missing = path.join(os.tmpdir(), 'opscore-absent-' + Date.now());
  await assert.rejects(() => walkFiles(missing, 1 << 20), /FILES_ROOT_MISSING|ENOENT/);
});

test('a modified attachment changes its digest, so a stale bundle cannot verify', async () => {
  const root = tree({ 'master.dat': 'original' });
  try {
    const before = await walkFiles(root, 1 << 20);
    fs.writeFileSync(path.join(root, 'master.dat'), 'tampered', { mode: 0o600 });
    const after = await walkFiles(root, 1 << 20);
    assert.notEqual(
      before.entries.find(e => e.path === 'master.dat').sha256,
      after.entries.find(e => e.path === 'master.dat').sha256
    );
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
