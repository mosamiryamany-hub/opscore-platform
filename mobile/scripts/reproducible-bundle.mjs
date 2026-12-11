#!/usr/bin/env node
/**
 * Reproducible build evidence for the native mobile package.
 *
 * This tool produces deterministic, re-runnable evidence only. It never
 * claims a signed artifact, a store build or a device acceptance: those stay
 * with the owner-held signing material and the physical-device gates.
 *
 * Commands:
 *   manifest --root <mobile dir> --out <file>
 *       Deterministic digest of the build inputs (source + lockfile).
 *   tree --dir <installed dir> --out <file>
 *       Deterministic digest of an installed dependency tree, so two clean
 *       `npm ci` runs can be compared file by file.
 *   compare --a <dir> --b <dir> --label <name> [--require-identical] --out <file>
 *       Compares two bundle export directories.
 *   combine --report <name>=<json path>... --out <file>
 *       Aggregates the above into one machine-readable evidence report.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const SCHEMA_VERSION = 'opscore.mobile-reproducible-build.v1';

const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  '.expo',
  '.git',
  'dist',
  'coverage',
  '.turbo',
  '.cache'
]);

const IGNORED_FILE_PATTERNS = [
  /\.log$/i,
  /\.tsbuildinfo$/i,
  /reproducible-build-report\.json$/i,
  /native-acceptance-report\.json$/i
];

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function walk(root, options = {}) {
  const results = [];
  const stack = [''];
  while (stack.length) {
    const relative = stack.pop();
    const absolute = relative ? path.join(root, relative) : root;
    const entries = fs.readdirSync(absolute, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const childRelative = relative ? path.join(relative, entry.name) : entry.name;
      if (entry.isSymbolicLink()) {
        results.push({ path: childRelative.split(path.sep).join('/'), link: true });
        continue;
      }
      if (entry.isDirectory()) {
        if (!options.includeIgnored && IGNORED_DIRECTORIES.has(entry.name)) continue;
        stack.push(childRelative);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!options.includeIgnored && IGNORED_FILE_PATTERNS.some(pattern => pattern.test(entry.name))) continue;
      results.push({ path: childRelative.split(path.sep).join('/') });
    }
  }
  return results.sort((a, b) => a.path.localeCompare(b.path));
}

function digestEntries(entries) {
  const hash = crypto.createHash('sha256');
  for (const entry of entries) hash.update(`${entry.path} ${entry.sha256 || 'link'}\n`);
  return hash.digest('hex');
}

export function buildManifest(root) {
  const absoluteRoot = path.resolve(root);
  const entries = [];
  for (const entry of walk(absoluteRoot)) {
    const absolute = path.join(absoluteRoot, entry.path);
    if (entry.link) {
      entries.push({ path: entry.path, sha256: `symlink:${fs.readlinkSync(absolute)}` });
      continue;
    }
    const stat = fs.statSync(absolute);
    entries.push({ path: entry.path, sha256: sha256File(absolute), bytes: stat.size });
  }
  const packageJsonPath = path.join(absoluteRoot, 'package.json');
  const lockPath = path.join(absoluteRoot, 'package-lock.json');
  const packageJson = fs.existsSync(packageJsonPath) ? JSON.parse(fs.readFileSync(packageJsonPath, 'utf8')) : {};
  return {
    schemaVersion: SCHEMA_VERSION,
    kind: 'build-inputs',
    root: path.basename(absoluteRoot),
    package: { name: packageJson.name || null, version: packageJson.version || null },
    lockfileSha256: fs.existsSync(lockPath) ? sha256File(lockPath) : null,
    fileCount: entries.length,
    digestAlgorithm: 'sha256(sorted "<path> <file-sha256>" lines)',
    digest: digestEntries(entries),
    files: entries
  };
}

export function buildTreeDigest(directory) {
  const absoluteRoot = path.resolve(directory);
  const entries = [];
  for (const entry of walk(absoluteRoot, { includeIgnored: true })) {
    if (entry.link) {
      entries.push({ path: entry.path, sha256: `symlink:${fs.readlinkSync(path.join(absoluteRoot, entry.path))}` });
      continue;
    }
    entries.push({ path: entry.path, sha256: sha256File(path.join(absoluteRoot, entry.path)) });
  }
  return {
    schemaVersion: SCHEMA_VERSION,
    kind: 'installed-tree',
    directory: path.basename(absoluteRoot),
    fileCount: entries.length,
    digest: digestEntries(entries),
    files: entries
  };
}

export function compareDirectories(dirA, dirB) {
  const absoluteA = path.resolve(dirA);
  const absoluteB = path.resolve(dirB);
  const filesA = walk(absoluteA, { includeIgnored: true });
  const filesB = walk(absoluteB, { includeIgnored: true });
  const mapA = new Map(filesA.map(entry => [entry.path, entry]));
  const mapB = new Map(filesB.map(entry => [entry.path, entry]));
  const onlyInA = [...mapA.keys()].filter(key => !mapB.has(key)).sort();
  const onlyInB = [...mapB.keys()].filter(key => !mapA.has(key)).sort();
  const changed = [];
  const compared = [];
  for (const [relativePath, entryA] of mapA) {
    const entryB = mapB.get(relativePath);
    if (!entryB) continue;
    const absoluteFileA = path.join(absoluteA, relativePath);
    const absoluteFileB = path.join(absoluteB, relativePath);
    const shaA = entryA.link ? `symlink:${fs.readlinkSync(absoluteFileA)}` : sha256File(absoluteFileA);
    const shaB = entryB.link ? `symlink:${fs.readlinkSync(absoluteFileB)}` : sha256File(absoluteFileB);
    compared.push({ path: relativePath, sha256: shaA });
    if (shaA !== shaB) {
      changed.push({
        path: relativePath,
        sha256A: shaA,
        sha256B: shaB,
        bytesA: entryA.link ? null : fs.statSync(absoluteFileA).size,
        bytesB: entryB.link ? null : fs.statSync(absoluteFileB).size
      });
    }
  }
  return {
    identical: onlyInA.length === 0 && onlyInB.length === 0 && changed.length === 0,
    comparedFileCount: compared.length,
    digest: digestEntries(compared),
    onlyInA: onlyInA.slice(0, 25),
    onlyInB: onlyInB.slice(0, 25),
    changed: changed.slice(0, 25),
    counts: { onlyInA: onlyInA.length, onlyInB: onlyInB.length, changed: changed.length }
  };
}

export function combineReports(namedReports) {
  return {
    schemaVersion: SCHEMA_VERSION,
    kind: 'report',
    generatedAt: new Date().toISOString(),
    reports: namedReports
  };
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const args = { command };
  for (let index = 0; index < rest.length; index += 1) {
    const token = rest[index];
    if (!token.startsWith('--')) throw new Error(`UNEXPECTED_ARGUMENT:${token}`);
    const key = token.slice(2);
    if (key === 'require-identical') {
      args.requireIdentical = true;
      continue;
    }
    const value = rest[index + 1];
    if (value === undefined) throw new Error(`MISSING_VALUE:${key}`);
    args[key] = value;
    index += 1;
  }
  return args;
}

function writeJson(target, value) {
  if (!target) return;
  fs.mkdirSync(path.dirname(path.resolve(target)), { recursive: true });
  fs.writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`);
}

function main(argv) {
  const args = parseArgs(argv);
  if (args.command === 'manifest') {
    if (!args.root) throw new Error('ROOT_REQUIRED');
    const manifest = buildManifest(args.root);
    writeJson(args.out, manifest);
    process.stdout.write(`${JSON.stringify({
      ok: true,
      kind: manifest.kind,
      package: manifest.package,
      lockfileSha256: manifest.lockfileSha256,
      fileCount: manifest.fileCount,
      digest: manifest.digest
    }, null, 2)}\n`);
    return 0;
  }
  if (args.command === 'tree') {
    if (!args.dir) throw new Error('DIR_REQUIRED');
    const tree = buildTreeDigest(args.dir);
    writeJson(args.out, tree);
    process.stdout.write(`${JSON.stringify({ ok: true, kind: tree.kind, fileCount: tree.fileCount, digest: tree.digest }, null, 2)}\n`);
    return 0;
  }
  if (args.command === 'compare') {
    if (!args.a || !args.b) throw new Error('A_AND_B_REQUIRED');
    const comparison = compareDirectories(args.a, args.b);
    const payload = { schemaVersion: SCHEMA_VERSION, kind: 'bundle-comparison', label: args.label || null, a: args.a, b: args.b, ...comparison };
    writeJson(args.out, payload);
    process.stdout.write(`${JSON.stringify({
      ok: comparison.identical,
      label: payload.label,
      comparedFileCount: comparison.comparedFileCount,
      digest: comparison.digest,
      counts: comparison.counts,
      changed: comparison.changed.slice(0, 5)
    }, null, 2)}\n`);
    if (args.requireIdentical && !comparison.identical) return 1;
    return 0;
  }
  if (args.command === 'combine') {
    const reports = [];
    const names = args.report ? [].concat(args.report) : [];
    for (const pair of names) {
      const separator = pair.indexOf('=');
      if (separator < 1) throw new Error(`REPORT_PAIR_INVALID:${pair}`);
      const name = pair.slice(0, separator);
      const filePath = pair.slice(separator + 1);
      reports.push({ name, path: filePath, body: JSON.parse(fs.readFileSync(filePath, 'utf8')) });
    }
    const combined = combineReports(reports);
    writeJson(args.out, combined);
    process.stdout.write(`${JSON.stringify({ ok: true, kind: combined.kind, reportCount: reports.length }, null, 2)}\n`);
    return 0;
  }
  throw new Error(`UNKNOWN_COMMAND:${args.command || 'none'}`);
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (invokedDirectly) {
  try {
    process.exitCode = main(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${JSON.stringify({ ok: false, reason: String(error?.message || error) })}\n`);
    process.exitCode = 2;
  }
}
