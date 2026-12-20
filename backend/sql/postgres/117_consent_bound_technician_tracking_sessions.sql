-- 117: Consent-bound foreground technician tracking sessions.
BEGIN;
CREATE TABLE public.technician_tracking_sessions (
 id text PRIMARY KEY,
 organization_id text NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
 technician_id text NOT NULL,
 purpose text NOT NULL CHECK (purpose IN ('dispatch','safety','service_execution')),
 consent_version text NOT NULL,
 consented_at timestamptz NOT NULL,
 expires_at timestamptz NOT NULL,
 status text NOT NULL CHECK (status IN ('active','stopped','expired')),
 stopped_at timestamptz,
 stop_reason text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CONSTRAINT technician_tracking_sessions_org_id_unique UNIQUE (organization_id,id),
 CONSTRAINT technician_tracking_sessions_technician_tenant_fk
 FOREIGN KEY (technician_id,organization_id)
 REFERENCES public.memberships(user_id,organization_id) ON DELETE CASCADE,
 CONSTRAINT technician_tracking_sessions_expiry_check CHECK (expires_at > consented_at),
 CONSTRAINT technician_tracking_sessions_stop_check CHECK (
 (status='active' AND stopped_at IS NULL) OR (status IN ('stopped','expired') AND stopped_at IS NOT NULL))
);
CREATE UNIQUE INDEX technician_tracking_sessions_one_active_per_technician
 ON public.technician_tracking_sessions(organization_id,technician_id) WHERE status='active';
CREATE INDEX technician_tracking_sessions_org_status_expiry_idx
 ON public.technician_tracking_sessions(organization_id,status,expires_at);
CREATE INDEX technician_tracking_sessions_technician_tenant_idx
 ON public.technician_tracking_sessions(technician_id,organization_id);
ALTER TABLE public.technician_tracking_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.technician_tracking_sessions FORCE ROW LEVEL SECURITY;
CREATE POLICY technician_tracking_sessions_runtime_access ON public.technician_tracking_sessions
 AS PERMISSIVE FOR ALL TO opscore_runtime USING (true) WITH CHECK (true);
CREATE POLICY technician_tracking_sessions_tenant_guard ON public.technician_tracking_sessions
 AS RESTRICTIVE FOR ALL TO opscore_runtime
 USING (organization_id=public.opscore_current_tenant())
 WITH CHECK (organization_id=public.opscore_current_tenant());
REVOKE ALL PRIVILEGES ON TABLE public.technician_tracking_sessions FROM PUBLIC;
GRANT SELECT,INSERT,UPDATE,DELETE ON TABLE public.technician_tracking_sessions TO opscore_runtime;
DO $verify$
DECLARE rls_enabled boolean; rls_forced boolean; policy_count integer;
BEGIN
 SELECT relrowsecurity,relforcerowsecurity INTO rls_enabled,rls_forced
 FROM pg_catalog.pg_class WHERE oid='public.technician_tracking_sessions'::regclass;
 SELECT count(*)::integer INTO policy_count FROM pg_catalog.pg_policies
 WHERE schemaname='public' AND tablename='technician_tracking_sessions';
 IF rls_enabled IS DISTINCT FROM true OR rls_forced IS DISTINCT FROM true OR policy_count<>2 THEN
 RAISE EXCEPTION 'TECHNICIAN_TRACKING_SESSION_RLS_VERIFY_FAILED';
 END IF;
END
$verify$;
COMMIT;