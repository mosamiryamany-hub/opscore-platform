-- 126: tenant-scoped self-registration requests with explicit organization approval.
-- No account, membership, role, or session exists until a same-tenant owner/admin approves.
BEGIN;

CREATE TABLE IF NOT EXISTS public.organization_join_requests (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google','microsoft','apple','github','email')),
  email TEXT NOT NULL,
  email_norm TEXT NOT NULL,
  subject_hash TEXT NOT NULL CHECK (subject_hash ~ '^[a-f0-9]{64}$'),
  issuer_hash TEXT NOT NULL CHECK (issuer_hash ~ '^[a-f0-9]{64}$'),
  admin_token_hash TEXT NOT NULL UNIQUE CHECK (admin_token_hash ~ '^[a-f0-9]{64}$'),
  resume_token_hash TEXT NOT NULL UNIQUE CHECK (resume_token_hash ~ '^[a-f0-9]{64}$'),
  status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected','expired','consumed')),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT,
  consumed_at TEXT,
  reason TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS idx_org_join_requests_tenant_status
  ON public.organization_join_requests(organization_id,status,created_at DESC);
CREATE INDEX IF NOT EXISTS idx_org_join_requests_email
  ON public.organization_join_requests(email_norm,created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_org_join_requests_active_identity
  ON public.organization_join_requests(organization_id,email_norm)
  WHERE status IN ('pending','approved');

ALTER TABLE public.organization_join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_join_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS organization_join_requests_runtime_only ON public.organization_join_requests;
CREATE POLICY organization_join_requests_runtime_only
  ON public.organization_join_requests FOR ALL TO opscore_runtime
  USING (false) WITH CHECK (false);

DO $acl$
DECLARE r TEXT;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_roles
    WHERE rolname='opscore_auth_definer' AND rolbypassrls AND NOT rolcanlogin
  ) THEN
    RAISE EXCEPTION 'OPSC_TENANT_JOIN_DEFINER_ROLE_REQUIRED';
  END IF;
  GRANT SELECT,INSERT,UPDATE ON public.organization_join_requests TO opscore_auth_definer;
  GRANT SELECT,INSERT ON public.users,public.memberships,public.oidc_identities TO opscore_auth_definer;
  GRANT SELECT ON public.organizations TO opscore_auth_definer;
  REVOKE ALL ON public.organization_join_requests FROM PUBLIC;
  FOREACH r IN ARRAY ARRAY['opscore_app','opscore_runtime','opscore_worker'] LOOP
    IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname=r) THEN
      EXECUTE format('REVOKE ALL ON public.organization_join_requests FROM %I',r);
    END IF;
  END LOOP;
END
$acl$;

-- Match the established owner-approval definer boundary: grant CREATE only
-- while transferring ownership of the SECURITY DEFINER routines, then revoke.
CREATE OR REPLACE FUNCTION opscore_security.opscore_tenant_join_request_create(
  p_id TEXT,p_org_id TEXT,p_provider TEXT,p_email TEXT,p_email_norm TEXT,
  p_subject_hash TEXT,p_issuer_hash TEXT,p_admin_hash TEXT,p_resume_hash TEXT,
  p_created_at TEXT,p_expires_at TEXT
) RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
  IF p_id IS NULL OR length(p_id)>128 OR p_org_id IS NULL OR length(p_org_id)>128
     OR p_provider NOT IN ('google','microsoft','apple','github','email')
     OR p_email IS NULL OR length(p_email)>320
     OR p_email_norm IS NULL OR p_email_norm<>lower(btrim(p_email_norm)) OR length(p_email_norm)>320
     OR p_subject_hash IS NULL OR p_subject_hash !~ '^[a-f0-9]{64}$'
     OR p_issuer_hash IS NULL OR p_issuer_hash !~ '^[a-f0-9]{64}$'
     OR p_admin_hash IS NULL OR p_admin_hash !~ '^[a-f0-9]{64}$'
     OR p_resume_hash IS NULL OR p_resume_hash !~ '^[a-f0-9]{64}$'
     OR p_created_at IS NULL OR p_expires_at IS NULL OR p_expires_at<=p_created_at
     OR NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id=p_org_id)
     OR NOT EXISTS (
       SELECT 1 FROM public.memberships m JOIN public.users u ON u.id=m.user_id
       WHERE m.organization_id=p_org_id AND m.role IN ('owner','admin') AND u.status='active'
     ) THEN
    RAISE EXCEPTION 'OPSC_TENANT_JOIN_REQUEST_INVALID';
  END IF;
  UPDATE public.organization_join_requests
  SET status='expired'
  WHERE organization_id=p_org_id AND email_norm=p_email_norm
    AND status IN ('pending','approved') AND expires_at<=p_created_at;

  INSERT INTO public.organization_join_requests
    (id,organization_id,provider,email,email_norm,subject_hash,issuer_hash,
     admin_token_hash,resume_token_hash,status,created_at,expires_at)
  VALUES
    (p_id,p_org_id,p_provider,left(p_email,320),p_email_norm,p_subject_hash,p_issuer_hash,
     p_admin_hash,p_resume_hash,'pending',p_created_at,p_expires_at);
  RETURN TRUE;
