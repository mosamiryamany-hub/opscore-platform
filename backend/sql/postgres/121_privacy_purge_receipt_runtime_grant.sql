-- 121: Permit tenant-pinned runtime retention receipts without weakening tenant RLS.
BEGIN;
REVOKE ALL PRIVILEGES ON TABLE public.privacy_purge_runs FROM PUBLIC;
GRANT INSERT ON TABLE public.privacy_purge_runs TO opscore_runtime;
DO $verify$
DECLARE
 rls_enabled boolean;
 rls_forced boolean;
 policy_valid boolean;
 unsafe_policy_exists boolean;
BEGIN
 SELECT relrowsecurity,relforcerowsecurity
   INTO rls_enabled,rls_forced
   FROM pg_catalog.pg_class
  WHERE oid='public.privacy_purge_runs'::regclass;
 SELECT EXISTS (
   SELECT 1
     FROM pg_catalog.pg_policies
    WHERE schemaname='public'
      AND tablename='privacy_purge_runs'
      AND ('public'=ANY(roles) OR 'opscore_runtime'=ANY(roles))
      AND COALESCE(qual,'') LIKE '%opscore_current_tenant%'
      AND COALESCE(with_check,'') LIKE '%opscore_current_tenant%'
 ) INTO policy_valid;
 SELECT EXISTS (
   SELECT 1
     FROM pg_catalog.pg_policies
    WHERE schemaname='public'
      AND tablename='privacy_purge_runs'
      AND ('public'=ANY(roles) OR 'opscore_runtime'=ANY(roles))
      AND permissive='PERMISSIVE'
      AND COALESCE(with_check,'') NOT LIKE '%opscore_current_tenant%'
 ) INTO unsafe_policy_exists;
 IF rls_enabled IS DISTINCT FROM true
    OR rls_forced IS DISTINCT FROM true
    OR policy_valid IS DISTINCT FROM true
    OR unsafe_policy_exists IS DISTINCT FROM false
    OR NOT has_table_privilege('opscore_runtime','public.privacy_purge_runs','INSERT') THEN
   RAISE EXCEPTION 'PRIVACY_PURGE_RECEIPT_TENANT_RLS_OR_GRANT_VERIFY_FAILED';
 END IF;
END
$verify$;
COMMIT;
