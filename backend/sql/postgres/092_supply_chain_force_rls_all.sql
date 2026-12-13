BEGIN;
-- 090 created 16 sc_* tables but only a handful carried policies. This closes the gap
-- for every supply-chain table that has an organization_id column, idempotently.
DO $rls$
DECLARE t text;
BEGIN
 FOR t IN
   SELECT c.relname
     FROM pg_catalog.pg_class c
     JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relkind = 'r'
      AND c.relname LIKE 'sc\_%'
      AND EXISTS (SELECT 1 FROM pg_catalog.pg_attribute a
                   WHERE a.attrelid = c.oid AND a.attname = 'organization_id' AND a.attnum > 0 AND NOT a.attisdropped)
 LOOP
  EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
  EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename=t AND policyname='opscore_tenant_isolation') THEN
    EXECUTE format('CREATE POLICY opscore_tenant_isolation ON public.%I USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())', t);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename=t AND policyname='opscore_tenant_boundary_guard') THEN
    EXECUTE format('CREATE POLICY opscore_tenant_boundary_guard ON public.%I AS RESTRICTIVE USING (organization_id::text = public.opscore_current_tenant()) WITH CHECK (organization_id::text = public.opscore_current_tenant())', t);
  END IF;
  EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM PUBLIC', t);
 END LOOP;
END $rls$;
COMMIT;
