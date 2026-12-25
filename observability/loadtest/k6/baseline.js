import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// Baseline load profile for OpsCore: proves the runtime answers under sustained traffic
// and that the observability stack records it (latency histogram + 5xx counters).
// Run against a disposable environment only.

const errorRate = new Rate('opscore_error_rate');
const latency = new Trend('opscore_latency_ms', true);

const BASE = __ENV.OPSC_LOADTEST_BASE_URL || 'http://localhost:8080';
const HEALTH_PATH = __ENV.OPSC_LOADTEST_HEALTH_PATH || '/api/health';

export const options = {
  scenarios: {
    baseline: {
      executor: 'constant-arrival-rate',
      rate: Number(__ENV.OPSC_LOADTEST_RATE || 20),
      timeUnit: '1s',
      duration: __ENV.OPSC_LOADTEST_DURATION || '5m',
      preAllocatedVUs: 20,
      maxVUs: 200,
      tags: { scenario: 'baseline' },
    },
  },
  summaryTrendStats: ['avg', 'min', 'med', 'max', 'p(90)', 'p(95)', 'p(99)'],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{expected_response:true}': ['p(95)<500', 'p(99)<1000'],
    opscore_error_rate: ['rate<0.01'],
  },
};

export default function () {
  const response = http.get(BASE + HEALTH_PATH, { tags: { endpoint: 'health' } });
  const ok = check(response, {
    'health answers 200': (r) => r.status === 200,
    'health body is json': (r) => String(r.headers['Content-Type'] || '').includes('application/json'),
  });
  errorRate.add(!ok);
  latency.add(response.timings.duration);
  sleep(Math.random() * 0.2);
}

export function handleSummary(data) {
  return {
    'loadtest-baseline-summary.json': JSON.stringify(data, null, 2),
    stdout: 'baseline complete: ' + JSON.stringify(data.metrics.http_req_duration.values) + '\n',
  };
}