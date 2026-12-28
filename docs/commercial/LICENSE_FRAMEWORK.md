# OpsCore — Commercial License Framework

**Status:** Framework only. **NO LICENSE GRANT by this document alone.**
**Owner-authorized list price (revised 2026-12-28):** one single commercial licence — **U1 Use + Distribution — USD $7,000**, one-time. All earlier price cards (L1/L2/L3) are withdrawn and replaced by this single card. The price is a list price selected by the rights holder, not an independent valuation and not a rights grant.
**Authority:** Buyer rights exist only when the rights holder and the named buyer both execute a **License Schedule** that (1) references this framework by version/date, (2) selects the single licence below, and (3) identifies the exact deliverable (`sourceCommit` and/or package SHA-256).

---

## Single licence card (only licence offered)

| Code | Commercial name | Grant summary | Default exclusions |
|---|---|---|---|
| **U1** | **Use + Distribution** | Non-exclusive right to install, configure, operate and modify the licensed deliverable, and to distribute, sublicense, resell and host it (hosted service, OEM/embedded, or source redistribution) to third parties | No exclusive rights; no copyright or patent assignment; no trademark grant; no cloud accounts or production data; third-party components stay under their own licenses |

Any right not **expressly** granted in the signed Schedule is **reserved** to the rights holder.

---

## U1 — Use + Distribution (draft baseline terms)

### Grant
- Non-exclusive, worldwide, perpetual licence.
- Install and run the licensed deliverable in production and non-production environments.
- Create modifications and private forks, and distribute the deliverable and modifications to third parties, including by hosting it for third-party end users, embedding it (OEM), or redistributing source under the buyer's own terms.
- Sublicense the above rights to end customers within the scope stated in the Schedule.

### Conditions
- Deliverable identity is fixed to the Schedule's `sourceCommit` / package SHA-256.
- Third-party and open-source components remain under their own licenses; U1 does not re-license them.
- Buyer remains responsible for export controls, privacy, and end-customer terms.

### Explicit non-grants
- Assignment or transfer of seller copyright or patents.
- Exclusive rights in any field or territory.
- Use of seller trademarks beyond nominative reference without a separate brand schedule.
- Hosting, third-party accounts or fees, production data/secrets, mobile-store signing, native-speaker QA, licensed maps, and buyer-specific deployment or transition services unless expressly listed in the Schedule.

---

## Mandatory License Schedule fields (single licence)

1. Parties (legal names), notices addresses, effective date
2. Licence code: **U1** (the only licence offered)
3. Deliverable identity: `sourceCommit` and/or package `SHA-256`
4. Territory and field of use (or "worldwide / all fields")
5. Instance, deployment, or distribution limits (if any)
6. **Price and payment — the owner-authorized list price USD $7,000 unless a seller-approved buyer-specific adjustment is recorded in the signed Schedule**
7. Confidentiality and compliance audit rights
8. Support / updates (if any) — scope only, not fitness warranty
9. Term, termination, survival, governing law, dispute forum
10. Signatures / authority of signatories

Template: `docs/commercial/LICENSE_SCHEDULE_TEMPLATE.md`

---

## Seller-side commercial posture (no buyer required to market)

- The rights holder may advertise, list, and negotiate before a buyer is identified.
- Repository presence, CI success, or ZIP availability is **not** a license grant.
- Hosted Production certification and source-package readiness are **independent** gates; one does not imply the other.

## Owner-authorized list price (revised 2026-12-28)

| Code | Rights summary | List price |
|---|---|---:|
| **U1** | Use + Distribution (non-exclusive; use, modify, distribute, sublicense, host) | **$7,000** |

This is the price selected by the rights holder, not an independent market appraisal, guarantee of value, or executed buyer quote. A signed Schedule must pin the exact package and state selected rights, payment, applicable taxes, support, term, and governing-law/dispute terms.

**Not included unless expressly listed in the Schedule:** hosting, third-party accounts or fees, production data/secrets, mobile-store signing, native-speaker QA, licensed maps, and buyer-specific deployment or transition services.

## Version

Framework version: **2026-11-24** — single-licence card revision **2026-12-28**.
Supersedes prior tier letters A/B/C and the withdrawn L1/L2/L3 cards; every prior tier maps to the single U1 Use + Distribution licence.
