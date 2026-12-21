-- 120: Allow the tenant-bound privacy retention worker to remove aged geofence coordinates.
BEGIN;
GRANT DELETE ON public.geofence_transition_events TO opscore_runtime;
DO $verify$
BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM pg_catalog.pg_policies
   WHERE schemaname='public' AND tablename='geofence_transition_events'
     AND qual LIKE '%opscore_current_tenant%'
 ) THEN
   RAISE EXCEPTION 'GEOFENCE_EVENT_TENANT_POLICY_REQUIRED_FOR_RETENTION';
 END IF;
END
$verify$;
COMMIT;