EXCEPTION WHEN unique_violation THEN
  RAISE EXCEPTION 'TENANT_JOIN_REQUEST_ALREADY_EXISTS';
END
$fn$;

CREATE OR REPLACE FUNCTION opscore_security.opscore_tenant_join_request_admins(p_org_id TEXT)
RETURNS TABLE(email TEXT) LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
  IF p_org_id IS NULL OR NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id=p_org_id) THEN
    RAISE EXCEPTION 'OPSC_TENANT_JOIN_REQUEST_INVALID';
  END IF;
  RETURN QUERY
    SELECT DISTINCT lower(u.email)::TEXT
    FROM public.memberships m
    JOIN public.users u ON u.id=m.user_id
    WHERE m.organization_id=p_org_id
      AND m.role IN ('owner','admin')
      AND u.status='active'
    ORDER BY lower(u.email)::TEXT;
END
$fn$;

CREATE OR REPLACE FUNCTION opscore_security.opscore_tenant_join_request_get(p_hash TEXT,p_kind TEXT)
RETURNS TABLE(
  id TEXT,organization_id TEXT,provider TEXT,email TEXT,email_norm TEXT,
  subject_hash TEXT,issuer_hash TEXT,status TEXT,created_at TEXT,expires_at TEXT,
  decided_at TEXT,decided_by TEXT,consumed_at TEXT,reason TEXT
) LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
  IF p_hash IS NULL OR length(p_hash)<>64 OR p_kind NOT IN ('admin','resume') THEN RETURN; END IF;
  IF p_kind='admin' THEN
    RETURN QUERY
      SELECT r.id,r.organization_id,r.provider,r.email,r.email_norm,r.subject_hash,r.issuer_hash,
             r.status,r.created_at,r.expires_at,r.decided_at,r.decided_by,r.consumed_at,r.reason
      FROM public.organization_join_requests r
      WHERE r.admin_token_hash=p_hash
      LIMIT 1;
  ELSE
    RETURN QUERY
      SELECT r.id,r.organization_id,r.provider,r.email,r.email_norm,r.subject_hash,r.issuer_hash,
             r.status,r.created_at,r.expires_at,r.decided_at,r.decided_by,r.consumed_at,r.reason
      FROM public.organization_join_requests r
      WHERE r.resume_token_hash=p_hash
      LIMIT 1;
  END IF;
END
$fn$;

CREATE OR REPLACE FUNCTION opscore_security.opscore_tenant_join_request_expire(
  p_id TEXT,p_now TEXT
) RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE n INTEGER;
BEGIN
  IF p_id IS NULL OR p_now IS NULL THEN RETURN FALSE; END IF;
  UPDATE public.organization_join_requests
  SET status='expired',reason='notification_delivery_failed'
  WHERE id=p_id AND status='pending';
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n=1;
END
$fn$;

