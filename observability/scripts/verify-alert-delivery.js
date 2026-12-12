'use strict';

// Proves that an alert travels the full path: Alertmanager API -> configured receiver.
// A successful API response only proves Alertmanager accepted the alert. The operator
// must still confirm receipt in the real channel; this script never claims that receipt.

const proc = require('node:process');

const AM = String(proc.env.OPSC_ALERTMANAGER_URL || 'http://localhost:9093').replace(/\/$/, '');
const CHANNEL = String(proc.env.OPSC_ALERT_DELIVERY_CHANNEL || '').trim();
const MAX_ATTEMPTS = Math.max(1, Math.min(5, Number.parseInt(proc.env.OPSC_ALERT_DELIVERY_ATTEMPTS || '3', 10) || 3));
const TIMEOUT_MS = Math.max(250, Math.min(30_000, Number.parseInt(proc.env.OPSC_ALERT_DELIVERY_TIMEOUT_MS || '5000', 10) || 5000));
const BACKOFF_MS = Math.max(0, Math.min(5000, Number.parseInt(proc.env.OPSC_ALERT_DELIVERY_BACKOFF_MS || '250', 10) || 250));

const payload = [{
  labels: {
    alertname: 'OpsCoreDeliveryVerification',
    severity: 'critical',
    component: 'observability-gate'
  },
  annotations: {
    summary: 'OpsCore alert delivery verification',
    description: 'Automated delivery check; safe to acknowledge and ignore.'
  },
  generatorURL: 'https://opscore.local/verify-alert-delivery'
}];

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function postVerificationAlert(fetchImpl = fetch, options = {}) {
  const attempts = options.attempts ?? MAX_ATTEMPTS;
  const timeoutMs = options.timeoutMs ?? TIMEOUT_MS;
  const backoffMs = options.backoffMs ?? BACKOFF_MS;
  let lastError;
  let attemptsUsed = 0;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    attemptsUsed = attempt;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(AM + '/api/v2/alerts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      if (response.ok) return { accepted: true, attempts: attempt, status: response.status };
      lastError = new Error('ALERTMANAGER_HTTP_' + response.status);
      // 4xx configuration/payload errors are deterministic and must not be retried.
      if (response.status >= 400 && response.status < 500) break;
    } catch (error) {
      lastError = error.name === 'AbortError' ? new Error('ALERTMANAGER_TIMEOUT') : error;
    } finally {
      clearTimeout(timer);
    }
    if (attempt < attempts) await sleep(backoffMs * attempt);
  }
  const error = new Error(lastError?.message || 'ALERTMANAGER_DELIVERY_FAILED');
  error.attempts = attemptsUsed;
  throw error;
}

async function main() {
  if (!CHANNEL) {
    process.stderr.write('verify-alert-delivery: set OPSC_ALERT_DELIVERY_CHANNEL to the channel that should receive the test page\n');
    process.exitCode = 2;
    return;
  }
  try {
    const result = await postVerificationAlert();
    process.stdout.write('verify-alert-delivery: test alert accepted by Alertmanager after ' + result.attempts + ' attempt(s); confirm it arrived in "' + CHANNEL + '"\n');
  } catch (error) {
    process.stderr.write('verify-alert-delivery: Alertmanager acceptance failed after retry budget: ' + error.message + '\n');
    process.exitCode = 1;
  }
}

if (require.main === module) main();
module.exports = { postVerificationAlert, payload };
