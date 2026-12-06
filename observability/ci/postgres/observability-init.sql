-- Disposable CI-only PostgreSQL datasource fixture.
-- The organizations, users and integration_outbox definitions mirror the canonical
-- PostgreSQL schema in backend/db/postgresql_schema.sql. This is not production data.
CREATE ROLE grafana LOGIN PASSWORD 'ci-only-not-a-secret';
CREATE ROLE exporter LOGIN PASSWORD 'ci-only-not-a-secret';
GRANT CONNECT ON DATABASE opscore TO grafana, exporter;
GRANT pg_monitor TO exporter;

CREATE TABLE public.organizations (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE public.users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','disabled')),
  created_at TEXT NOT NULL
);

CREATE TABLE public.integration_outbox (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  event_key TEXT NOT NULL,
  event_type TEXT NOT NULL,
  aggregate_type TEXT NOT NULL,
  aggregate_id TEXT NOT NULL,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  payload_json TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('queued','processing','delivered','failed')),
  attempts BIGINT NOT NULL DEFAULT 0,
  last_error TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  delivered_at TEXT,
  UNIQUE(organization_id,event_key)
);
CREATE INDEX idx_integration_outbox_status_created ON integration_outbox(organization_id,status,created_at);

INSERT INTO public.organizations (id, name, created_at)
VALUES ('org-ci-observability', 'Disposable Observability CI', now()::text);

INSERT INTO public.integration_outbox (
  id, organization_id, event_key, event_type, aggregate_type, aggregate_id,
  actor_user_id, payload_json, status, attempts, last_error, created_at, updated_at, delivered_at
) VALUES
  ('outbox-ci-queued', 'org-ci-observability', 'ci-queued', 'work_order.created', 'work_order', 'wo-ci-queued', NULL, '{"ci":true}', 'queued', 0, NULL, (now() - interval '3 minutes')::text, now()::text, NULL),
  ('outbox-ci-processing', 'org-ci-observability', 'ci-processing', 'work_order.updated', 'work_order', 'wo-ci-processing', NULL, '{"ci":true}', 'processing', 1, NULL, (now() - interval '2 minutes')::text, now()::text, NULL),
  ('outbox-ci-delivered', 'org-ci-observability', 'ci-delivered', 'work_order.completed', 'work_order', 'wo-ci-delivered', NULL, '{"ci":true}', 'delivered', 1, NULL, (now() - interval '1 minute')::text, now()::text, now()::text),
  ('outbox-ci-failed', 'org-ci-observability', 'ci-failed', 'work_order.failed', 'work_order', 'wo-ci-failed', NULL, '{"ci":true}', 'failed', 3, 'synthetic CI failure sample', (now() - interval '30 seconds')::text, now()::text, NULL);

GRANT USAGE ON SCHEMA public TO grafana, exporter;
GRANT SELECT ON public.organizations, public.integration_outbox TO grafana, exporter;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO grafana, exporter;
