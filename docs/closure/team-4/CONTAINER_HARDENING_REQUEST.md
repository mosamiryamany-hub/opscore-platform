# Team 4 — change requests to other file owners

Team 4 must not edit files owned by teams 1–3. These are the exact changes the
security findings require, with the evidence behind each one. Each block is ready
to apply as-is by the owning team.

## 1. Container hardening — owner: team 3 (`backend/docker/Dockerfile`)

Evidence: Trivy run 48795593276 — app 58 HIGH (35 in the Node.js/npm bundle, 25 in the
Debian base of which 16 are fixable), backup-tools 125 HIGH (35 bundled, 92 base of
which 16 fixable). Both CRITICALs are base-layer only and already excepted with a
written rationale.

```diff
--- a/backend/docker/Dockerfile
+++ b/backend/docker/Dockerfile
@@
 FROM node:22.23.4-bookworm-slim AS runtime-base
 WORKDIR /app
+
+# Security: pick up Debian point fixes present in the current bookworm archive and
+# replace the npm CLI bundled with the Node image, which carries the HIGH findings
+# Trivy attributes to the "Node.js" target (tar, brace-expansion, cross-spawn, pacote,
+# ip-address). Both steps are build-stage only; the runtime user stays `node`.
+RUN apt-get update \
+    && DEBIAN_FRONTEND=noninteractive apt-get -y upgrade \
+    && rm -rf /var/lib/apt/lists/* \
+    && npm install -g npm@11 \
+    && /usr/local/bin/npm --version
+
 COPY package*.json ./
```

Acceptance for the change: re-run `container-vulnerability-scan` on the PR and attach
the new `container-vuln-app.json` / `container-vuln-backup-tools.json`. Success means
the "Node.js" target group drops to zero HIGH and the fixable Debian HIGHs disappear.

## 2. Response headers — owner: team 1 (`backend/src/server.js`)

Evidence: ZAP baseline run (see disposition doc): 10035 HSTS missing (5 instances),
90004 COEP missing (10 instances).

```diff
 headers['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
 headers['cross-origin-embedder-policy'] = 'credentialless';
```

`credentialless` is proposed rather than `require-corp` so the map tiles and the
`unpkg.com` map script keep loading until SRI/self-hosting lands (next item).
Nothing else in the CSP needs to change for this step.

## 3. Sub-resource integrity for the map script — owner: team 2 (`backend/web/dispatcher-map.html`)

Evidence: ZAP 90003 (1 instance). The page loads
`https://unpkg.com/maplibre-gl@6.20.0/dist/maplibre-gl.mjs` without an integrity hash,
so a compromised CDN response executes in the operator session.

Either add `integrity="sha384-…"` (needs the SWC build to expose a hash for the ESM
entry and a `crossorigin` attribute), or self-host the file under `backend/web/vendor/`
and serve it from the application origin. Self-hosting also removes an external
dependency from the CSP.

## 4. DAST job summary — owner: whoever owns `.github/workflows/dast-baseline.yml`

Evidence: the scan step writes `zap-out/report.json` (verified by `ls -la zap-out` in the
job log) but the summary step reports `DAST_REPORT_MISSING` and the artifact upload has
nothing to send, so the job is marked failed even when the scan finds no high risk.

```diff
-          const files = fs.readdirSync('zap-out').map((f) => 'zap-out/' + f).filter((f) => f.endsWith('.json'));
-          const jsonFile = files.find((f) => f.endsWith('.json'));
+          const reportPath = path.join(process.env.GITHUB_WORKSPACE, 'zap-out', 'report.json');
+          const jsonFile = fs.existsSync(reportPath) ? reportPath : null;
```

with `const path = require('node:path');` at the top of the script, and the upload step
extended with `zap-out/report.json`.
