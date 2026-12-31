-- 129: Newsletter consent (double opt-in), suppression list and outbound send queue.
-- Platform-scoped tables (no tenant rows). Rights denied to PUBLIC; runtime reaches the
-- rows only through owner-bound SECURITY DEFINER functions with a pinned search_path.
CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  email TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('pending','confirmed','unsubscribed','bounced','complained')),
  consent_source TEXT NOT NULL DEFAULT 'web_form',
  confirm_token_hash TEXT CHECK (confirm_token_hash IS NULL OR char_length(confirm_token_hash) = 64),
  confirm_expires_at TEXT,
  unsubscribe_token_hash TEXT NOT NULL CHECK (char_length(unsubscribe_token_hash) = 64),
  request_ip_hash TEXT,
  created_at TEXT NOT NULL,
  status_changed_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS public.newsletter_suppressions (
  email TEXT PRIMARY KEY,
  reason TEXT NOT NULL CHECK (reason IN ('unsubscribed','bounced','complained','manual')),
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS public.newsletter_send_queue (
  id BIGSERIAL PRIMARY KEY,
  email TEXT NOT NULL REFERENCES public.newsletter_subscribers(email) ON DELETE CASCADE,
  campaign_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed','suppressed')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  last_error TEXT,
  created_at TEXT NOT NULL,
  sent_at TEXT,
  UNIQUE (campaign_id, email)
);
CREATE INDEX IF NOT EXISTS idx_newsletter_queue_pending ON public.newsletter_send_queue(status, id);
CREATE INDEX IF NOT EXISTS idx_newsletter_subscribers_status ON public.newsletter_subscribers(status);

REVOKE ALL ON TABLE public.newsletter_subscribers FROM PUBLIC;
REVOKE ALL ON TABLE public.newsletter_suppressions FROM PUBLIC;
REVOKE ALL ON TABLE public.newsletter_send_queue FROM PUBLIC;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers FORCE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_suppressions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_suppressions FORCE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_send_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_send_queue FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.opscore_newsletter_signup(
  p_email text, p_token_hash text, p_expires_at text, p_unsubscribe_hash text,
  p_ip_hash text, p_source text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
DECLARE v_status text;
        v_now text := to_char((now() AT TIME ZONE 'utc'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
BEGIN
  IF p_email IS NULL OR p_email <> lower(p_email) OR char_length(p_email) < 5 OR char_length(p_email) > 320 THEN
    RETURN 'email_invalid';
  END IF;
  IF p_token_hash IS NULL OR char_length(p_token_hash) <> 64 THEN RETURN 'token_invalid'; END IF;
  IF p_unsubscribe_hash IS NULL OR char_length(p_unsubscribe_hash) <> 64 THEN RETURN 'token_invalid'; END IF;
  IF EXISTS (SELECT 1 FROM public.newsletter_suppressions WHERE email = p_email) THEN RETURN 'suppressed'; END IF;
  SELECT status INTO v_status FROM public.newsletter_subscribers WHERE email = p_email;
  IF v_status = 'confirmed' THEN RETURN 'already_confirmed'; END IF;
  IF v_status IS NOT NULL AND v_status <> 'pending' THEN RETURN 'blocked_status'; END IF;
  INSERT INTO public.newsletter_subscribers(email,status,consent_source,confirm_token_hash,
      confirm_expires_at,unsubscribe_token_hash,request_ip_hash,created_at,status_changed_at)
  VALUES (p_email,'pending',COALESCE(p_source,'web_form'),p_token_hash,p_expires_at,
      p_unsubscribe_hash,p_ip_hash,v_now,v_now)
  ON CONFLICT (email) DO UPDATE
    SET confirm_token_hash = EXCLUDED.confirm_token_hash,
        confirm_expires_at = EXCLUDED.confirm_expires_at,
        unsubscribe_token_hash = EXCLUDED.unsubscribe_token_hash,
        consent_source = EXCLUDED.consent_source,
        status_changed_at = EXCLUDED.status_changed_at
    WHERE public.newsletter_subscribers.status = 'pending';
  RETURN 'pending';
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_newsletter_confirm(p_token_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
DECLARE v_row public.newsletter_subscribers%ROWTYPE;
        v_now text := to_char((now() AT TIME ZONE 'utc'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
BEGIN
  IF p_token_hash IS NULL OR char_length(p_token_hash) <> 64 THEN RETURN 'token_invalid'; END IF;
  SELECT * INTO v_row FROM public.newsletter_subscribers WHERE confirm_token_hash = p_token_hash;
  IF NOT FOUND THEN RETURN 'token_not_found'; END IF;
  IF v_row.status = 'confirmed' THEN RETURN 'already_confirmed'; END IF;
  IF v_row.status <> 'pending' THEN RETURN 'blocked_status'; END IF;
  IF v_row.confirm_expires_at IS NULL OR v_row.confirm_expires_at <= v_now THEN RETURN 'expired'; END IF;
  UPDATE public.newsletter_subscribers
     SET status = 'confirmed', confirm_token_hash = NULL, confirm_expires_at = NULL,
         status_changed_at = v_now
   WHERE email = v_row.email;
  RETURN 'confirmed';
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_newsletter_unsubscribe(p_unsubscribe_hash text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
DECLARE v_email text;
        v_now text := to_char((now() AT TIME ZONE 'utc'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
BEGIN
  IF p_unsubscribe_hash IS NULL OR char_length(p_unsubscribe_hash) <> 64 THEN RETURN 'token_invalid'; END IF;
  SELECT email INTO v_email FROM public.newsletter_subscribers WHERE unsubscribe_token_hash = p_unsubscribe_hash;
  IF NOT FOUND THEN RETURN 'token_not_found'; END IF;
  UPDATE public.newsletter_subscribers SET status = 'unsubscribed', status_changed_at = v_now WHERE email = v_email;
  INSERT INTO public.newsletter_suppressions(email, reason, created_at)
  VALUES (v_email, 'unsubscribed', v_now) ON CONFLICT (email) DO NOTHING;
  RETURN 'unsubscribed';
END
$fn$;

REVOKE ALL ON FUNCTION public.opscore_newsletter_signup(text,text,text,text,text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.opscore_newsletter_confirm(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.opscore_newsletter_unsubscribe(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_signup(text,text,text,text,text,text) TO opscore_runtime;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_confirm(text) TO opscore_runtime;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_unsubscribe(text) TO opscore_runtime;

DO $verify$
DECLARE t text; forced boolean; pol integer; definer_ok boolean;
BEGIN
  FOREACH t IN ARRAY ARRAY['newsletter_subscribers','newsletter_suppressions','newsletter_send_queue'] LOOP
    SELECT relforcerowsecurity INTO forced FROM pg_catalog.pg_class WHERE oid = ('public.'||t)::regclass;
    SELECT count(*) INTO pol FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename=t;
    IF forced IS DISTINCT FROM true OR pol <> 0 THEN
      RAISE EXCEPTION 'NEWSLETTER_RLS_CONTRACT_FAILED:%', t;
    END IF;
  END LOOP;
  SELECT bool_and(p.prosecdef) INTO definer_ok
    FROM pg_catalog.pg_proc p
    JOIN pg_catalog.pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.proname IN ('opscore_newsletter_signup','opscore_newsletter_confirm','opscore_newsletter_unsubscribe');
  IF definer_ok IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'NEWSLETTER_DEFINER_CONTRACT_FAILED';
  END IF;
END
$verify$;
