-- 126: tenant-scoped self-registration requests with explicit owner/admin approval.
-- Requesters receive no account, membership, role, or session until approval is consumed.
BEGIN;

CREATE TABLE IF NOT EXISTS public.organization_join_requests (
  id TEXT PRIMARY KEY,
  organization_id TEXT NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider IN ('google','microsoft','apple','github','email')),
  email TEXT NOT NULL,
  email_norm TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  issuer_hash TEXT NOT NULL,
  admin_token_hash TEXT NOT NULL UNIQUE,
  resume_token_hash TEXT NOT NULL UNIQUE,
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

ALTER TABLE public.organization_join_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.organization_join_requests FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS organization_join_requests_runtime_only ON public.organization_join_requests;
CREATE POLICY organization_join_requests_runtime_only
  ON public.organization_join_requests FOR ALL TO opscore_runtime
  USING (false) WITH CHECK (false);

DO $acl$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname='opscore_auth_definer' AND rolbypassrls AND NOT rolcanlogin) THEN
    RAISE EXCEPTION 'OPSC_TENANT_JOIN_DEFINER_ROLE_REQUIRED';
  END IF;
  GRANT USAGE ON SCHEMA public TO opscore_auth_definer;
  GRANT SELECT,INSERT,UPDATE ON public.organization_join_requests TO opscore_auth_definer;
  GRANT SELECT,INSERT ON public.users,public.memberships,public.oidc_identities TO opscore_auth_definer;
  GRANT SELECT ON public.organizations TO opscore_auth_definer;
  REVOKE ALL ON public.organization_join_requests FROM PUBLIC;
  DO $revoke$ DECLARE r text; BEGIN FOREACH r IN ARRAY ARRAY['opscore_app','opscore_runtime','opscore_worker'] LOOP IF EXISTS (SELECT 1 FROM pg_catalog.pg_roles WHERE rolname=r) THEN EXECUTE format('REVOKE ALL ON public.organization_join_requests FROM %I',r); END IF; END LOOP; END $revoke$;
END
$acl$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_create(
  p_id text,p_org_id text,p_provider text,p_email text,p_email_norm text,
  p_subject_hash text,p_issuer_hash text,p_admin_hash text,p_resume_hash text,
  p_created_at text,p_expires_at text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
  IF p_id IS NULL OR length(p_id)>128 OR p_org_id IS NULL OR length(p_org_id)>128
     OR p_provider NOT IN ('google','microsoft','apple','github','email')
     OR p_email IS NULL OR p_email_norm IS NULL OR p_email_norm<>lower(btrim(p_email_norm))
     OR length(p_email_norm)>320 OR p_subject_hash IS NULL OR p_subject_hash !~ '^[a-f0-9]{64} OR p_expires_at<=p_created_at
     OR NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id=p_org_id)
     OR NOT EXISTS (SELECT 1 FROM public.memberships m JOIN public.users u ON u.id=m.user_id
       WHERE m.organization_id=p_org_id AND m.role IN ('owner','admin') AND u.status='active') THEN
    RAISE EXCEPTION 'OPSC_TENANT_JOIN_REQUEST_INVALID';
  END IF;
  INSERT INTO public.organization_join_requests
    (id,organization_id,provider,email,email_norm,subject_hash,issuer_hash,admin_token_hash,
     resume_token_hash,status,created_at,expires_at)
  VALUES (p_id,p_org_id,p_provider,left(p_email,320),p_email_norm,p_subject_hash,p_issuer_hash,
    p_admin_hash,p_resume_hash,'pending',p_created_at,p_expires_at);
  RETURN true;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_admins(p_org_id text)
