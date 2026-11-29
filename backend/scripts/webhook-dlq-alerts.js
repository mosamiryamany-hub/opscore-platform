#!/usr/bin/env node
'use strict';

/**
 * Operational thresholds for webhook delivery. Pure functions only: the caller
 * supplies the counters, so this can run in CI, in a worker loop, or from a cron
 * job without a database connection.
 *
 * Exit code 0 = ok, 2 = warn, 3 = critical, 4 = invalid input.
 */

const DEFAULTS = Object.freeze({
  minSamples: 20,
  failureRateWarnPct: 10,
  failureRateCriticalPct: 25,
  dlqBacklogWarn: 25,
  dlqBacklogCritical: 100,
  expiredLeasesWarn: 1,
  expiredLeasesCritical: 10
});

function num(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

function evaluateHealth(input, overrides) {
  const cfg = Object.assign({}, DEFAULTS, overrides || {});
  const src = input || {};
  const delivered = num(src.delivered);
  const failed = num(src.failed);
  const dlqBacklog = num(src.dlqBacklog);
  const expiredLeases = num(src.expiredLeases);
  if (delivered === null || failed === null || dlqBacklog === null || expiredLeases === null) {
    throw new Error('WEBHOOK_ALERTS_INPUT_INVALID');
  }
  const attempts = delivered + failed;
  const failureRatePct = attempts === 0 ? 0 : Number(((failed / attempts) * 100).toFixed(2));
  const alerts = [];
  let severity = 'ok';

  const bump = (level) => {
    if (level === 'critical') severity = 'critical';
    else if (level === 'warn' && severity !== 'critical') severity = 'warn';
  };

  if (attempts < cfg.minSamples) {
    alerts.push({ code: 'INSUFFICIENT_SAMPLES', level: 'info', value: attempts, threshold: cfg.minSamples });
  } else {
    if (failureRatePct >= cfg.failureRateCriticalPct) {
      alerts.push({ code: 'FAILURE_RATE_CRITICAL', level: 'critical', value: failureRatePct, threshold: cfg.failureRateCriticalPct });
      bump('critical');
    } else if (failureRatePct >= cfg.failureRateWarnPct) {
      alerts.push({ code: 'FAILURE_RATE_HIGH', level: 'warn', value: failureRatePct, threshold: cfg.failureRateWarnPct });
      bump('warn');
    }
  }

  if (dlqBacklog >= cfg.dlqBacklogCritical) {
    alerts.push({ code: 'DLQ_BACKLOG_CRITICAL', level: 'critical', value: dlqBacklog, threshold: cfg.dlqBacklogCritical });
    bump('critical');
  } else if (dlqBacklog >= cfg.dlqBacklogWarn) {
    alerts.push({ code: 'DLQ_BACKLOG_HIGH', level: 'warn', value: dlqBacklog, threshold: cfg.dlqBacklogWarn });
    bump('warn');
  }

  if (expiredLeases >= cfg.expiredLeasesCritical) {
    alerts.push({ code: 'EXPIRED_LEASES_CRITICAL', level: 'critical', value: expiredLeases, threshold: cfg.expiredLeasesCritical });
    bump('critical');
  } else if (expiredLeases >= cfg.expiredLeasesWarn) {
    alerts.push({ code: 'EXPIRED_LEASES_PRESENT', level: 'warn', value: expiredLeases, threshold: cfg.expiredLeasesWarn });
    bump('warn');
  }

  return { status: severity, failureRatePct, attempts, dlqBacklog, expiredLeases, alerts };
}

function exitCodeFor(status) {
  if (status === 'critical') return 3;
  if (status === 'warn') return 2;
  return 0;
}

if (require.main === module) {
  let payload;
  try {
    payload = JSON.parse(process.argv[2] || '{}');
  } catch (error) {
    process.stderr.write('WEBHOOK_ALERTS_INPUT_NOT_JSON\n');
    process.exit(4);
  }
  let result;
  try {
    result = evaluateHealth(payload);
  } catch (error) {
    process.stderr.write(String(error && error.message || error) + '\n');
    process.exit(4);
  }
  process.stdout.write(JSON.stringify(result) + '\n');
  process.exit(exitCodeFor(result.status));
}

module.exports = { evaluateHealth, exitCodeFor, DEFAULTS };
