-- 108: customer-controlled portal notification preferences.
BEGIN;
CREATE TABLE IF NOT EXISTS public.sc_customer_portal_preferences (
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 customer_id text NOT NULL,
 in_app_enabled boolean NOT NULL DEFAULT true,
 email_enabled boolean NOT NULL DEFAULT false,
 sms_enabled boolean NOT NULL DEFAULT false,
 whatsapp_enabled boolean NOT NULL DEFAULT false,
 order_updates boolean NOT NULL DEFAULT true,
 service_updates boolean NOT NULL DEFAULT true,
 marketing_opt_in boolean NOT NULL DEFAULT false,
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(organization_id,customer_id),
 FOREIGN KEY(organization_id,customer_id) REFERENCES public.customers(organization_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sc_customer_portal_preferences_customer ON public.sc_customer_portal_preferences(organization_id,customer_id);
ALTER TABLE public.sc_customer_portal_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sc_customer_portal_preferences FORCE ROW LEVEL SECURITY;
CREATE POLICY opscore_tenant_isolation ON public.sc_customer_portal_preferences USING (organization_id::text=public.opscore_current_tenant()) WITH CHECK (organization_id::text=public.opscore_current_tenant());
CREATE POLICY opscore_tenant_boundary_guard ON public.sc_customer_portal_preferences AS RESTRICTIVE USING (organization_id::text=public.opscore_current_tenant()) WITH CHECK (organization_id::text=public.opscore_current_tenant());
REVOKE ALL PRIVILEGES ON TABLE public.sc_customer_portal_preferences FROM PUBLIC;
DO $grant$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON public.sc_customer_portal_preferences TO opscore_runtime;
 END IF;
END $grant$;
COMMIT;
