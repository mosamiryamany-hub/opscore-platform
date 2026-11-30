# TECHNOLOGY_COMPATIBILITY — WS-02

**Generated (UTC):** 2026-11-30T06:56:27.508742+00:00  
**Baseline main:** `54023cd9ec46594a36c696e033c9f1a38a83dc6f`  
**Method:** Inventory of versions actually present on main + presence/absence in tree.  
**No production upgrades. No AUTHORIZE. No dependency bumps applied.**

Decision vocabulary: **Adopt** | **Reject** | **Defer**

---

## 1. Current locked stack on main (Confirmed)

| Component | Measured on main | Evidence |
|-----------|------------------|----------|
| Node.js | **22.23.4** (engine `>=22.23.4 <23`) | `backend/package.json` engines + `backend/docker/Dockerfile` `FROM node:22.23.4-bookworm-slim` |
| App version | 0.11.62 | package.json |
| PostgreSQL | **18** (image `postgis/postgis:18-3.7`) | `backend/docker/postgres/Dockerfile` |
| PostGIS | **3.7** | same FROM line |
| pgvector | installed via `postgresql-18-pgvector` | postgres Dockerfile RUN |
| Caddy | **2.10.2-alpine** | compose service |
| Mobile | Expo **^58.0.26**, RN 0.88.1, React 19.3.1 | mobile/package.json |
| SBOM | CycloneDX **1.6**, **491** components | docs/sbom |
| Driver | `pg` (node-postgres) | backend dependencies |

## 2. Decisions

### 2.1 Runtime language & app

| Candidate | Decision | Rationale (evidence-based) |
|-----------|----------|----------------------------|
| **Node 22.23.x (current band)** | **Adopt** | Dockerfile + engines already pin this band; CI/runtime aligned. |
| Node 26 | **Defer** | No main engines support (`<23`). Requires full native/module + CI matrix; no production upgrade this phase. |
| Deno / Bun as primary runtime | **Reject** | Zero presence; would break pg + existing worker model without benefit proven. |

### 2.2 Database & extensions

| Candidate | Decision | Rationale |
|-----------|----------|-----------|
| **PostgreSQL 18 + PostGIS 3.7 + pgvector** | **Adopt** | Matches self-hosted image and Neon projects (all pg 18 in inventory). |
| PostgreSQL 19 | **Defer** | Not on Neon inventory or image; migration risk without buyer need. |
| Unqualified “latest PostGIS” | **Reject** | Pin 18-3.7 for reproducibility. |

### 2.3 Connection pooling

| Candidate | Decision | Rationale |
|-----------|----------|-----------|
| Neon pooler endpoints (hosted) | **Adopt** (hosted path only) | Env names include pooled/unpooled URLs; no separate PgBouncer binary in tree. |
| PgBouncer 1.26 sidecar in self-hosted | **Defer** | **0** paths in tree; Transaction pooling + signed tenant session vars need dedicated isolation tests before Adopt. |
| App-side `pg` pool only | **Adopt** (current self-hosted default) | Compose points runtime/worker at `db:5432` directly. |

### 2.4 Edge / reverse proxy

| Candidate | Decision | Rationale |
|-----------|----------|-----------|
| **Caddy 2.10.2** | **Adopt** | Pinned in compose; TLS termination present. |
| nginx/traefik replacement | **Reject** (unless buyer standard) | No evidence of need; dual proxies add surface. |

### 2.5 Cache / messaging

| Candidate | Decision | Rationale |
|-----------|----------|-----------|
| Valkey / Redis | **Defer** | **0** paths; add only after measured cache bottleneck. |
| NATS JetStream | **Defer** | **0** paths; webhook outbox/DLQ already on PostgreSQL (#544 lineage). Adopt only if queue volume exceeds PG worker evidence. |
| Keep PostgreSQL webhook retry/DLQ | **Adopt** | Present modules + migration 077 on main. |

### 2.6 Object storage / secrets platforms

| Candidate | Decision | Rationale |
|-----------|----------|-----------|
| Local volume `/var/lib/opscore` + DB-backed attachments | **Adopt** (current) | Compose/install model. |
| RustFS / MinIO / S3-compatible | **Defer** | **0** RustFS paths; required for multi-node file durability but not on main. |
| OpenBao / Vault | **Defer** | **0** paths; self-hosted uses generated `.env` secrets files today. |

### 2.7 GIS delivery stack

| Candidate | Decision | Rationale |
|-----------|----------|-----------|
| PostGIS queries + signed viewport (074/075) | **Adopt** | Migrations on main. |
| MapLibre GL JS in web | **Adopt** if already in web assets (product path); Native MapLibre | **Defer** | **0** maplibre paths in mobile tree. |
| Martin / PMTiles / Planetiler | **Defer** | **0** paths; self-hosted tiles not required for core field ops MVP. |
| Nominatim / OSRM self-host | **Defer** | Only a production HTTPS test file for OSRM; not a service in compose. |
| Google Maps / Mapbox as default | **Reject** | Conflicts with zero-default-license map cost goal; keep optional later. |

### 2.8 Mobile

| Candidate | Decision | Rationale |
|-----------|----------|-----------|
| **Expo SDK 58** line | **Adopt** | package.json pin. |
| Production Play/App Store binaries | **Defer** (buyer residual) | Signing keys out of band. |
| PWA as equal to native | **Reject** (as claim) | PWA is complementary, not a certified native substitute. |

### 2.9 Backup

| Candidate | Decision | Rationale |
|-----------|----------|-----------|
| `pg_dump` / encrypted script + install.sh restore gates | **Adopt** (current baseline) | Present on main; restore fail-closed merged earlier. |
| pgBackRest + WAL archive | **Defer** | **0** paths; needed for enterprise RPO but not implemented. |
| Neon PITR (6h retention free) | **Adopt** as **hosted complementary only** | Inventory shows `history_retention_seconds=21600`; not a substitute for independent backup. |

### 2.10 Auth providers

| Candidate | Decision | Rationale |
|-----------|----------|-----------|
| Built-in signed tenant session | **Adopt** | Core product path. |
| Keycloak multi-provider (#490) | **Defer** | Open PR, **0** keycloak paths on main tree. |

---

## 3. Compatibility matrix (summary)

| Layer | Adopt now | Defer | Reject |
|-------|-----------|-------|--------|
| Runtime | Node 22.23.x | Node 26 | Bun/Deno primary |
| Data | PG18+PostGIS3.7+pgvector | PG19, PgBouncer sidecar | Unpinned latest |
| Edge | Caddy 2.10.2 | — | Extra proxy by default |
| Async | PG webhook DLQ | NATS, Redis/Valkey | — |
| Files | Local volume | S3/RustFS | — |
| GIS | PostGIS+signed viewport | Martin/PMTiles/Nominatim/OSRM/Native maps | Google default |
| Mobile | Expo 58 | Store signing | PWA≡Native claim |
| Backup | pg_dump encrypted + install gates | pgBackRest | — |

## 4. WS-02 gate

| Criterion | Status |
|-----------|--------|
| Every candidate has Adopt/Reject/Defer | **PASS** |
| Decisions cite main evidence | **PASS** |
| No production version bump performed | **PASS** |
| No claim that Defer items are shipped | **PASS** |

**Gate decision:** WS-02 **Accepted as decision record**. Implementation of Defer items requires later workstreams with tests — not silent dependency edits on main.

## 5. Binding to Neon inventory

All six Neon projects report **PostgreSQL 18**, aligning with **Adopt PG18**. Free-plan **6h** PITR retention reinforces **Defer pgBackRest** as a real self-hosted gap, not optional polish.
