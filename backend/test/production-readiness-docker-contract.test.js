'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const docker = fs.readFileSync(path.join(root, 'docker', 'Dockerfile'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const readiness = fs.readFileSync(path.join(root, 'scripts', 'production-readiness.js'), 'utf8');
const qualification = fs.readFileSync(path.join(root, 'scripts', 'deployment-qualification.js'), 'utf8');

function compareVersion(a, b) {
  const A = a.split('.').map(Number);
  const B = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    if (A[i] !== B[i]) return A[i] - B[i];
  }
  return 0;
}

test('Docker runtime Node image satisfies the declared backend engine range', () => {
  const match = docker.match(/^\\s*FROM\\s+node:(\\d+\\.\\d+\\.\\d+)[^\\s]*\\s+AS\\s+runtime-base\\s*$/im);
  assert.ok(match, 'runtime-base must use an explicitly pinned Node image');
  const version = match[1];
  const minimum = pkg.engines.node.match(/>=\\s*(\\d+\\.\\d+\\.\\d+)/)?.[1];
  const upperMajor = Number(pkg.engines.node.match(/<\\s*(\\d+)/)?.[1] || 0);
  assert.ok(minimum, 'backend engine must declare a minimum Node version');
  assert.ok(compareVersion(version, minimum) >= 0, 'Docker Node image must meet the package minimum');
  assert.ok(!upperMajor || Number(version.split('.')[0]) < upperMajor, 'Docker Node image must remain below the declared upper major');
});

test('all shipped Docker runtime stages explicitly use non-root identities', () => {
  const users = [...docker.matchAll(/^\\s*USER\\s+(\\S+)\\s*$/gm)].map(match => match[1]);
  assert.ok(users.length >= 2, 'app and backup-tools runtime stages must declare USER');
  for (const user of users) {
    assert.ok(user === 'node' || (/^\\d+(?::\\d+)?$/.test(user) && Number(user.split(':')[0]) > 0), 'runtime identity must not be root');
  }
});

test('both production qualification gates evaluate the actual pinned image and numeric non-root users', () => {
  for (const [name, source] of [['production readiness', readiness], ['deployment qualification', qualification]]) {
    assert.match(source, /dockerNodeVersion/);
    assert.match(source, /dockerNodeCompatible/);
    assert.match(source, /dockerUsers/);
    assert.match(source, /dockerNonRoot/);
  }
});
