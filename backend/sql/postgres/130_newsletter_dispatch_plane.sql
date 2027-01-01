-- 130: Newsletter dispatch plane (campaign registry, queue claim/mark, signed-email unsubscribe).
-- Same model as 129: platform-scoped, FORCE RLS, PUBLIC denied, owner-bound SECURITY DEFINER
-- helpers with a pinned search_path. No permissive policy exists on any of these tables.

CREATE TABLE IF NOT EXISTS public.newsletter_campaigns (
  id TEXT PRIMARY KEY,
  subject TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  content_revision TEXT NOT NULL DEFAULT '',
  approval_status TEXT NOT NULL DEFAULT 'pending' CHECK (approval_status IN ('pending','approved','rejected')),
  approved_by TEXT,
  approved_at TEXT,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','queued','sending','sent','paused')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

ALTER TABLE public.newsletter_send_queue ADD COLUMN IF NOT EXISTS locked_at TEXT;
ALTER TABLE public.newsletter_send_queue ADD COLUMN IF NOT EXISTS provider_message_id TEXT;
ALTER TABLE public.newsletter_send_queue ADD COLUMN IF NOT EXISTS locked_by TEXT;

-- Cover the queue-to-subscriber email foreign key for delete/update checks and joins.
CREATE INDEX IF NOT EXISTS newsletter_send_queue_email_idx
  ON public.newsletter_send_queue (email);
ALTER TABLE public.newsletter_send_queue ADD COLUMN IF NOT EXISTS lease_token TEXT;
ALTER TABLE public.newsletter_send_queue ADD COLUMN IF NOT EXISTS available_at TEXT;

REVOKE ALL ON TABLE public.newsletter_campaigns FROM PUBLIC;
ALTER TABLE public.newsletter_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_campaigns FORCE ROW LEVEL SECURITY;

-- Runtime-safe campaign read: the worker never receives direct table SELECT rights.
CREATE OR REPLACE FUNCTION public.opscore_newsletter_worker_preflight(p_campaign_id text)
RETURNS TABLE(subject text, body text, content_revision text, status text, approval_status text, queued_count integer)
LANGUAGE sql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
  SELECT c.subject, c.body, c.content_revision, c.status, c.approval_status,
         count(q.id)::integer AS queued_count
    FROM public.newsletter_campaigns c
    LEFT JOIN public.newsletter_send_queue q
      ON q.campaign_id = c.id AND q.status = 'queued'
   WHERE c.id = p_campaign_id
   GROUP BY c.id, c.subject, c.body, c.content_revision, c.status, c.approval_status
$fn$;

REVOKE ALL ON FUNCTION public.opscore_newsletter_worker_preflight(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_worker_preflight(text) TO opscore_runtime;

-- Claim up to p_limit queued rows for one worker, skipping rows locked in the last 10 minutes.
-- Rows whose subscriber is no longer confirmed/sendable are closed as 'suppressed' and skipped.
CREATE OR REPLACE FUNCTION public.opscore_newsletter_claim(
  p_campaign_id text, p_limit integer, p_worker text
) RETURNS TABLE(campaign_id text, email text, attempts integer, lease_token text)
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
DECLARE v_now text := to_char((now() AT TIME ZONE 'utc'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
BEGIN
  IF p_campaign_id IS NULL OR btrim(p_campaign_id) = '' THEN
    RAISE EXCEPTION 'NEWSLETTER_CAMPAIGN_REQUIRED';
  END IF;
  IF p_limit IS NULL OR p_limit < 1 OR p_limit > 5000 THEN
    RAISE EXCEPTION 'NEWSLETTER_CLAIM_LIMIT_INVALID';
  END IF;
  -- Close rows that lost consent between enqueue and send.
  UPDATE public.newsletter_send_queue q
     SET status = 'suppressed', last_error = 'CONSENT_NO_LONGER_VALID'
    FROM public.newsletter_subscribers s
   WHERE s.email = q.email
     AND q.status = 'queued'
     AND q.campaign_id = p_campaign_id
     AND (s.status <> 'confirmed'
          OR EXISTS (SELECT 1 FROM public.newsletter_suppressions x WHERE x.email = s.email));
  RETURN QUERY
  WITH picked AS (
    SELECT q.id
      FROM public.newsletter_send_queue q
     WHERE q.status = 'queued'
       AND q.campaign_id = p_campaign_id
       AND (q.available_at IS NULL OR q.available_at <= v_now)
       AND (q.locked_at IS NULL OR q.locked_at < to_char((now() AT TIME ZONE 'utc') - interval '10 minutes', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))
       AND EXISTS (SELECT 1 FROM public.newsletter_campaigns c WHERE c.id = q.campaign_id AND c.status = 'queued' AND c.approval_status = 'approved')
     ORDER BY q.id
     FOR UPDATE SKIP LOCKED
     LIMIT p_limit
  )
  UPDATE public.newsletter_send_queue q
     SET locked_at = v_now, locked_by = COALESCE(p_worker, 'worker'),
         lease_token = md5(random()::text || clock_timestamp()::text || q.id::text), attempts = q.attempts
    FROM picked
   WHERE q.id = picked.id
   RETURNING q.campaign_id, q.email, q.attempts, q.lease_token;
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_newsletter_mark_sent(
  p_campaign text, p_email text, p_message_id text, p_worker text, p_lease_token text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
DECLARE v_now text := to_char((now() AT TIME ZONE 'utc'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
BEGIN
  UPDATE public.newsletter_send_queue
     SET status = 'sent', sent_at = v_now, provider_message_id = p_message_id,
         last_error = NULL, locked_at = NULL, locked_by = NULL, lease_token = NULL, available_at = NULL
   WHERE campaign_id = p_campaign AND email = p_email AND status = 'queued'
     AND locked_by = p_worker AND lease_token = p_lease_token;
  IF NOT FOUND THEN RETURN 'not_claimed'; END IF;
  RETURN 'sent';
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_newsletter_mark_failed(
  p_campaign text, p_email text, p_error text, p_final boolean, p_retry_at text, p_worker text, p_lease_token text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
BEGIN
  UPDATE public.newsletter_send_queue
     SET attempts = attempts + 1,
         last_error = left(COALESCE(p_error, 'UNKNOWN'), 500),
         status = CASE WHEN p_final OR attempts + 1 >= 5 THEN 'failed' ELSE 'queued' END,
         available_at = CASE WHEN p_final OR attempts + 1 >= 5 THEN NULL ELSE p_retry_at END,
         locked_at = NULL, locked_by = NULL, lease_token = NULL
   WHERE campaign_id = p_campaign AND email = p_email AND status = 'queued'
     AND locked_by = p_worker AND lease_token = p_lease_token;
  IF NOT FOUND THEN RETURN 'not_claimed'; END IF;
  RETURN 'recorded';
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_newsletter_suppress(
  p_email text, p_reason text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
DECLARE v_now text := to_char((now() AT TIME ZONE 'utc'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
        v_status text := CASE WHEN p_reason = 'complained' THEN 'complained' ELSE 'bounced' END;
BEGIN
  IF p_reason NOT IN ('bounced','complained','manual','unsubscribed') THEN
    RAISE EXCEPTION 'NEWSLETTER_SUPPRESS_REASON_INVALID';
  END IF;
  INSERT INTO public.newsletter_suppressions(email, reason, created_at)
  VALUES (lower(p_email), p_reason, v_now) ON CONFLICT (email) DO NOTHING;
  UPDATE public.newsletter_subscribers
     SET status = CASE WHEN p_reason = 'unsubscribed' THEN 'unsubscribed' ELSE v_status END,
         status_changed_at = v_now
   WHERE email = lower(p_email);
  UPDATE public.newsletter_send_queue
     SET status = 'suppressed', last_error = 'SUPPRESSED_' || upper(p_reason),
         locked_at = NULL, locked_by = NULL
   WHERE email = lower(p_email) AND status = 'queued';
  RETURN 'suppressed';
END
$fn$;

CREATE TABLE IF NOT EXISTS public.newsletter_provider_events (
  provider TEXT NOT NULL,
  event_id TEXT NOT NULL,
  event_type TEXT NOT NULL,
  email TEXT NOT NULL,
  received_at TEXT NOT NULL,
  PRIMARY KEY (provider, event_id, email)
);
REVOKE ALL ON TABLE public.newsletter_provider_events FROM PUBLIC;
ALTER TABLE public.newsletter_provider_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_provider_events FORCE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.opscore_newsletter_process_provider_event(
  p_provider text, p_event_id text, p_event_type text, p_email text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
DECLARE
  v_provider text := lower(COALESCE(p_provider, ''));
  v_event_id text := COALESCE(p_event_id, '');
  v_event_type text := lower(COALESCE(p_event_type, ''));
  v_email text := lower(btrim(COALESCE(p_email, '')));
  v_reason text;
  v_inserted integer;
  v_now text := to_char((now() AT TIME ZONE 'utc'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
BEGIN
  IF v_provider <> 'resend' OR char_length(v_event_id) < 1 OR char_length(v_event_id) > 255 THEN
    RAISE EXCEPTION 'NEWSLETTER_PROVIDER_EVENT_INVALID';
  END IF;
  IF v_event_type NOT IN ('bounced', 'complained') OR char_length(v_email) < 5 OR char_length(v_email) > 320 OR position('@' in v_email) < 2 THEN
    RAISE EXCEPTION 'NEWSLETTER_PROVIDER_EVENT_PAYLOAD_INVALID';
  END IF;
  v_reason := v_event_type;
  INSERT INTO public.newsletter_provider_events(provider, event_id, event_type, email, received_at)
  VALUES (v_provider, v_event_id, v_event_type, v_email, v_now)
  ON CONFLICT (provider, event_id, email) DO NOTHING;
  GET DIAGNOSTICS v_inserted = ROW_COUNT;
  IF v_inserted = 0 THEN RETURN 'duplicate'; END IF;
  PERFORM public.opscore_newsletter_suppress(v_email, v_reason);
  RETURN 'processed';
END
$fn$;

REVOKE ALL ON FUNCTION public.opscore_newsletter_process_provider_event(text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_process_provider_event(text,text,text,text) TO opscore_runtime;

-- Unsubscribe for addresses whose raw token is carried inside an HMAC-signed link.
-- Signature verification happens in the application (newsletter.verifySignedUnsubscribe).
CREATE OR REPLACE FUNCTION public.opscore_newsletter_unsubscribe_email(p_email text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
DECLARE v_now text := to_char((now() AT TIME ZONE 'utc'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"');
        v_email text := lower(COALESCE(p_email, ''));
BEGIN
  IF char_length(v_email) < 5 OR char_length(v_email) > 320 THEN RETURN 'email_invalid'; END IF;
  INSERT INTO public.newsletter_suppressions(email, reason, created_at)
  VALUES (v_email, 'unsubscribed', v_now) ON CONFLICT (email) DO NOTHING;
  UPDATE public.newsletter_subscribers
     SET status = 'unsubscribed', status_changed_at = v_now WHERE email = v_email;
  IF NOT FOUND THEN RETURN 'unsubscribed'; END IF;
  UPDATE public.newsletter_send_queue
     SET status = 'suppressed', last_error = 'SUPPRESSED_UNSUBSCRIBED',
         locked_at = NULL, locked_by = NULL
   WHERE email = v_email AND status = 'queued';
  RETURN 'unsubscribed';
END
$fn$;

REVOKE ALL ON FUNCTION public.opscore_newsletter_claim(text,integer,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.opscore_newsletter_mark_sent(text,text,text,text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.opscore_newsletter_mark_failed(text,text,text,boolean,text,text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.opscore_newsletter_suppress(text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.opscore_newsletter_unsubscribe_email(text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.opscore_newsletter_process_provider_event(text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_claim(text,integer,text) TO opscore_runtime;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_mark_sent(text,text,text,text,text) TO opscore_runtime;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_mark_failed(text,text,text,boolean,text,text,text) TO opscore_runtime;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_suppress(text,text) TO opscore_runtime;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_unsubscribe_email(text) TO opscore_runtime;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_process_provider_event(text,text,text,text) TO opscore_runtime;

DO $verify$
DECLARE forced boolean;
BEGIN
  SELECT relforcerowsecurity INTO forced FROM pg_catalog.pg_class
   WHERE oid = 'public.newsletter_campaigns'::regclass;
  IF forced IS DISTINCT FROM true THEN RAISE EXCEPTION 'NEWSLETTER_CAMPAIGN_RLS_REQUIRED'; END IF;
  IF EXISTS (SELECT 1 FROM pg_catalog.pg_policies
              WHERE schemaname='public' AND tablename='newsletter_campaigns') THEN
    RAISE EXCEPTION 'NEWSLETTER_CAMPAIGN_POLICY_NOT_ALLOWED';
  END IF;
  SELECT relforcerowsecurity INTO forced FROM pg_catalog.pg_class WHERE oid = 'public.newsletter_provider_events'::regclass;
  IF forced IS DISTINCT FROM true THEN RAISE EXCEPTION 'NEWSLETTER_PROVIDER_EVENTS_RLS_REQUIRED'; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_catalog.pg_proc p JOIN pg_catalog.pg_namespace n ON n.oid=p.pronamespace
                  WHERE n.nspname='public' AND p.proname='opscore_newsletter_claim' AND p.prosecdef) THEN
    RAISE EXCEPTION 'NEWSLETTER_CLAIM_FN_MISSING';
  END IF;
END
$verify$;
