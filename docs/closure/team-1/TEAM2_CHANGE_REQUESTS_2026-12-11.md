# Team 1 → Team 2 / Team 3 change requests (2026-12-11)

Team 1 does not edit deployment, map or mobile files. Each item below is the exact
change needed, why it is needed, and who owns it. Nothing here is applied by Team 1.

## 1. Edge headers: COEP for the static frontend — owner: Team 2 (deployment)

**File:** `vercel.json`, global rule `source: "/(.*)"`.

**Current state:** the global rule already sends `Strict-Transport-Security:
max-age=63072000; includeSubDomains; preload`, `Cross-Origin-Resource-Policy:
same-origin`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`,
`Referrer-Policy: no-referrer` and a same-origin CSP. `Cross-Origin-Embedder-Policy`
is absent.

**Requested change:** add to the same `headers` array

```json
{ "key": "Cross-Origin-Embedder-Policy", "value": "credentialless" }
```

**Why `credentialless` and not `require-corp`:** `dispatcher-map.html` loads map
tiles from `tiles.openfreemap.org` / `assets.openfreemap.com`. `require-corp`
blocks any subresource that does not answer with its own CORP header, which would
break the map. `credentialless` keeps those no-credential subresource loads working
while still isolating the document.

**Already done on the application side (this PR):** `backend/src/server.js`
`sendFile()` sends `cross-origin-embedder-policy: credentialless` and
`cross-origin-resource-policy: same-origin` on every document the app itself
serves, guarded by `backend/test/team1_security_headers_contract.test.js`.
The edge rule is needed so the same policy covers the static frontend routes that
never reach the function.

**Verification after the change:** `curl -sI https://opscore-platform.vercel.app/`
must show `cross-origin-embedder-policy: credentialless`, and the dispatcher map
must still render tiles (its own browser acceptance job covers that).

## 2. API inventory and 67-route manifest rebind — owner: Team 1 + integration owner

**Finding (measured, not assumed):** `backend/docs/API_INVENTORY.json` is frozen at
358 route records, while `backend/src/server.js` currently yields **367**. Nine
routes exist in source and not in the bound inventory:

```
GET  /api/v1/auth/oidc/callback
GET  /api/v1/auth/oidc/config
GET  /api/v1/auth/oidc/start
GET  /api/v1/contact-center/conversations/([A-Za-z0-9_-]+)/customer-profile
POST /api/v1/contact-center/conversations/([A-Za-z0-9_-]+)/customer-link
GET  /api/v1/contact-center/handoffs/([A-Za-z0-9_-]+)/reassign
POST /api/v1/contact-center/handoffs/([A-Za-z0-9_-]+)/reassign
POST /api/v1/webhook-deliveries/{id}/replay
GET  /api/v1/webhook-deliveries/health
```

The inventory bytes are hash-bound to
`docs/verification/SIGNED_TENANT_CONTEXT_ROUTE_MANIFEST.json`
(`routeInventorySha256`, `sourceCommit e57adb3f…`), and both
`backend/test/signed-tenant-context-policy.test.js` and the release proof compare
against that hash. Regenerating the inventory therefore requires, in one change:
regenerate the inventory, update `routeInventorySha256` + `sourceCommit`, and re-run
the 67-route signed-tenant acceptance to prove coverage still holds.

**Team 1 did not do this**, because it re-binds a certification artefact that is
the integration owner's to re-sign. Until it is done,
`backend/test/team1_item49_system_ops_scope_gate.test.js` fails closed on any
*new* addition, so the drift cannot grow silently.

## 3. Mobile package licence metadata — owner: Team 3 (mobile)

**Finding:** `mobile/package.json` declares `"private": true` and no `license`
field, which is one of the two `NONE` licence expressions in the CycloneDX
inventory (item 193). The other one was the repository root package; Team 1 set it
to `UNLICENSED` in this PR.

**Requested change:** add to `mobile/package.json`

```json
"license": "UNLICENSED",
```

**Why:** it turns an unclassified component into an explicitly proprietary one.
This is an inventory statement, not a legal grant; the commercial grant itself is
item 194 (lawyer review) and stays with the owner.
