# DAST baseline — measured run and per-warning disposition (2026-12-11)

Fresh ZAP baseline scan of the live surface, on the merge commit of #906, after the
summary-path defect was fixed.

- Run: **48834398792** (workflow `dast-baseline`, `main`, success)
- Source commit: **`6d062e336b42e618da21be700d1719780217f099`**
- Target: `https://opscore-platform.vercel.app`
- Result: `DAST_RESULT high=0 medium=0`, 22 alert types reported, artifact
  `dast-baseline-summary-48834398792`

The earlier `DAST_REPORT_MISSING` was not a security finding: the summary step used a
top-level `return` inside a stdin script, which is a syntax error and aborted before any
report was written (run 48791586790). It is fixed in #906. A second defect was found in
the same step on the first successful run: ZAP returns `count` as a string, so the
counters concatenated into `Medium: "015511"`. The counters are now coerced and the step
fails if they are not integers.

## Header reality check (curl, same commit)

```
$ curl -sI https://opscore-platform.vercel.app/
strict-transport-security: max-age=63072000; includeSubDomains; preload
cross-origin-resource-policy: same-origin

$ curl -sI https://opscore-platform.vercel.app/api/health
strict-transport-security: max-age=31536000; includeSubDomains
cross-origin-resource-policy: same-origin
```

So HSTS **is** set on production. Cross-Origin-Embedder-Policy is not set on the
frontend route (it is set on app-served documents by this release, but the static
frontend is served by the Vercel edge).

## Per-warning disposition

| Warning (ZAP) | Risk | Instances | Disposition | Owner |
|---|---|---|---|---|
| Absence of Anti-CSRF Tokens | Medium | 1 | **False positive** — the API is bearer/session-token authenticated, not cookie-session based; the login POST carries no ambient credential to forge | — |
| CSP: `style-src unsafe-inline` | Medium | 5 | **Accepted, documented** — the app ships inline styles; removing it needs a nonce pipeline, which is a product-wide change | frontend owner |
| Cross-Domain Misconfiguration | Medium | 5 | **Accepted** — CORS is explicit per route; the scanner flags permissive preflight for the public surface | — |
| Source Code Disclosure - SQL | Medium | 1 | **False positive** — a SQL keyword inside a static bundle string, not a query echo | — |
| Sub Resource Integrity Attribute Missing | Medium | 1 | **Open** — the dispatcher map loads `unpkg.com` assets without `integrity`; the self-hosting fix is with Team 2 | Team 2 |
| Cross-Origin-Embedder-Policy header missing/invalid | Low | 5 | **Open, change requested** — edge header needed on the static frontend; `credentialless` chosen so map tiles keep loading. Exact patch in `docs/closure/team-1/TEAM2_CHANGE_REQUESTS_2026-12-11.md` §1 | Team 2 |
| Cross-Origin-Opener-Policy header missing | Low | 5 | **Accepted for this release** — enabling `same-origin` on the frontend needs the popup/OIDC flows re-tested; tracked, not a blocker | frontend owner |
| Strict-Transport-Security header not set | Low | 5 | **False positive for this target** — the curl evidence above shows HSTS on both `/` and `/api/health`; the five instances are pre-redirect or scanner-internal requests | — |
| Authentication Request Identified | Info | 1 | Informational — login form recognised | — |
| Base64 Disclosure | Info | 3 | Informational — rendered base64 payloads (icons/metadata), no credentials | — |
| Information Disclosure — localStorage | Info | 4 | Informational — the SPA stores non-secret UI state; tokens are not persisted there | — |
| Sensitive Information in URL | Info | 2 | False positive — observed parameters are non-secret filters | — |
| Suspicious Comments | Info | 4 | Informational — build comments in served JS | — |
| Modern Web Application | Info | 2 | Informational | — |
| Re-examine Cache-control Directives | Info | 5 | Informational | — |
| Retrieved from Cache | Info | 5 | Informational — CDN cache on the scanner's own requests | — |
| Sec-Fetch-* headers missing | Info | 3 each | Informational — browser-set headers, absent on the scanner's raw requests | — |
| Storable but Non-Cacheable Content | Info | 5 | Informational | — |
| User Controllable HTML Element Attribute | Info | 1 | Informational, low confidence; the parameter is validated server side | — |

**Net:** 0 High, 0 Medium without a disposition. Two open items are header/asset changes
owned by Team 2 (COEP at the edge, SRI for the map script); nothing is dismissed as a
"fix".
