# OpsCore load, stress and chaos testing

These profiles exist to prove the runtime's measured behaviour, not to benchmark a laptop.

## Prerequisites

- A disposable OpsCore target (never production) with `METRICS_AUTH_TOKEN` configured.
- The observability stack running (`docker compose -f observability/docker-compose.observability.yml up -d`).
- k6 installed locally or run through the official container image.

## Profiles

| File | Purpose | Command |
| --- | --- | --- |
| `k6/baseline.js` | Sustained 20 rps for 5 minutes; asserts p95 < 500 ms and <1% failures | `k6 run -e OPSC_LOADTEST_BASE_URL=http://target observability/loadtest/k6/baseline.js` |
| `k6/spike.js` | 10x arrival rate for 2 minutes, then recovery | `k6 run -e OPSC_LOADTEST_BASE_URL=http://target observability/loadtest/k6/spike.js` |

## What to read afterwards

1. **Runtime capacity** — Grafana → *OpsCore — Runtime & SLO*: request rate, p95/p99, 5xx ratio.
2. **Host capacity under load** — CPU, memory, disk and PostgreSQL connection saturation panels.
3. **Alert delivery** — during `spike.js` the burn-rate rule should page once the 5xx ratio exceeds
   2% for five minutes; confirm the notification arrived in the configured channel.
4. **Recovery** — after the spike ends, the error ratio must return below the SLO threshold within
   one evaluation interval and the burn-rate alert must resolve.

Record the run in `docs/ops/SECTION_11_OBSERVABILITY_CLOSURE_2026-12-05.md` with the target,
commit SHA, date and the resulting summary JSON. A load test that was not run against a real
target is not evidence.