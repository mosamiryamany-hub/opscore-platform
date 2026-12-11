# Team 2 — maps, privacy, integrations, white-label, mobile, deployment, customer acceptance

Scope: items 109, 111, 120, 124, 159, 161, 162, 163, 164, 167, 170, 171, 199, 221, 233, 234, 241
(PARTIAL) and 118, 119, 125–130, 232, 235 (BLOCKED).

Files here are Team 2 evidence only. The central closure ledger and the files owned by Teams 1, 3
and 4 are not edited from this PR.

- `SECURITY_FINDINGS_RESPONSE.md` — answer to the Team 4 hardening request, with what was
  implemented here and the two precise changes requested from Team 1.
- `ADR_006_VARIANCE.md` — items 109 and 111: the exact places where the shipped Dispatcher Map
  contradicts ADR-006, what this PR fixed, and the two owner options for the rest.

## Attempted fix that was withdrawn, and why

Self-hosting the MapLibre bundle was implemented and then withdrawn: it made the
authenticated Dispatcher Map worker fail under the test origin. Served from our own
origin, MapLibre starts its worker from the application origin, and the acceptance run
runs over **self-signed TLS** on `127.0.0.1`, so the worker script fetch fails certificate
validation:

```
Error: Worker failed to load. Check that the worker URL is correct.
  at Worker.<anonymous> (https://127.0.0.1:…/vendor/maplibre-gl/6.20.0/maplibre-gl.mjs)
```

`DISPATCHER_MAP_FEATURE_COUNT_NOT_RENDERED` followed in
`postgres-commercial-acceptance-http.test.js`. Under a valid certificate the same code
would work, so this is a real constraint of the acceptance environment, not a bug in the
approach — but a fix that cannot be proven by the product's own acceptance run is not a
fix. It is recorded here instead of being merged green-and-quiet.

A working version of it needs one of: a worker entry served from our origin together with
a trusted certificate in the acceptance environment, or MapLibre configured with an
explicit `workerUrl` and a test origin whose certificate the browser trusts.
