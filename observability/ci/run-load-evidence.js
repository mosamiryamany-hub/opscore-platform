#!/usr/bin/env node
'use strict';

// Executes the committed load profile against a disposable OpsCore target and writes the
// evidence Section 11 items 186 and 187 require: the k6 verdict plus the host CPU, memory
// and disk observed while the load was running.
//
// The verdict is computed from the recorded metrics, not from k6's exit code: k6 exits 99
// when a threshold is missed, and the summary file is still authoritative.

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const TARGET = String(process.env.OPSC_LOADTEST_TARGET || 'http://127.0.0.1:8080').replace(/\/$/, '');
const PROM = String(process.env.OPSC_PROMETHEUS_URL || 'http://127.0.0.1:9090').replace(/\/$/, '');
const DURATION = String(process.env.OPSC_LOADTEST_DURATION || '90s');
const RATE = String(process.env.OPSC_LOADTEST_RATE || '20');
const K6_IMAGE = String(process.env.OPSC_K6_IMAGE || 'grafana/k6:0.54.0');
const K6_PROBE_UID = String(process.env.OPSC_K6_PROBE_UID || '12345');
// k6 writes its summary into the bind-mounted evidence directory. Running the container as the
// runner's own uid/gid removes the ownership mismatch that made every summary write fail with
// EACCES, and keeps the uploaded evidence owned by the runner.
const RUN_UID = String(process.getuid ? process.getuid() : 12345);
const RUN_GID = String(process.getgid ? process.getgid() : 12345);
const OUT_DIR = path.resolve(process.env.OPSC_EVIDENCE_DIR || 'observability/evidence');
const SCRIPT_DIR = path.resolve(process.env.OPSC_LOADTEST_DIR || 'observability/loadtest');

function log(message) {
  process.stdout.write('load-evidence: ' + message + '\n');
}

function secondsToMilliseconds(value) {
  if (value === null || value === undefined || value === '') return null;
  const seconds = Number(value);
  return Number.isFinite(seconds) ? seconds * 1000 : null;
}

function evaluateThresholds(input) {
  const errorRate = input.errorRate;
  const p95Ms = secondsToMilliseconds(input.p95Seconds);
  const failedThresholds = Array.isArray(input.k6FailedThresholds) ? input.k6FailedThresholds : [];
  const thresholdCount = Number(input.k6ThresholdCount);
  return {
    p95Ms,
    thresholds: {
      error_rate_below_1_percent: errorRate !== null && errorRate !== undefined &&
        Number.isFinite(Number(errorRate)) && Number(errorRate) < 0.01,
      p95_below_500ms: p95Ms !== null && p95Ms < 500,
      all_k6_thresholds_met: Number.isInteger(thresholdCount) && thresholdCount > 0 &&
        failedThresholds.length === 0,
    },
  };
}

async function waitForTarget() {
  const deadline = Date.now() + 120000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(TARGET + '/api/health');
      if (response.ok) return true;
    } catch (error) {
      // target not up yet
    }
    await new Promise(function (resolve) { setTimeout(resolve, 2000); });
  }
  throw new Error('TARGET_NOT_READY:' + TARGET);
}

async function promQuery(expression) {
  try {
    const response = await fetch(PROM + '/api/v1/query?query=' + encodeURIComponent(expression));
    if (!response.ok) return null;
    const body = await response.json();
    if (body.status !== 'success') return null;
    const result = body.data.result || [];
    return result.length ? Number(result[0].value[1]) : null;
  } catch (error) {
    return null;
  }
}

function runK6(summaryFile) {
  const args = [
    'run', '--rm', '--network', 'host', '--workdir', '/evidence',
    '--user', RUN_UID + ':' + RUN_GID,
    '-v', SCRIPT_DIR + ':/scripts:ro',
    '-v', OUT_DIR + ':/evidence',
    '-e', 'OPSC_LOADTEST_BASE_URL=' + TARGET,
    '-e', 'OPSC_LOADTEST_DURATION=' + DURATION,
    '-e', 'OPSC_LOADTEST_RATE=' + RATE,
    K6_IMAGE, 'run', '--summary-export=/evidence/' + path.basename(summaryFile), '/scripts/k6/baseline.js',
  ];
  const result = spawnSync('docker', args, { encoding: 'utf8' });
  const stdout = String(result.stdout || '').trim();
  const stderr = String(result.stderr || '').trim();
  if (stdout) process.stdout.write(stdout + '\n');
  if (stderr) process.stderr.write(stderr + '\n');
  const tail = (stdout ? stdout.split('\n').slice(-6) : []).concat(stderr ? stderr.split('\n').slice(-8) : []);
  return { status: result.status, tail: tail };
}

