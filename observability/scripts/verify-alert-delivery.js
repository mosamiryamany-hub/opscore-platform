'use strict';

// Proves that an alert travels the full path: Alertmanager API -> configured receiver.
// The receiver is the operator's real channel (chat/incident tool). A 200 from the
// Alertmanager API only means the alert was accepted; this script also asks the operator
// to confirm delivery, because only the channel can prove it arrived.

const proc = require('node:process');

const AM = String(proc.env.OPSC_ALERTMANAGER_URL || 'http://localhost:9093').replace(/\/$/, '');
const CHANNEL = String(proc.env.OPSC_ALERT_DELIVERY_CHANNEL || '').trim();

async function main() {
  if (!CHANNEL) {
    process.stderr.write('verify-alert-delivery: set OPSC_ALERT_DELIVERY_CHANNEL to the channel that should receive the test page\n');
    process.exit(2);
  }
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
  const response = await fetch(AM + '/api/v2/alerts', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload)
  });
  if (!response.ok) {
    process.stderr.write('verify-alert-delivery: Alertmanager rejected the test alert (' + response.status + ')\n');
    process.exit(1);
  }
  process.stdout.write('verify-alert-delivery: test alert accepted by Alertmanager; confirm it arrived in "' + CHANNEL + '"\n');
}

main().catch(function (error) {
  process.stderr.write('verify-alert-delivery: ' + error.message + '\n');
  process.exit(1);
});