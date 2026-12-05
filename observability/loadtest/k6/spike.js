import http from 'k6/http';
import { check } from 'k6';

// Spike profile: 10x the baseline arrival rate for two minutes, then back down.
// Used to prove the runtime degrades gracefully and that burn-rate alerting is wired.

const BASE = __ENV.OPSC_LOADTEST_BASE_URL || 'http://localhost:8080';
const HEALTH_PATH = __ENV.OPSC_LOADTEST_HEALTH_PATH || '/api/health';
const BASE_RATE = Number(__ENV.OPSC_LOADTEST_RATE || 20);

export const options = {
  scenarios: {
    spike: {
      executor: 'ramping-arrival-rate',
      startRate: BASE_RATE,
      timeUnit: '1s',
      preAllocatedVUs: 50,
      maxVUs: 800,
      stages: [
        { target: BASE_RATE, duration: '1m' },
        { target: BASE_RATE * 10, duration: '30s' },
        { target: BASE_RATE * 10, duration: '2m' },
        { target: BASE_RATE, duration: '1m' },
        { target: 0, duration: '30s' },
      ],
      tags: { scenario: 'spike' },
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.05'],
    'http_req_duration{expected_response:true}': ['p(95)<2000'],
  },
};

export default function () {
  const response = http.get(BASE + HEALTH_PATH, { tags: { endpoint: 'health' } });
  check(response, { 'health answers without 5xx': (r) => r.status < 500 });
}