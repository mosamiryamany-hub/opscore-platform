-- 109: tenant/customer-scoped portal documents with content integrity metadata.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sc_customer_portal_documents (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 customer_id text NOT NULL,
 file_name text NOT NULL,
 media_type text NOT NULL,
 bytes bigint NOT NULL CHECK(bytes>0),
 sha256 text NOT NULL CHECK(length(sha256)=64),
 storage_provider text NOT NULL CHECK(storage_provider IN ('local','postgres')),
 storage_key text NOT NULL,
 idempotency_key text NOT NULL,
 request_sha256 text NOT NULL CHECK(length(request_sha256)=64),
 created_at timestamptz NOT NULL DEFAULT now(),
 content bytea,
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,customer_id,idempotency_key),
 FOREIGN KEY(organization_id,customer_id) REFERENCES public.customers(organization_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sc_customer_portal_documents_customer ON public.sc_customer_portal_documents(organization_id,customer_id,created_at DESC);
ALTER TABLE public.sc_customer_portal_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sc_customer_portal_documents FORCE ROW LEVEL SECURITY;
CREATE POLICY opscore_tenant_isolation ON public.sc_customer_portal_documents USING (organization_id::text=public.opscore_current_tenant()) WITH CHECK (organization_id::text=public.opscore_current_tenant());
CREATE POLICY opscore_tenant_boundary_guard ON public.sc_customer_portal_documents AS RESTRICTIVE USING (organization_id::text=public.opscore_current_tenant()) WITH CHECK (organization_id::text=public.opscore_current_tenant());
REVOKE ALL PRIVILEGES ON TABLE public.sc_customer_portal_documents FROM PUBLIC;
DO $grant$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON public.sc_customer_portal_documents TO opscore_runtime;
 END IF;
END $grant$;
COMMIT;