CREATE OR REPLACE FUNCTION opscore_security.opscore_tenant_join_request_decide(
  p_hash TEXT,p_status TEXT,p_now TEXT,p_decided_by TEXT,p_reason TEXT
) RETURNS BOOLEAN LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE n INTEGER;
BEGIN
  IF p_hash IS NULL OR length(p_hash)<>64 OR p_status NOT IN ('approved','rejected')
     OR p_now IS NULL THEN RETURN FALSE; END IF;
  UPDATE public.organization_join_requests
  SET status=p_status,decided_at=p_now,
      decided_by=left(coalesce(p_decided_by,'organization-admin'),200),
      reason=left(coalesce(p_reason,''),200)
  WHERE admin_token_hash=p_hash AND status='pending' AND expires_at>p_now;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n=1;
END
$fn$;

CREATE OR REPLACE FUNCTION opscore_security.opscore_tenant_join_request_provision(
  p_id TEXT,p_issuer TEXT,p_subject TEXT,p_email TEXT,p_user_id TEXT,
  p_password_hash TEXT,p_oidc_id TEXT,p_subject_hash TEXT,p_issuer_hash TEXT,p_now TEXT
) RETURNS TABLE(user_id TEXT,organization_id TEXT,role TEXT)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE r public.organization_join_requests%ROWTYPE; u public.users%ROWTYPE; linked_user TEXT;
BEGIN
  SELECT * INTO r
  FROM public.organization_join_requests
  WHERE id=p_id AND status='approved' AND consumed_at IS NULL AND expires_at>p_now
  FOR UPDATE;
  IF NOT FOUND OR lower(btrim(p_email))<>r.email_norm
     OR p_subject_hash IS NULL OR p_subject_hash<>r.subject_hash
     OR p_issuer_hash IS NULL OR p_issuer_hash<>r.issuer_hash
     OR p_issuer IS NULL OR p_subject IS NULL OR p_user_id IS NULL
     OR p_password_hash IS NULL OR left(p_password_hash,7)<>'scrypt$'
     OR p_oidc_id IS NULL OR p_now IS NULL THEN
    RETURN;
  END IF;

  SELECT i.user_id INTO linked_user
  FROM public.oidc_identities i
  WHERE i.issuer=p_issuer AND i.subject=p_subject
  LIMIT 1;

  IF linked_user IS NOT NULL THEN
    SELECT * INTO u FROM public.users WHERE id=linked_user;
    IF u.id IS NULL OR u.status<>'active' OR lower(u.email)<>r.email_norm THEN RETURN; END IF;
  ELSE
    SELECT * INTO u FROM public.users WHERE lower(email)=r.email_norm LIMIT 1;
    -- Never auto-link an existing account based only on an email claim. The
    -- established OIDC_AUTO_LINK_EMAIL policy remains the sole account-link path.
    IF u.id IS NOT NULL THEN RETURN; END IF;
    INSERT INTO public.users(id,email,password_hash,status,created_at)
    VALUES(p_user_id,r.email_norm,p_password_hash,'active',p_now::timestamptz)
    RETURNING * INTO u;
    INSERT INTO public.oidc_identities(id,issuer,subject,user_id,email_at_link,created_at,updated_at)
    VALUES(p_oidc_id,p_issuer,p_subject,u.id,r.email_norm,p_now::timestamptz,p_now::timestamptz);
  END IF;

  INSERT INTO public.memberships(user_id,organization_id,role,created_at)
  VALUES(u.id,r.organization_id,'member',p_now::timestamptz)
  ON CONFLICT(user_id,organization_id) DO NOTHING;

  UPDATE public.organization_join_requests
  SET status='consumed',consumed_at=p_now
  WHERE id=r.id AND status='approved' AND consumed_at IS NULL;

  RETURN QUERY SELECT u.id,r.organization_id,'member'::TEXT;
END
$fn$;

GRANT USAGE ON SCHEMA opscore_security TO opscore_runtime, opscore_app;

DO $secure$
DECLARE fn RECORD; role_name TEXT;
BEGIN
  FOR fn IN
    SELECT p.oid::regprocedure AS signature
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
    WHERE n.nspname='opscore_security' AND p.proname LIKE 'opscore_tenant_join_request_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
    EXECUTE format('ALTER FUNCTION %s OWNER TO opscore_auth_definer',fn.signature);
    FOREACH role_name IN ARRAY ARRAY['opscore_app','opscore_runtime'] LOOP
      IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname=role_name) THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO %I',fn.signature,role_name);
      END IF;
    END LOOP;
  END LOOP;
END
$secure$;

COMMIT;
