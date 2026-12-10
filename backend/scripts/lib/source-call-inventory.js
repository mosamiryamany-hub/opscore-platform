'use strict';

const fs = require('node:fs');
const path = require('node:path');
const cp = require('node:child_process');

function listJsFiles(rootDir, acc = []) {
  if (!fs.existsSync(rootDir)) return acc;
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true })) {
    const full = path.join(rootDir, entry.name);
    if (entry.isDirectory()) {
      if (['node_modules', '.git', 'test'].includes(entry.name)) continue;
      listJsFiles(full, acc);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      acc.push(full);
    }
  }
  return acc.sort();
}

function scanText(file, source, pattern) {
  const sites = [];
  const re = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g');
  let match;
  while ((match = re.exec(source)) !== null) {
    const line = source.slice(0, match.index).split('\n').length;
    const lineText = source.split('\n')[line - 1] || '';
    sites.push({ file, line, match: match[0], lineText: lineText.trim().replace(/\s+/g, ' ') });
    if (match[0].length === 0) re.lastIndex++;
  }
  return sites;
}

function inventory(rootDir, pattern) {
  const root = path.resolve(rootDir);
  return listJsFiles(root).flatMap(full => {
    const relative = path.relative(root, full).replace(/\\/g, '/');
    return scanText(relative, fs.readFileSync(full, 'utf8'), pattern);
  });
}

function gitText(repoRoot, args) {
  return cp.execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

function addedSitesSinceBase(repoRoot, baseRef, scopedPaths, pattern) {
  const root = path.resolve(repoRoot);
  const base = gitText(root, ['rev-parse', '--verify', baseRef]).trim();
  const changed = gitText(root, ['diff', '--name-only', '--diff-filter=ACMRT', base + '...HEAD', '--', ...scopedPaths])
    .split(/\r?\n/).filter(Boolean).filter(name => name.endsWith('.js'));
  const added = [];
  for (const relative of changed) {
    const full = path.join(root, relative);
    const current = fs.existsSync(full) ? fs.readFileSync(full, 'utf8') : '';
    let previous = '';
    try { previous = gitText(root, ['show', base + ':' + relative]); } catch {}
    const oldSites = scanText(relative, previous, pattern);
    const newSites = scanText(relative, current, pattern);
    const counts = new Map();
    for (const site of oldSites) {
      const key = site.match + '|' + site.lineText;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    for (const site of newSites) {
      const key = site.match + '|' + site.lineText;
      const remaining = counts.get(key) || 0;
      if (remaining > 0) counts.set(key, remaining - 1);
      else added.push(site);
    }
  }
  return { base, changedFiles: changed, added };
}

module.exports = { listJsFiles, scanText, inventory, addedSitesSinceBase };