// k6 runs as an unprivileged user inside its container. The bind-mounted evidence directory is
// created by the runner user, so without world-write both summary writes fail with EACCES and the
// entire evidence file is lost. The probe below proves writability instead of assuming it.
function prepareEvidenceDir() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  try { fs.chmodSync(OUT_DIR, 0o777); } catch (error) { /* proven by the probe */ }
  const probe = spawnSync('docker', [
    'run', '--rm', '-u', RUN_UID + ':' + RUN_GID,
    '-v', OUT_DIR + ':/evidence', '--entrypoint', '/bin/sh', K6_IMAGE,
    '-c', 'touch /evidence/.write-probe && rm -f /evidence/.write-probe',
  ], { encoding: 'utf8' });
  if (probe.status !== 0) {
    throw new Error('EVIDENCE_DIR_NOT_WRITABLE_BY_K6_USER dir=' + OUT_DIR + ' exit=' + probe.status + ' ' +
      String(probe.stderr || probe.stdout || '').trim().slice(0, 300));
  }
}

async function main() {
  prepareEvidenceDir();
  await waitForTarget();
  log('target reachable at ' + TARGET + '; running ' + DURATION + ' at ' + RATE + ' rps');
  const k6 = runK6(path.join(OUT_DIR, 'k6-baseline-summary.json'));
  // k6 calls the profile's handleSummary instead of applying --summary-export, so the
  // authoritative file is the one the profile writes. Both names are accepted.
  const candidates = ['loadtest-baseline-summary.json', 'k6-baseline-summary.json']
    .map(function (name) { return path.join(OUT_DIR, name); })
    .filter(function (file) { return fs.existsSync(file); });
  if (!candidates.length) {
    throw new Error('K6_SUMMARY_MISSING exit=' + k6.status + ' output=' + k6.tail.join(' ').slice(0, 500));
  }
  const summary = JSON.parse(fs.readFileSync(candidates[0], 'utf8'));
  const metrics = summary.metrics || {};
  const failed = metrics.http_req_failed && metrics.http_req_failed.values ? Number(metrics.http_req_failed.values.rate) : null;
  const durations = metrics.http_req_duration && metrics.http_req_duration.values ? metrics.http_req_duration.values : {};
  const p95Seconds = Number(durations['p(95)']);
  const p99Seconds = Number(durations['p(99)']);
  const requests = metrics.http_reqs && metrics.http_reqs.values ? Number(metrics.http_reqs.values.count) : null;

  const resources = {
    busy_cores: await promQuery('sum(rate(node_cpu_seconds_total{mode!="idle"}[2m]))'),
    memory_available_ratio: await promQuery('node_memory_MemAvailable_bytes / node_memory_MemTotal_bytes'),
    root_filesystem_available_bytes: await promQuery('node_filesystem_avail_bytes{mountpoint="/",fstype!~"tmpfs|overlay|ramfs"}'),
  };
  const opscoreSeries = await promQuery('count({__name__=~"opscore_.+"})');
  let metricNames = [];
  try {
    const response = await fetch(PROM + '/api/v1/label/__name__/values');
    if (response.ok) metricNames = ((await response.json()).data || []).filter(function (name) { return name.indexOf('opscore_') === 0; });
  } catch (error) {
    metricNames = [];
  }

  // k6 records the outcome of every threshold it evaluated; a missed threshold is
  // evidence even when it is one this script does not re-compute.
  const k6FailedThresholds = [];
  let k6ThresholdCount = 0;
  for (const name of Object.keys(metrics)) {
    const declared = metrics[name] && metrics[name].thresholds;
    if (!declared) continue;
    for (const expression of Object.keys(declared)) {
      k6ThresholdCount++;
      if (declared[expression] && declared[expression].ok === false) k6FailedThresholds.push(name + ':' + expression);
    }
  }
  const verdict = evaluateThresholds({
    errorRate: failed,
    p95Seconds,
    k6FailedThresholds,
    k6ThresholdCount,
  });
  const thresholds = verdict.thresholds;
  const p95Ms = verdict.p95Ms;
  const p99Ms = secondsToMilliseconds(p99Seconds);
  const evidence = {
    schemaVersion: 'opscore.load-evidence.v1',
    generatedAt: new Date().toISOString(),
    commit: String(process.env.GITHUB_SHA || '').trim() || null,
    target: TARGET,
    profile: 'observability/loadtest/k6/baseline.js',
    duration: DURATION,
    arrival_rate_per_second: Number(RATE),
    requests: requests,
    error_rate: failed,
    latency_ms: { p95: p95Ms, p99: p99Ms },
    resources: resources,
    telemetry: { opscore_series: opscoreSeries, metric_names: metricNames },
    thresholds: thresholds,
    k6_exit_code: k6.status,
    k6_failed_thresholds: k6FailedThresholds,
    summary_file: path.basename(candidates[0]),
    k6_output_tail: k6.tail,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'load-evidence.json'), JSON.stringify(evidence, null, 2) + '\n');
  log('requests=' + requests + ' error_rate=' + failed + ' p95_ms=' + p95Ms + ' busy_cores=' + resources.busy_cores + ' opscore_series=' + opscoreSeries);

  const failures = Object.keys(thresholds).filter(function (key) { return thresholds[key] !== true; });
  if (failures.length) {
    process.stderr.write('load-evidence: thresholds not met: ' + failures.join(', ') + '\n');
    process.exitCode = 1;
  }
}

if (require.main === module) {
  main().catch(function (error) {
    process.stderr.write('load-evidence: ' + String(error.message).slice(0, 600) + '\n');
    process.exitCode = 1;
  });
}

module.exports = { secondsToMilliseconds, evaluateThresholds };
