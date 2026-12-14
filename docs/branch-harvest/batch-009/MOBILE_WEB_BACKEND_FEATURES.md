# Batch 009 — Mobile, Web, and Backend Features

No branch in this batch proves a new mobile or web product feature absent from main.

| Branch | Area | Finding | Classification |
|---:|---|---|---|
| 163 | Observability/backend operations | Alertmanager delivery verifier has bounded retry, timeout and backoff behavior absent from main's simpler verifier. This is an operations utility, not a user-facing product feature; real channel receipt is unverified. | BRANCH_UNIQUE_NOT_ON_MAIN; NEEDS_RUNTIME_VALIDATION |
| 167 | Backend backup | Owner/ACL restore test is already on main; main backup script has the later ACL-preservation implementation. | FULLY_ON_MAIN; MAIN_STRONGER |
| 168 | CI / preview migrations | Explicit preview branch workflow input is only partially represented in main's newer workflow contract. | PARTIALLY_ON_MAIN; NEEDS_DEPENDENCY_ANALYSIS |
| 170 | Web deployment CI | Main has later base-ref/release workflow logic. | MAIN_STRONGER |
| 176 | Backend release proof | Main already exposes the explicit licensed-telephony residual. | FULLY_ON_MAIN |

No Android/iOS-specific code delta was identified in the 20-branch compare set. CI success is not device or buyer acceptance.
