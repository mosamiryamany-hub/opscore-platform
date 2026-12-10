#!/usr/bin/env node
'use strict';
/* Item 229 — no hiding failures via skip.
   Scans .github/workflows/*.yml for constructs that swallow a failure:
   continue-on-error: true, `|| true`, `|| exit 0`, `set +e`.
   Occurrences already present are frozen in a reviewed allowlist with a reason;
   any NEW occurrence fails the gate. */
const fs = require('node:fs');
const path = require('node:path');

const WF = path.join(__dirname, '..', '..', '.github', 'workflows');
const ALLOW = path.join(WF, '.no-hidden-failure-allowlist.json');
const PATTERNS = [
  { code: 'CONTINUE_ON_ERROR_TRUE', re: /continue-on-error:\s*true/i },
  { code: 'OR_TRUE', re: /\|\|\s*true\b/ },
  { code: 'OR_EXIT_ZERO', re: /\|\|\s*exit\s+0\b/ },
  { code: 'SET_PLUS_E', re: /^\s*set\s+\+e\b/ },
];

function scan(dir = WF) {
  if (!fs.existsSync(dir)) return [];
  const hits = [];
  for (const f of fs.readdirSync(dir).sort()) {
    if (!/\.ya?ml$/.test(f)) continue;
    const lines = fs.readFileSync(path.join(dir, f), 'utf8').split('\n');
    lines.forEach((line, i) => {
      if (/^\s*#/.test(line)) return;
      for (const p of PATTERNS) {
        if (p.re.test(line)) hits.push({ file: `.github/workflows/${f}`, line: i + 1, code: p.code, text: line.trim().slice(0, 110) });
      }
    });
  }
  return hits;
}

const key = (h) => `${h.file}:${h.line}:${h.code}`;

function loadAllow(p = ALLOW) {
  if (!fs.existsSync(p)) return { entries: [] };
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function main(argv) {
  const hits = scan();
  if (argv.includes('--update-allowlist')) {
    fs.writeFileSync(
      ALLOW,
      JSON.stringify(
        {
          frozenAt: new Date().toISOString(),
          reason:
            'Pre-existing occurrences frozen for review. Item 229 stays OPEN until each entry is either removed or justified in writing.',
          entries: hits.map((h) => ({ key: key(h), text: h.text })),
        },
        null,
        2,
      ) + '\n',
    );
  }
  const allow = new Set(loadAllow().entries.map((e) => e.key));
  const fresh = hits.filter((h) => !allow.has(key(h)));
  console.log(`scanned_hits=${hits.length} allowlisted=${hits.length - fresh.length} new=${fresh.length}`);
  for (const h of fresh) console.log('  NEW_VIOLATION', key(h), '::', h.text);
  return fresh.length === 0 ? 0 : 1;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { scan, loadAllow, ALLOW, WF };
