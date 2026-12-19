# World Intelligence Fabric — Phase 4: Predictive Intelligence (Advisory Only)

Date: 2026-12-19
Status: code merged via pull request; production certification is a separate, protected step.
Module: `backend/src/world-model-predictive-phase4.js` (installed on `Store` in `backend/src/store.js`)
Tests: `backend/test/world-model-predictive-phase4.test.js`
Schema versions: `opscore.world-model.predictive.v4`, `...predictive-evaluation.v4`, `...predictive-simulation.v4`, `...predictive-recommendations.v4`

## 1. Position in the fabric

Phase 1 built the map foundation, Phase 2 the operational projection (PR #1169, #1170) and Phase 3 the
unified world model (`opscore.world-model.operational.v3`, PR #1171). Phase 4 is the **predictive layer**
on top of Phase 3's authoritative, tenant-scoped rows. It introduces:

- no new tables, no migration, no worker, no scheduler;
- no copy of the Phase 3 graph — every feature is computed from the same source tables
  (`assets`, `asset_events`, `work_orders`) with `organization_id = ctx.organizationId`;
- no write path at all (no INSERT/UPDATE/DELETE in the module).

## 2. Surfaces (read-only, staff scope `read`)

| Store method | HTTP `include` on `GET /api/v1/platform/twin` | Output |
|---|---|---|
| `worldModelPredictivePolicy()` | — | policy contract, model version, weights, caps, thresholds |
| `worldModelPredictiveForecast(ctx, {asOf, horizonDays, limit})` | `world-model-predictive` | per-asset probability + band + features + `traceHash` |
| `worldModelPredictiveRecommendations(ctx, opts)` | `world-model-predictive-recommendations` | advisory items, `autoExecute=false`, `requiresHumanApproval=true` |
| `worldModelPredictiveSimulate(ctx, {complianceRate, ...})` | `world-model-predictive-simulation` | baseline vs projected expected failures under an inspection programme |
| `worldModelPredictiveEvaluate(ctx, {cutoffs, threshold, horizonDays, stepDays})` | `world-model-predictive-evaluation` | precision / recall / F1 / confusion counts over historical cutoffs |

The twin route is the existing single route; the include values are additive query branches. No new route
pattern is added, so the source-derived route count does not change.

## 3. Leakage guard (preventing future data from entering a forecast)

Every forecast is computed "as of" an explicit cutoff (`asOf`, defaulting to now):

- events are used only when `occurred_at <= asOf`;
- work orders are used only when `created_at <= asOf`;
- in `evaluate`, a label for cutoff `T` uses failure events only in `(T, T + horizonDays]`;
- `noFutureLeakage.eventsAfterAsOfExcluded` / `workOrdersAfterAsOfExcluded` report how many rows after the
  cutoff were dropped, and the test deletes a post-`asOf` row and asserts the `traceHash` is unchanged.

## 4. Model (deterministic, auditable)

`MODEL_VERSION = opscore.world-model.predictive.heuristic.v1` — a documented logistic scoring function, not a
black box:

```
z = -2.2
  + 1.35 * min(failures90, 6) + 0.35 * min(services90, 10) - 0.30 * min(inspections90, 10)
  + 0.18 * min(openWorkOrders, 10) + 0.45 * min(overdueWorkOrders, 10)
  + 0.12 * min(ageYears, 30) + 0.55 * lastFailureRecency + 0.40 * inspectionOverdue
p_30d = sigmoid(z)            p_horizon = 1 - (1 - p_30d)^(horizonDays / 30)
```

Bands: `HIGH` ≥ 0.60, `ELEVATED` ≥ 0.30, otherwise `LOW`; assets with no evidence are `UNKNOWN` and retired
assets are `NOT_APPLICABLE` (probability `null`, never scored).

`traceHash = sha256(canonical{modelVersion, organizationId, asOf, horizonDays, sorted forecasts})` — equal
inputs produce an equal hash; any model or data change changes it.

## 5. Advisory-only contract (enforced, not declarative)

`POLICY = { mode: 'ADVISORY_ONLY', autoExecute: false, executesActions: false, writesToDatabase: false,
requiresHumanApproval: true, mutationEndpoints: [] }`. Every forecast/recommendation/simulation carries the
policy object and `advisoryOnly: true`; every recommendation carries `autoExecute:false`, `executed:false`,
`requiresHumanApproval:true`. The test asserts table row counts (`assets`, `asset_events`, `work_orders`,
`activity_log`) are identical before and after the full advisory surface runs, and that `POST/PUT/PATCH/DELETE`
on `/api/v1/platform/twin` return 404/405.

## 6. Tenant isolation

All reads filter by `organization_id = ctx.organizationId`; a missing tenant context raises
`TENANT_CONTEXT_REQUIRED`. Tests seed two organizations with identical-looking assets and assert each
organization sees only its own asset ids, and that the cross-tenant recommendation list never contains the
other organization's asset.

## 7. Explicit non-goals

- No automatic scheduling, approval or execution of maintenance work.
- No new HTTP mutation route, migration, table or background job.
- Production certification is NOT granted by merge — it follows the protected production release workflow.
