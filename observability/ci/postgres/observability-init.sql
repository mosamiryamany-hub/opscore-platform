-- Disposable CI-only PostgreSQL datasource for the Grafana Security & Business dashboard.
CREATE ROLE grafana LOGIN PASSWORD 'ci-only-not-a-secret';
CREATE ROLE exporter LOGIN PASSWORD 'ci-only-not-a-secret';
GRANT CONNECT ON DATABASE opscore TO grafana, exporter;\nGRANT pg_monitor TO exporter;
CREATE TABLE public.integration_outbox (
  id bigserial PRIMARY KEY,
  status text NOT NULL CHECK (status IN ('pending', 'delivered', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO public.integration_outbox (status, created_at) VALUES
  ('pending', now() - interval '3 minutes'),
  ('pending', now() - interval '2 minutes'),
  ('delivered', now() - interval '1 minute'),
  ('failed', now() - interval '30 seconds');
GRANT USAGE ON SCHEMA public TO grafana, exporter;
GRANT SELECT ON public.integration_outbox TO grafana, exporter;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO grafana, exporter;
