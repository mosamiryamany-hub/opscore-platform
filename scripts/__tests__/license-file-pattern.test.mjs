import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const sourcePath = path.join(import.meta.dirname, '..', 'generate-third-party-licenses.js');
const source = fs.readFileSync(sourcePath, 'utf8');

function literal(name) {
  const m = new RegExp('const ' + name + ' = (\\/(?:\\\\.|[^\\/])+\\/[a-z]*);').exec(source);
  assert.ok(m, name + ' must stay a regex literal so the generator test can bind to it');
  const raw = m[1];
  const end = raw.lastIndexOf('/');
  return new RegExp(raw.slice(1, end), raw.slice(end + 1));
}

const current = literal('LICENSE_FILE_PATTERN');

// Frozen copy of the matcher CodeQL js/redos flagged: the group character class
// already contains the separator repeated by the outer quantifier.
const FROZEN_CLASSIFICATION = new Map([["LICENSE",true],["LICENCE",true],["license",true],["License",true],["license.txt",true],["license.md",true],["LICENSE-MIT",true],["LICENSE-MIT.md",true],["LICENSE.apache-2.0",true],["LICENSE_0",true],["license.a.b",true],["license.json.bak",true],["COPYING",true],["COPYING.LESSER",true],["UNLICENSE",true],["NOTICE",true],["NOTICE.txt",true],["copyright",true],["readme.md",false],["COPYLEFT",false],["my-license",false],["licenses",false],["NOTICEBOARD.txt",false],["licencee",false],["",false],[" ",false],["LICENSE-",false],["licensing.txt",false]]);

const ACCEPTED = [
  'LICENSE', 'LICENCE', 'license', 'License', 'license.txt', 'license.md',
  'LICENSE-MIT', 'LICENSE-MIT.md', 'LICENSE.apache-2.0', 'LICENSE_0', 'license.a.b',
  // '.' and '-' are legal separators in the outer group, so a doubled suffix such as
  // .json.bak classifies as a license name in BOTH the frozen and the fixed matcher.
  'license.json.bak',
  'COPYING', 'COPYING.LESSER', 'UNLICENSE', 'NOTICE', 'NOTICE.txt', 'copyright'
];
const REJECTED = [
  'readme.md', 'COPYLEFT', 'my-license', 'licenses',
  'NOTICEBOARD.txt', 'licencee', '', ' ', 'LICENSE-', 'licensing.txt'
];

test('every license filename the SBOM generator depends on still matches', () => {
  for (const name of ACCEPTED) assert.equal(current.test(name), true, name + ' must match');
});

test('non-license filenames are still rejected', () => {
  for (const name of REJECTED) assert.equal(current.test(name), false, name + ' must not match');
});

test('behaviour is identical to the frozen previous matcher on the corpus', () => {
  for (const name of [...ACCEPTED, ...REJECTED]) {
    assert.equal(current.test(name), FROZEN_CLASSIFICATION.get(name), name + ' changed classification');
  }
});

test('repeated separators are rejected instead of backtracking', () => {
  for (const name of ['LICENSE..md', 'LICENSE--md', 'LICENSE...txt']) {
    assert.equal(current.test(name), false, name + ' has a repeated separator');
  }
});

test('adversarial input stays linear (no catastrophic backtracking)', () => {
  const cases = ['license' + '-a'.repeat(400) + '!', 'license' + '.a'.repeat(400) + '!', 'notice_' + 'a'.repeat(600)];
  const started = process.hrtime.bigint();
  for (const value of cases) current.test(value);
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  assert.ok(ms < 500, 'matching took ' + ms.toFixed(1) + 'ms; nested quantifiers are back');
});
