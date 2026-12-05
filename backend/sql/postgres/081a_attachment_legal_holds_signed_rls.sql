-- 081a: Apply the signed tenant RLS boundary to attachment legal holds.
-- Migration 081 creates this organization-scoped table after the broad 071 RLS pass.
-- Without this forward migration, the table has no tenant policy on PostgreSQL.
BEGIN;

DO $preflight$
BEGIN
  IF pg_catalog.to_regclass('public.attachment_legal_holds') IS NULL THEN
    RAISE EXCEPTION 'OPSC_LEGAL_HOLD_RLS_TABLE_MISSING';
  END IF;
  IF pg_catalog.to_regprocedure('public.opscore_current_tenant()') IS NULL
     OR pg_catalog.to_regprocedure('opscore_security.verified_rls_context()') IS NULL THEN
    RAISE EXCEPTION 'OPSC_LEGAL_HOLD_SIGNED_TENANT_ACCESSOR_MISSING';
  END IF;
  IF pg_catalog.pg_get_functiondef('public.opscore_current_tenant()'::pg_catalog.regprocedure)
       NOT ILIKE '%opscore_security.verified_rls_context%' THEN
    RAISE EXCEPTION 'OPSC_LEGAL_HOLD_TENANT_ACCESSOR_NOT_SIGNED_CONTEXT_BACKED';
  END IF;
END
$preflight$;

ALTER TABLE public.attachment_legal_holds ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.attachment_legal_holds FORCE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public.attachment_legal_holds FROM PUBLIC;

DROP POLICY IF EXISTS opscore_tenant_isolation ON public.attachment_legal_holds;
CREATE POLICY opscore_tenant_isolation
  ON public.attachment_legal_holds
  FOR ALL
  USING (organization_id::text = public.opscore_current_tenant())
  WITH CHECK (organization_id::text = public.opscore_current_tenant());

DROP POLICY IF EXISTS opscore_tenant_boundary_guard ON public.attachment_legal_holds;
CREATE POLICY opscore_tenant_boundary_guard
  ON public.attachment_legal_holds
  AS RESTRICTIVE
  FOR ALL
  USING (organization_id::text = public.opscore_current_tenant())
  WITH CHECK (organization_id::text = public.opscore_current_tenant());

DO $grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_runtime') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.attachment_legal_holds TO opscore_runtime';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname = 'opscore_app') THEN
    EXECUTE 'GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.attachment_legal_holds TO opscore_app';
  END IF;
END
$grants$;

DO $verify$
DECLARE
  rls_enabled boolean;
  rls_forced boolean;
  permissive_count integer;
  restrictive_count integer;
  bad_policy_count integer;
BEGIN
  SELECT c.relrowsecurity, c.relforcerowsecurity
    INTO rls_enabled, rls_forced
    FROM pg_catalog.pg_class c
    JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
   WHERE n.nspname = 'public' AND c.relname = 'attachment_legal_holds';

  IF rls_enabled IS DISTINCT FROM true OR rls_forced IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'OPSC_LEGAL_HOLD_RLS_NOT_ENABLED_AND_FORCED';
  END IF;

  SELECT count(*) FILTER (WHERE policyname = 'opscore_tenant_isolation'),
         count(*) FILTER (WHERE policyname = 'opscore_tenant_boundary_guard'),
         count(*) FILTER (
           WHERE policyname IN ('opscore_tenant_isolation','opscore_tenant_boundary_guard')
             AND (
               COALESCE(qual,'') NOT ILIKE '%opscore_current_tenant%'
               OR COALESCE(with_check,'') NOT ILIKE '%opscore_current_tenant%'
               OR COALESCE(qual,'') ILIKE '%current_setting%'
               OR COALESCE(with_check,'') ILIKE '%current_setting%'
             )
         )
    INTO permissive_count, restrictive_count, bad_policy_count
    FROM pg_catalog.pg_policies
   WHERE schemaname = 'public' AND tablename = 'attachment_legal_holds';

  IF permissive_count <> 1 OR restrictive_count <> 1 OR bad_policy_count <> 0 THEN
    RAISE EXCEPTION 'OPSC_LEGAL_HOLD_RLS_POLICY_VERIFICATION_FAILED:%:%:%',
      permissive_count, restrictive_count, bad_policy_count;
  END IF;
END
$verify$;

COMMENT ON TABLE public.attachment_legal_holds IS
  'Legal holds are tenant-isolated by signed PostgreSQL RLS; access requires a verified tenant context.';

COMMIT;
