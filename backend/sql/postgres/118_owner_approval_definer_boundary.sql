-- 118: isolate owner-login approval control-plane storage behind narrow definer routines.
-- Runtime roles receive function EXECUTE only; the table itself is not directly reachable.
DO $migration$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='opscore_auth_definer' AND rolbypassrls AND NOT rolcanlogin) THEN
    RAISE EXCEPTION 'OPSC_OWNER_APPROVAL_DEFINER_ROLE_REQUIRED';
  END IF;
  IF to_regclass('public.login_approval_requests') IS NULL THEN
    RAISE EXCEPTION 'OPSC_OWNER_APPROVAL_TABLE_REQUIRED';
  END IF;
END
$migration$;

GRANT USAGE, CREATE ON SCHEMA public TO opscore_auth_definer;
GRANT SELECT, INSERT, UPDATE ON public.login_approval_requests TO opscore_auth_definer;
REVOKE ALL ON public.login_approval_requests FROM PUBLIC;
DO $acl$
DECLARE r text;
BEGIN
  FOREACH r IN ARRAY ARRAY['opscore_app','opscore_runtime','opscore_worker'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('REVOKE ALL ON public.login_approval_requests FROM %I', r);
    END IF;
  END LOOP;
END
$acl$;

CREATE OR REPLACE FUNCTION public.opscore_owner_approval_create(
  p_id text,p_provider text,p_origin text,p_email text,p_email_norm text,
  p_subject_hash text,p_issuer_hash text,p_token_hash text,p_resume_hash text,
  p_status text,p_attempt_count integer,p_created_at text,p_expires_at text,p_reason text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
  IF p_id IS NULL OR p_provider NOT IN ('google','microsoft','apple','github')
     OR p_origin NOT IN ('web','mobile') OR p_status <> 'pending'
     OR p_token_hash IS NULL OR p_resume_hash IS NULL
     OR p_expires_at <= p_created_at OR p_attempt_count <> 0 THEN
    RAISE EXCEPTION 'OPSC_OWNER_APPROVAL_CREATE_INVALID';
  END IF;
  INSERT INTO public.login_approval_requests
    (id,provider,origin,email,email_norm,subject_hash,issuer_hash,token_hash,resume_token_hash,
     status,attempt_count,created_at,expires_at,reason)
  VALUES (p_id,p_provider,p_origin,p_email,p_email_norm,p_subject_hash,p_issuer_hash,p_token_hash,
          p_resume_hash,p_status,p_attempt_count,p_created_at,p_expires_at,left(coalesce(p_reason,''),200));
  RETURN true;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_owner_approval_get(p_hash text,p_kind text)
RETURNS TABLE(
  id text,provider text,origin text,email text,email_norm text,subject_hash text,issuer_hash text,
  status text,attempt_count integer,created_at text,expires_at text,decided_at text,decided_by text,
  consumed_at text,consumed_session_hash text,reason text
) LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
BEGIN
  IF p_hash IS NULL OR length(p_hash) <> 64 OR p_kind NOT IN ('owner','resume') THEN RETURN; END IF;
  IF p_kind='owner' THEN
    RETURN QUERY SELECT a.id,a.provider,a.origin,a.email,a.email_norm,a.subject_hash,a.issuer_hash,
      a.status,a.attempt_count,a.created_at,a.expires_at,a.decided_at,a.decided_by,
      a.consumed_at,a.consumed_session_hash,a.reason
      FROM public.login_approval_requests a WHERE a.token_hash=p_hash LIMIT 1;
  ELSE
    RETURN QUERY SELECT a.id,a.provider,a.origin,a.email,a.email_norm,a.subject_hash,a.issuer_hash,
      a.status,a.attempt_count,a.created_at,a.expires_at,a.decided_at,a.decided_by,
      a.consumed_at,a.consumed_session_hash,a.reason
      FROM public.login_approval_requests a WHERE a.resume_token_hash=p_hash LIMIT 1;
  END IF;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_owner_approval_expire(p_id text,p_now text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE current_status text;
BEGIN
  UPDATE public.login_approval_requests SET status='expired'
   WHERE id=p_id AND status='pending' AND expires_at<=p_now;
  SELECT a.status INTO current_status FROM public.login_approval_requests a WHERE a.id=p_id;
  RETURN current_status;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_owner_approval_decide(
  p_token_hash text,p_status text,p_decided_at text,p_decided_by text,p_reason text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE n integer;
BEGIN
  IF p_status NOT IN ('approved','rejected') OR p_token_hash IS NULL OR length(p_token_hash)<>64 THEN
    RAISE EXCEPTION 'OPSC_OWNER_APPROVAL_DECISION_INVALID';
  END IF;
  UPDATE public.login_approval_requests
     SET status=p_status,decided_at=p_decided_at,decided_by=left(coalesce(p_decided_by,'owner'),200),
         reason=left(coalesce(p_reason,''),200)
   WHERE token_hash=p_token_hash AND status='pending' AND decided_at IS NULL AND expires_at>p_decided_at;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n=1;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_owner_approval_consume(
  p_id text,p_subject_hash text,p_issuer_hash text,p_email_norm text,p_now text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE n integer;
BEGIN
  UPDATE public.login_approval_requests
     SET status='consumed',consumed_at=p_now
   WHERE id=p_id AND status='approved' AND consumed_at IS NULL
     AND subject_hash=p_subject_hash AND issuer_hash=p_issuer_hash AND email_norm=p_email_norm
     AND expires_at>p_now;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n=1;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_owner_approval_fingerprint(p_id text,p_hash text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE n integer;
BEGIN
  UPDATE public.login_approval_requests SET consumed_session_hash=p_hash
   WHERE id=p_id AND status='consumed' AND consumed_at IS NOT NULL;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n=1;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_owner_approval_restore(p_id text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE n integer;
BEGIN
  UPDATE public.login_approval_requests
     SET status='approved',consumed_at=NULL,consumed_session_hash=NULL
   WHERE id=p_id AND status='consumed' AND consumed_at IS NOT NULL;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n=1;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_owner_approval_expire_sweep(p_now text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER
SET search_path=pg_catalog,public,pg_temp AS $fn$
DECLARE n integer;
BEGIN
  UPDATE public.login_approval_requests SET status='expired'
   WHERE status='pending' AND expires_at<=p_now;
  GET DIAGNOSTICS n=ROW_COUNT;
  RETURN n;
END
$fn$;

DO $secure$
DECLARE fn record; r text;
BEGIN
  FOR fn IN SELECT p.oid::regprocedure signature FROM pg_proc p
    JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname LIKE 'opscore_owner_approval_%'
  LOOP
    EXECUTE format('REVOKE ALL ON FUNCTION %s FROM PUBLIC',fn.signature);
    EXECUTE format('ALTER FUNCTION %s OWNER TO opscore_auth_definer',fn.signature);
    FOREACH r IN ARRAY ARRAY['opscore_app','opscore_runtime'] LOOP
      IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN
        EXECUTE format('GRANT EXECUTE ON FUNCTION %s TO %I',fn.signature,r);
      END IF;
    END LOOP;
  END LOOP;
  REVOKE CREATE ON SCHEMA public FROM opscore_auth_definer;
END
$secure$;
