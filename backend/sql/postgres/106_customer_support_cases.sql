-- 106: tenant-scoped customer support cases and durable conversations.
BEGIN;
CREATE UNIQUE INDEX IF NOT EXISTS uq_customers_org_id ON public.customers(organization_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sites_org_id ON public.sites(organization_id,id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_work_orders_org_id ON public.work_orders(organization_id,id);
CREATE TABLE IF NOT EXISTS public.sc_customer_cases (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 case_number text NOT NULL,
 customer_id text NOT NULL,
 site_id text,
 work_order_id text,
 subject text NOT NULL,
 category text NOT NULL DEFAULT 'general',
 priority text NOT NULL CHECK(priority IN ('low','normal','high','urgent')),
 status text NOT NULL CHECK(status IN ('open','awaiting_customer','resolved','closed')),
 description text NOT NULL,
 idempotency_key text NOT NULL,
 request_sha256 text NOT NULL,
 created_by_user_id text REFERENCES public.users(id) ON DELETE SET NULL,
 assigned_to text REFERENCES public.users(id) ON DELETE SET NULL,
 resolved_at timestamptz,
 closed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,case_number),
 UNIQUE(organization_id,customer_id,idempotency_key),
 UNIQUE(organization_id,id,customer_id),
 FOREIGN KEY(organization_id,customer_id) REFERENCES public.customers(organization_id,id) ON DELETE CASCADE,
 FOREIGN KEY(organization_id,site_id) REFERENCES public.sites(organization_id,id) ON DELETE RESTRICT,
 FOREIGN KEY(organization_id,work_order_id) REFERENCES public.work_orders(organization_id,id) ON DELETE RESTRICT
);
CREATE TABLE IF NOT EXISTS public.sc_customer_case_messages (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 case_id text NOT NULL,
 customer_id text NOT NULL,
 sender_type text NOT NULL CHECK(sender_type IN ('customer','staff','system')),
 sender_user_id text REFERENCES public.users(id) ON DELETE SET NULL,
 body text NOT NULL,
 idempotency_key text NOT NULL,
 payload_sha256 text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(organization_id,id),
 UNIQUE(organization_id,case_id,idempotency_key),
 FOREIGN KEY(organization_id,case_id,customer_id) REFERENCES public.sc_customer_cases(organization_id,id,customer_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sc_customer_cases_status_updated ON public.sc_customer_cases(organization_id,status,updated_at);
CREATE INDEX IF NOT EXISTS idx_sc_customer_cases_customer ON public.sc_customer_cases(organization_id,customer_id,updated_at);
CREATE INDEX IF NOT EXISTS idx_sc_customer_case_messages_case ON public.sc_customer_case_messages(organization_id,case_id,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_sc_customer_case_messages_customer_idem ON public.sc_customer_case_messages(organization_id,customer_id,idempotency_key);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_case_messages_case_customer ON public.sc_customer_case_messages(organization_id,case_id,customer_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_cases_customer_ref ON public.sc_customer_cases(customer_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_cases_site_ref ON public.sc_customer_cases(site_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_cases_work_order_ref ON public.sc_customer_cases(work_order_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_cases_created_by ON public.sc_customer_cases(created_by_user_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_cases_assigned_to ON public.sc_customer_cases(assigned_to);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_case_messages_sender_user_id ON public.sc_customer_case_messages(sender_user_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_cases_site_id ON public.sc_customer_cases(organization_id,site_id);
CREATE INDEX IF NOT EXISTS idx_fk_sc_customer_cases_work_order_id ON public.sc_customer_cases(organization_id,work_order_id);
DO $rls$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['sc_customer_cases','sc_customer_case_messages'] LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
  EXECUTE format('CREATE POLICY opscore_tenant_isolation ON public.%I USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('CREATE POLICY opscore_tenant_boundary_guard ON public.%I AS RESTRICTIVE USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())',t);
  EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC',t);
 END LOOP;
 IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON public.sc_customer_cases TO opscore_runtime;
  GRANT SELECT,INSERT,UPDATE ON public.sc_customer_case_messages TO opscore_runtime;
 END IF;
END $rls$;
COMMIT;