RETURNS TABLE(email text) LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
  SELECT DISTINCT lower(u.email)::text
  FROM public.memberships m JOIN public.users u ON u.id=m.user_id
  WHERE m.organization_id=p_org_id AND m.role IN ('owner','admin') AND u.status='active'
    AND p_org_id IS NOT NULL
  ORDER BY lower(u.email)::text
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_get(p_hash text,p_kind text)
RETURNS TABLE(id text,organization_id text,provider text,email text,email_norm text,
  subject_hash text,issuer_hash text,status text,created_at text,expires_at text,
  decided_at text,decided_by text,consumed_at text,reason text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
  IF p_hash IS NULL OR length(p_hash)<>64 OR p_kind NOT IN ('admin','resume') THEN RETURN; END IF;
  IF p_kind='admin' THEN
    RETURN QUERY SELECT r.id,r.organization_id,r.provider,r.email,r.email_norm,r.subject_hash,r.issuer_hash,
      r.status,r.created_at,r.expires_at,r.decided_at,r.decided_by,r.consumed_at,r.reason
      FROM public.organization_join_requests r WHERE r.admin_token_hash=p_hash LIMIT 1;
  ELSE
    RETURN QUERY SELECT r.id,r.organization_id,r.provider,r.email,r.email_norm,r.subject_hash,r.issuer_hash,
      r.status,r.created_at,r.expires_at,r.decided_at,r.decided_by,r.consumed_at,r.reason
      FROM public.organization_join_requests r WHERE r.resume_token_hash=p_hash LIMIT 1;
  END IF;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_decide(
  p_hash text,p_status text,p_now text,p_decided_by text,p_reason text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE n integer;
BEGIN
  IF p_hash IS NULL OR length(p_hash)<>64 OR p_status NOT IN ('approved','rejected') THEN RETURN false; END IF;
  UPDATE public.organization_join_requests
    SET status=p_status,decided_at=p_now,decided_by=left(coalesce(p_decided_by,'organization-admin-email'),200),
        reason=left(coalesce(p_reason,''),200)
    WHERE admin_token_hash=p_hash AND status='pending' AND expires_at>p_now;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n=1;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_provision(
  p_id text,p_issuer text,p_subject text,p_email text,p_user_id text,
  p_password_hash text,p_oidc_id text,p_subject_hash text,p_issuer_hash text,p_now text
) RETURNS TABLE(user_id text,organization_id text,role text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE r public.organization_join_requests%ROWTYPE; u public.users%ROWTYPE; linked_user text;
BEGIN
  SELECT * INTO r FROM public.organization_join_requests
    WHERE id=p_id AND status='approved' AND consumed_at IS NULL AND expires_at>p_now
    FOR UPDATE;
  IF NOT FOUND OR lower(btrim(p_email))<>r.email_norm
     OR p_subject_hash IS NULL OR p_issuer_hash IS NULL
     OR p_subject_hash<>r.subject_hash OR p_issuer_hash<>r.issuer_hash
     OR p_issuer IS NULL OR p_subject IS NULL OR p_user_id IS NULL
     OR p_password_hash IS NULL OR left(p_password_hash,7)<>'scrypt$' THEN RETURN; END IF;

  SELECT i.user_id INTO linked_user FROM public.oidc_identities i
    WHERE i.issuer=p_issuer AND i.subject=p_subject LIMIT 1;
  IF linked_user IS NOT NULL THEN
    SELECT * INTO u FROM public.users WHERE id=linked_user;
    IF u.id IS NULL OR u.status<>'active' OR lower(u.email)<>r.email_norm THEN RETURN; END IF;
  ELSE
    SELECT * INTO u FROM public.users WHERE lower(email)=r.email_norm LIMIT 1;
    IF u.id IS NULL THEN
      INSERT INTO public.users(id,email,password_hash,status,created_at)
        VALUES(p_user_id,r.email_norm,p_password_hash,'active',p_now) RETURNING * INTO u;
    ELSIF u.status<>'active' THEN RETURN;
    END IF;
    INSERT INTO public.oidc_identities(id,issuer,subject,user_id,email_at_link,created_at,updated_at)
      VALUES(p_oidc_id,p_issuer,p_subject,u.id,r.email_norm,p_now,p_now);
  END IF;

  INSERT INTO public.memberships(user_id,organization_id,role,created_at)
    VALUES(u.id,r.organization_id,'member',p_now)
    ON CONFLICT(user_id,organization_id) DO NOTHING;
  UPDATE public.organization_join_requests SET status='consumed',consumed_at=p_now
    WHERE id=r.id AND status='approved' AND consumed_at IS NULL;
  RETURN QUERY SELECT u.id,r.organization_id,'member'::text;
END
$fn$;

DO $secure$
DECLARE fn record; r text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure signature FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname LIKE 'opscore_tenant_join_request_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
    EXECUTE format('ALTER FUNCTION %s OWNER TO opscore_auth_definer',fn.signature);
    FOREACH r IN ARRAY ARRAY['opscore_app','opscore_runtime'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO %I',fn.signature,r);
      END IF;
    END LOOP;
  END LOOP;
END
$secure$;

REVOKE CREATE ON SCHEMA public FROM opscore_auth_definer;
COMMIT;

     OR p_issuer_hash IS NULL OR p_issuer_hash !~ '^[a-f0-9]{64} OR p_expires_at<=p_created_at
     OR NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id=p_org_id)
     OR NOT EXISTS (SELECT 1 FROM public.memberships m JOIN public.users u ON u.id=m.user_id
       WHERE m.organization_id=p_org_id AND m.role IN ('owner','admin') AND u.status='active') THEN
    RAISE EXCEPTION 'OPSC_TENANT_JOIN_REQUEST_INVALID';
  END IF;
  INSERT INTO public.organization_join_requests
    (id,organization_id,provider,email,email_norm,subject_hash,issuer_hash,admin_token_hash,
     resume_token_hash,status,created_at,expires_at)
  VALUES (p_id,p_org_id,p_provider,left(p_email,320),p_email_norm,p_subject_hash,p_issuer_hash,
    p_admin_hash,p_resume_hash,'pending',p_created_at,p_expires_at);
  RETURN true;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_admins(p_org_id text)
RETURNS TABLE(email text) LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
  SELECT DISTINCT lower(u.email)::text
  FROM public.memberships m JOIN public.users u ON u.id=m.user_id
  WHERE m.organization_id=p_org_id AND m.role IN ('owner','admin') AND u.status='active'
    AND p_org_id IS NOT NULL
  ORDER BY lower(u.email)::text
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_get(p_hash text,p_kind text)
RETURNS TABLE(id text,organization_id text,provider text,email text,email_norm text,
  subject_hash text,issuer_hash text,status text,created_at text,expires_at text,
  decided_at text,decided_by text,consumed_at text,reason text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
  IF p_hash IS NULL OR length(p_hash)<>64 OR p_kind NOT IN ('admin','resume') THEN RETURN; END IF;
  IF p_kind='admin' THEN
    RETURN QUERY SELECT r.id,r.organization_id,r.provider,r.email,r.email_norm,r.subject_hash,r.issuer_hash,
      r.status,r.created_at,r.expires_at,r.decided_at,r.decided_by,r.consumed_at,r.reason
      FROM public.organization_join_requests r WHERE r.admin_token_hash=p_hash LIMIT 1;
  ELSE
    RETURN QUERY SELECT r.id,r.organization_id,r.provider,r.email,r.email_norm,r.subject_hash,r.issuer_hash,
      r.status,r.created_at,r.expires_at,r.decided_at,r.decided_by,r.consumed_at,r.reason
      FROM public.organization_join_requests r WHERE r.resume_token_hash=p_hash LIMIT 1;
  END IF;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_decide(
  p_hash text,p_status text,p_now text,p_decided_by text,p_reason text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE n integer;
BEGIN
  IF p_hash IS NULL OR length(p_hash)<>64 OR p_status NOT IN ('approved','rejected') THEN RETURN false; END IF;
  UPDATE public.organization_join_requests
    SET status=p_status,decided_at=p_now,decided_by=left(coalesce(p_decided_by,'organization-admin-email'),200),
        reason=left(coalesce(p_reason,''),200)
    WHERE admin_token_hash=p_hash AND status='pending' AND expires_at>p_now;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n=1;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_provision(
  p_id text,p_issuer text,p_subject text,p_email text,p_user_id text,
  p_password_hash text,p_oidc_id text,p_subject_hash text,p_issuer_hash text,p_now text
) RETURNS TABLE(user_id text,organization_id text,role text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE r public.organization_join_requests%ROWTYPE; u public.users%ROWTYPE; linked_user text;
BEGIN
  SELECT * INTO r FROM public.organization_join_requests
    WHERE id=p_id AND status='approved' AND consumed_at IS NULL AND expires_at>p_now
    FOR UPDATE;
  IF NOT FOUND OR lower(btrim(p_email))<>r.email_norm
     OR p_subject_hash<>r.subject_hash OR p_issuer_hash<>r.issuer_hash
     OR p_issuer IS NULL OR p_subject IS NULL OR p_user_id IS NULL
     OR p_password_hash IS NULL OR left(p_password_hash,7)<>'scrypt$' THEN RETURN; END IF;

  SELECT i.user_id INTO linked_user FROM public.oidc_identities i
    WHERE i.issuer=p_issuer AND i.subject=p_subject LIMIT 1;
  IF linked_user IS NOT NULL THEN
    SELECT * INTO u FROM public.users WHERE id=linked_user;
    IF u.id IS NULL OR u.status<>'active' OR lower(u.email)<>r.email_norm THEN RETURN; END IF;
  ELSE
    SELECT * INTO u FROM public.users WHERE lower(email)=r.email_norm LIMIT 1;
    IF u.id IS NULL THEN
      INSERT INTO public.users(id,email,password_hash,status,created_at)
        VALUES(p_user_id,r.email_norm,p_password_hash,'active',p_now) RETURNING * INTO u;
    ELSIF u.status<>'active' THEN RETURN;
    END IF;
    INSERT INTO public.oidc_identities(id,issuer,subject,user_id,email_at_link,created_at,updated_at)
      VALUES(p_oidc_id,p_issuer,p_subject,u.id,r.email_norm,p_now,p_now);
  END IF;

  INSERT INTO public.memberships(user_id,organization_id,role,created_at)
    VALUES(u.id,r.organization_id,'member',p_now)
    ON CONFLICT(user_id,organization_id) DO NOTHING;
  UPDATE public.organization_join_requests SET status='consumed',consumed_at=p_now
    WHERE id=r.id AND status='approved' AND consumed_at IS NULL;
  RETURN QUERY SELECT u.id,r.organization_id,'member'::text;
END
$fn$;

DO $secure$
DECLARE fn record; r text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure signature FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname LIKE 'opscore_tenant_join_request_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
    EXECUTE format('ALTER FUNCTION %s OWNER TO opscore_auth_definer',fn.signature);
    FOREACH r IN ARRAY ARRAY['opscore_app','opscore_runtime'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO %I',fn.signature,r);
      END IF;
    END LOOP;
  END LOOP;
END
$secure$;

REVOKE CREATE ON SCHEMA public FROM opscore_auth_definer;
COMMIT;

     OR p_admin_hash IS NULL OR p_admin_hash !~ '^[a-f0-9]{64} OR p_expires_at<=p_created_at
     OR NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id=p_org_id)
     OR NOT EXISTS (SELECT 1 FROM public.memberships m JOIN public.users u ON u.id=m.user_id
       WHERE m.organization_id=p_org_id AND m.role IN ('owner','admin') AND u.status='active') THEN
    RAISE EXCEPTION 'OPSC_TENANT_JOIN_REQUEST_INVALID';
  END IF;
  INSERT INTO public.organization_join_requests
    (id,organization_id,provider,email,email_norm,subject_hash,issuer_hash,admin_token_hash,
     resume_token_hash,status,created_at,expires_at)
  VALUES (p_id,p_org_id,p_provider,left(p_email,320),p_email_norm,p_subject_hash,p_issuer_hash,
    p_admin_hash,p_resume_hash,'pending',p_created_at,p_expires_at);
  RETURN true;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_admins(p_org_id text)
RETURNS TABLE(email text) LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
  SELECT DISTINCT lower(u.email)::text
  FROM public.memberships m JOIN public.users u ON u.id=m.user_id
  WHERE m.organization_id=p_org_id AND m.role IN ('owner','admin') AND u.status='active'
    AND p_org_id IS NOT NULL
  ORDER BY lower(u.email)::text
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_get(p_hash text,p_kind text)
RETURNS TABLE(id text,organization_id text,provider text,email text,email_norm text,
  subject_hash text,issuer_hash text,status text,created_at text,expires_at text,
  decided_at text,decided_by text,consumed_at text,reason text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
  IF p_hash IS NULL OR length(p_hash)<>64 OR p_kind NOT IN ('admin','resume') THEN RETURN; END IF;
  IF p_kind='admin' THEN
    RETURN QUERY SELECT r.id,r.organization_id,r.provider,r.email,r.email_norm,r.subject_hash,r.issuer_hash,
      r.status,r.created_at,r.expires_at,r.decided_at,r.decided_by,r.consumed_at,r.reason
      FROM public.organization_join_requests r WHERE r.admin_token_hash=p_hash LIMIT 1;
  ELSE
    RETURN QUERY SELECT r.id,r.organization_id,r.provider,r.email,r.email_norm,r.subject_hash,r.issuer_hash,
      r.status,r.created_at,r.expires_at,r.decided_at,r.decided_by,r.consumed_at,r.reason
      FROM public.organization_join_requests r WHERE r.resume_token_hash=p_hash LIMIT 1;
  END IF;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_decide(
  p_hash text,p_status text,p_now text,p_decided_by text,p_reason text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE n integer;
BEGIN
  IF p_hash IS NULL OR length(p_hash)<>64 OR p_status NOT IN ('approved','rejected') THEN RETURN false; END IF;
  UPDATE public.organization_join_requests
    SET status=p_status,decided_at=p_now,decided_by=left(coalesce(p_decided_by,'organization-admin-email'),200),
        reason=left(coalesce(p_reason,''),200)
    WHERE admin_token_hash=p_hash AND status='pending' AND expires_at>p_now;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n=1;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_provision(
  p_id text,p_issuer text,p_subject text,p_email text,p_user_id text,
  p_password_hash text,p_oidc_id text,p_subject_hash text,p_issuer_hash text,p_now text
) RETURNS TABLE(user_id text,organization_id text,role text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE r public.organization_join_requests%ROWTYPE; u public.users%ROWTYPE; linked_user text;
BEGIN
  SELECT * INTO r FROM public.organization_join_requests
    WHERE id=p_id AND status='approved' AND consumed_at IS NULL AND expires_at>p_now
    FOR UPDATE;
  IF NOT FOUND OR lower(btrim(p_email))<>r.email_norm
     OR p_subject_hash<>r.subject_hash OR p_issuer_hash<>r.issuer_hash
     OR p_issuer IS NULL OR p_subject IS NULL OR p_user_id IS NULL
     OR p_password_hash IS NULL OR left(p_password_hash,7)<>'scrypt$' THEN RETURN; END IF;

  SELECT i.user_id INTO linked_user FROM public.oidc_identities i
    WHERE i.issuer=p_issuer AND i.subject=p_subject LIMIT 1;
  IF linked_user IS NOT NULL THEN
    SELECT * INTO u FROM public.users WHERE id=linked_user;
    IF u.id IS NULL OR u.status<>'active' OR lower(u.email)<>r.email_norm THEN RETURN; END IF;
  ELSE
    SELECT * INTO u FROM public.users WHERE lower(email)=r.email_norm LIMIT 1;
    IF u.id IS NULL THEN
      INSERT INTO public.users(id,email,password_hash,status,created_at)
        VALUES(p_user_id,r.email_norm,p_password_hash,'active',p_now) RETURNING * INTO u;
    ELSIF u.status<>'active' THEN RETURN;
    END IF;
    INSERT INTO public.oidc_identities(id,issuer,subject,user_id,email_at_link,created_at,updated_at)
      VALUES(p_oidc_id,p_issuer,p_subject,u.id,r.email_norm,p_now,p_now);
  END IF;

  INSERT INTO public.memberships(user_id,organization_id,role,created_at)
    VALUES(u.id,r.organization_id,'member',p_now)
    ON CONFLICT(user_id,organization_id) DO NOTHING;
  UPDATE public.organization_join_requests SET status='consumed',consumed_at=p_now
    WHERE id=r.id AND status='approved' AND consumed_at IS NULL;
  RETURN QUERY SELECT u.id,r.organization_id,'member'::text;
END
$fn$;

DO $secure$
DECLARE fn record; r text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure signature FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname LIKE 'opscore_tenant_join_request_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
    EXECUTE format('ALTER FUNCTION %s OWNER TO opscore_auth_definer',fn.signature);
    FOREACH r IN ARRAY ARRAY['opscore_app','opscore_runtime'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO %I',fn.signature,r);
      END IF;
    END LOOP;
  END LOOP;
END
$secure$;

REVOKE CREATE ON SCHEMA public FROM opscore_auth_definer;
COMMIT;

     OR p_resume_hash IS NULL OR p_resume_hash !~ '^[a-f0-9]{64} OR p_expires_at<=p_created_at
     OR NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id=p_org_id)
     OR NOT EXISTS (SELECT 1 FROM public.memberships m JOIN public.users u ON u.id=m.user_id
       WHERE m.organization_id=p_org_id AND m.role IN ('owner','admin') AND u.status='active') THEN
    RAISE EXCEPTION 'OPSC_TENANT_JOIN_REQUEST_INVALID';
  END IF;
  INSERT INTO public.organization_join_requests
    (id,organization_id,provider,email,email_norm,subject_hash,issuer_hash,admin_token_hash,
     resume_token_hash,status,created_at,expires_at)
  VALUES (p_id,p_org_id,p_provider,left(p_email,320),p_email_norm,p_subject_hash,p_issuer_hash,
    p_admin_hash,p_resume_hash,'pending',p_created_at,p_expires_at);
  RETURN true;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_admins(p_org_id text)
RETURNS TABLE(email text) LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
  SELECT DISTINCT lower(u.email)::text
  FROM public.memberships m JOIN public.users u ON u.id=m.user_id
  WHERE m.organization_id=p_org_id AND m.role IN ('owner','admin') AND u.status='active'
    AND p_org_id IS NOT NULL
  ORDER BY lower(u.email)::text
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_get(p_hash text,p_kind text)
RETURNS TABLE(id text,organization_id text,provider text,email text,email_norm text,
  subject_hash text,issuer_hash text,status text,created_at text,expires_at text,
  decided_at text,decided_by text,consumed_at text,reason text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
  IF p_hash IS NULL OR length(p_hash)<>64 OR p_kind NOT IN ('admin','resume') THEN RETURN; END IF;
  IF p_kind='admin' THEN
    RETURN QUERY SELECT r.id,r.organization_id,r.provider,r.email,r.email_norm,r.subject_hash,r.issuer_hash,
      r.status,r.created_at,r.expires_at,r.decided_at,r.decided_by,r.consumed_at,r.reason
      FROM public.organization_join_requests r WHERE r.admin_token_hash=p_hash LIMIT 1;
  ELSE
    RETURN QUERY SELECT r.id,r.organization_id,r.provider,r.email,r.email_norm,r.subject_hash,r.issuer_hash,
      r.status,r.created_at,r.expires_at,r.decided_at,r.decided_by,r.consumed_at,r.reason
      FROM public.organization_join_requests r WHERE r.resume_token_hash=p_hash LIMIT 1;
  END IF;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_decide(
  p_hash text,p_status text,p_now text,p_decided_by text,p_reason text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE n integer;
BEGIN
  IF p_hash IS NULL OR length(p_hash)<>64 OR p_status NOT IN ('approved','rejected') THEN RETURN false; END IF;
  UPDATE public.organization_join_requests
    SET status=p_status,decided_at=p_now,decided_by=left(coalesce(p_decided_by,'organization-admin-email'),200),
        reason=left(coalesce(p_reason,''),200)
    WHERE admin_token_hash=p_hash AND status='pending' AND expires_at>p_now;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n=1;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_provision(
  p_id text,p_issuer text,p_subject text,p_email text,p_user_id text,
  p_password_hash text,p_oidc_id text,p_subject_hash text,p_issuer_hash text,p_now text
) RETURNS TABLE(user_id text,organization_id text,role text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE r public.organization_join_requests%ROWTYPE; u public.users%ROWTYPE; linked_user text;
BEGIN
  SELECT * INTO r FROM public.organization_join_requests
    WHERE id=p_id AND status='approved' AND consumed_at IS NULL AND expires_at>p_now
    FOR UPDATE;
  IF NOT FOUND OR lower(btrim(p_email))<>r.email_norm
     OR p_subject_hash<>r.subject_hash OR p_issuer_hash<>r.issuer_hash
     OR p_issuer IS NULL OR p_subject IS NULL OR p_user_id IS NULL
     OR p_password_hash IS NULL OR left(p_password_hash,7)<>'scrypt$' THEN RETURN; END IF;

  SELECT i.user_id INTO linked_user FROM public.oidc_identities i
    WHERE i.issuer=p_issuer AND i.subject=p_subject LIMIT 1;
  IF linked_user IS NOT NULL THEN
    SELECT * INTO u FROM public.users WHERE id=linked_user;
    IF u.id IS NULL OR u.status<>'active' OR lower(u.email)<>r.email_norm THEN RETURN; END IF;
  ELSE
    SELECT * INTO u FROM public.users WHERE lower(email)=r.email_norm LIMIT 1;
    IF u.id IS NULL THEN
      INSERT INTO public.users(id,email,password_hash,status,created_at)
        VALUES(p_user_id,r.email_norm,p_password_hash,'active',p_now) RETURNING * INTO u;
    ELSIF u.status<>'active' THEN RETURN;
    END IF;
    INSERT INTO public.oidc_identities(id,issuer,subject,user_id,email_at_link,created_at,updated_at)
      VALUES(p_oidc_id,p_issuer,p_subject,u.id,r.email_norm,p_now,p_now);
  END IF;

  INSERT INTO public.memberships(user_id,organization_id,role,created_at)
    VALUES(u.id,r.organization_id,'member',p_now)
    ON CONFLICT(user_id,organization_id) DO NOTHING;
  UPDATE public.organization_join_requests SET status='consumed',consumed_at=p_now
    WHERE id=r.id AND status='approved' AND consumed_at IS NULL;
  RETURN QUERY SELECT u.id,r.organization_id,'member'::text;
END
$fn$;

DO $secure$
DECLARE fn record; r text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure signature FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname LIKE 'opscore_tenant_join_request_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
    EXECUTE format('ALTER FUNCTION %s OWNER TO opscore_auth_definer',fn.signature);
    FOREACH r IN ARRAY ARRAY['opscore_app','opscore_runtime'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO %I',fn.signature,r);
      END IF;
    END LOOP;
  END LOOP;
END
$secure$;

REVOKE CREATE ON SCHEMA public FROM opscore_auth_definer;
COMMIT;
 OR p_expires_at<=p_created_at
     OR NOT EXISTS (SELECT 1 FROM public.organizations o WHERE o.id=p_org_id)
     OR NOT EXISTS (SELECT 1 FROM public.memberships m JOIN public.users u ON u.id=m.user_id
       WHERE m.organization_id=p_org_id AND m.role IN ('owner','admin') AND u.status='active') THEN
    RAISE EXCEPTION 'OPSC_TENANT_JOIN_REQUEST_INVALID';
  END IF;
  INSERT INTO public.organization_join_requests
    (id,organization_id,provider,email,email_norm,subject_hash,issuer_hash,admin_token_hash,
     resume_token_hash,status,created_at,expires_at)
  VALUES (p_id,p_org_id,p_provider,left(p_email,320),p_email_norm,p_subject_hash,p_issuer_hash,
    p_admin_hash,p_resume_hash,'pending',p_created_at,p_expires_at);
  RETURN true;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_admins(p_org_id text)
RETURNS TABLE(email text) LANGUAGE sql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
  SELECT DISTINCT lower(u.email)::text
  FROM public.memberships m JOIN public.users u ON u.id=m.user_id
  WHERE m.organization_id=p_org_id AND m.role IN ('owner','admin') AND u.status='active'
    AND p_org_id IS NOT NULL
  ORDER BY lower(u.email)::text
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_get(p_hash text,p_kind text)
RETURNS TABLE(id text,organization_id text,provider text,email text,email_norm text,
  subject_hash text,issuer_hash text,status text,created_at text,expires_at text,
  decided_at text,decided_by text,consumed_at text,reason text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
  IF p_hash IS NULL OR length(p_hash)<>64 OR p_kind NOT IN ('admin','resume') THEN RETURN; END IF;
  IF p_kind='admin' THEN
    RETURN QUERY SELECT r.id,r.organization_id,r.provider,r.email,r.email_norm,r.subject_hash,r.issuer_hash,
      r.status,r.created_at,r.expires_at,r.decided_at,r.decided_by,r.consumed_at,r.reason
      FROM public.organization_join_requests r WHERE r.admin_token_hash=p_hash LIMIT 1;
  ELSE
    RETURN QUERY SELECT r.id,r.organization_id,r.provider,r.email,r.email_norm,r.subject_hash,r.issuer_hash,
      r.status,r.created_at,r.expires_at,r.decided_at,r.decided_by,r.consumed_at,r.reason
      FROM public.organization_join_requests r WHERE r.resume_token_hash=p_hash LIMIT 1;
  END IF;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_decide(
  p_hash text,p_status text,p_now text,p_decided_by text,p_reason text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE n integer;
BEGIN
  IF p_hash IS NULL OR length(p_hash)<>64 OR p_status NOT IN ('approved','rejected') THEN RETURN false; END IF;
  UPDATE public.organization_join_requests
    SET status=p_status,decided_at=p_now,decided_by=left(coalesce(p_decided_by,'organization-admin-email'),200),
        reason=left(coalesce(p_reason,''),200)
    WHERE admin_token_hash=p_hash AND status='pending' AND expires_at>p_now;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n=1;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_tenant_join_request_provision(
  p_id text,p_issuer text,p_subject text,p_email text,p_user_id text,
  p_password_hash text,p_oidc_id text,p_subject_hash text,p_issuer_hash text,p_now text
) RETURNS TABLE(user_id text,organization_id text,role text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE r public.organization_join_requests%ROWTYPE; u public.users%ROWTYPE; linked_user text;
BEGIN
  SELECT * INTO r FROM public.organization_join_requests
    WHERE id=p_id AND status='approved' AND consumed_at IS NULL AND expires_at>p_now
    FOR UPDATE;
  IF NOT FOUND OR lower(btrim(p_email))<>r.email_norm
     OR p_subject_hash<>r.subject_hash OR p_issuer_hash<>r.issuer_hash
     OR p_issuer IS NULL OR p_subject IS NULL OR p_user_id IS NULL
     OR p_password_hash IS NULL OR left(p_password_hash,7)<>'scrypt$' THEN RETURN; END IF;

  SELECT i.user_id INTO linked_user FROM public.oidc_identities i
    WHERE i.issuer=p_issuer AND i.subject=p_subject LIMIT 1;
  IF linked_user IS NOT NULL THEN
    SELECT * INTO u FROM public.users WHERE id=linked_user;
    IF u.id IS NULL OR u.status<>'active' OR lower(u.email)<>r.email_norm THEN RETURN; END IF;
  ELSE
    SELECT * INTO u FROM public.users WHERE lower(email)=r.email_norm LIMIT 1;
    IF u.id IS NULL THEN
      INSERT INTO public.users(id,email,password_hash,status,created_at)
        VALUES(p_user_id,r.email_norm,p_password_hash,'active',p_now) RETURNING * INTO u;
    ELSIF u.status<>'active' THEN RETURN;
    END IF;
    INSERT INTO public.oidc_identities(id,issuer,subject,user_id,email_at_link,created_at,updated_at)
      VALUES(p_oidc_id,p_issuer,p_subject,u.id,r.email_norm,p_now,p_now);
  END IF;

  INSERT INTO public.memberships(user_id,organization_id,role,created_at)
    VALUES(u.id,r.organization_id,'member',p_now)
    ON CONFLICT(user_id,organization_id) DO NOTHING;
  UPDATE public.organization_join_requests SET status='consumed',consumed_at=p_now
    WHERE id=r.id AND status='approved' AND consumed_at IS NULL;
  RETURN QUERY SELECT u.id,r.organization_id,'member'::text;
END
$fn$;

DO $secure$
DECLARE fn record; r text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure signature FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname LIKE 'opscore_tenant_join_request_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
    EXECUTE format('ALTER FUNCTION %s OWNER TO opscore_auth_definer',fn.signature);
    FOREACH r IN ARRAY ARRAY['opscore_app','opscore_runtime'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO %I',fn.signature,r);
      END IF;
    END LOOP;
  END LOOP;
END
$secure$;

REVOKE CREATE ON SCHEMA public FROM opscore_auth_definer;
COMMIT;
