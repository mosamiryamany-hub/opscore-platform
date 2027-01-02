-- 131_newsletter_dead_letter.sql
-- Dead-letter (quarantine) plane for newsletter dispatch.
--
-- Design: the quarantine write happens INSIDE the same function that marks a
-- send failed, so a failure can never be recorded without also being preserved
-- for an operator. No dispatcher change is required and no failure is lost.
--
-- States: quarantined -> replayed (operator requeued it) | discarded (operator
-- decided not to send it). A row that fails again after a replay is quarantined
-- again, because the conflict branch resets it to 'quarantined'.

CREATE TABLE IF NOT EXISTS public.newsletter_dead_letter (
  id BIGSERIAL PRIMARY KEY,
  campaign_id TEXT NOT NULL,
  email TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  last_error TEXT,
  status TEXT NOT NULL DEFAULT 'quarantined'
    CHECK (status IN ('quarantined','replayed','discarded')),
  quarantined_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  replayed_at TIMESTAMPTZ,
  replayed_by TEXT,
  CONSTRAINT newsletter_dead_letter_campaign_email_key UNIQUE (campaign_id, email)
);

CREATE INDEX IF NOT EXISTS newsletter_dead_letter_status_idx
  ON public.newsletter_dead_letter (status, quarantined_at);

REVOKE ALL ON TABLE public.newsletter_dead_letter FROM PUBLIC;
ALTER TABLE public.newsletter_dead_letter ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_dead_letter FORCE ROW LEVEL SECURITY;

-- Replaces the failed-marking function so that exhaustion is quarantined
-- atomically. Signature is unchanged, so existing callers keep working.
CREATE OR REPLACE FUNCTION public.opscore_newsletter_mark_failed(
  p_campaign text, p_email text, p_error text, p_final boolean,
  p_retry_at text, p_worker text, p_lease_token text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
DECLARE
  v_status text;
  v_attempts integer;
BEGIN
  UPDATE public.newsletter_send_queue
     SET attempts = attempts + 1,
         last_error = left(COALESCE(p_error, 'UNKNOWN'), 500),
         status = CASE WHEN p_final OR attempts + 1 >= 5 THEN 'failed' ELSE 'queued' END,
         available_at = CASE WHEN p_final OR attempts + 1 >= 5 THEN NULL ELSE p_retry_at END,
         locked_at = NULL, locked_by = NULL, lease_token = NULL
   WHERE campaign_id = p_campaign AND email = p_email AND status = 'queued'
     AND locked_by = p_worker AND lease_token = p_lease_token
  RETURNING status, attempts INTO v_status, v_attempts;

  IF v_status IS NULL THEN
    RETURN 'not_claimed';
  END IF;

  IF v_status = 'failed' THEN
    INSERT INTO public.newsletter_dead_letter (campaign_id, email, attempts, last_error, status)
    VALUES (p_campaign, p_email, v_attempts, left(COALESCE(p_error, 'UNKNOWN'), 500), 'quarantined')
    ON CONFLICT (campaign_id, email) DO UPDATE
      SET attempts = EXCLUDED.attempts,
          last_error = EXCLUDED.last_error,
          status = 'quarantined',
          quarantined_at = now(),
          replayed_at = NULL,
          replayed_by = NULL;
  END IF;

  RETURN 'recorded';
END
$fn$;

-- Operator replay: requeue a quarantined send with a fresh attempt budget.
-- Guard: only a record still in 'quarantined' may be replayed, so a discarded
-- message can never be put back on the wire (the discard contract holds).
CREATE OR REPLACE FUNCTION public.opscore_newsletter_replay_dead_letter(
  p_campaign text, p_email text, p_operator text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
DECLARE
  v_dlq_status text;
  v_queue_rows integer;
  v_dlq_rows integer;
BEGIN
  IF COALESCE(btrim(p_operator), '') = '' THEN
    RAISE EXCEPTION 'NEWSLETTER_REPLAY_OPERATOR_REQUIRED';
  END IF;

  -- Lock order matches mark_failed (queue row first, then dead-letter row), so a
  -- concurrent replay, discard or failure cannot deadlock each other.
  PERFORM 1 FROM public.newsletter_send_queue
   WHERE campaign_id = p_campaign AND email = p_email
   FOR UPDATE;

  SELECT status INTO v_dlq_status FROM public.newsletter_dead_letter
   WHERE campaign_id = p_campaign AND email = p_email
   FOR UPDATE;

  IF v_dlq_status IS DISTINCT FROM 'quarantined' THEN
    RETURN 'not_quarantined';
  END IF;

  UPDATE public.newsletter_send_queue
     SET status = 'queued',
         attempts = 0,
         last_error = NULL,
         available_at = now(),
         locked_at = NULL,
         locked_by = NULL,
         lease_token = NULL
   WHERE campaign_id = p_campaign AND email = p_email AND status = 'failed';
  GET DIAGNOSTICS v_queue_rows = ROW_COUNT;
  IF v_queue_rows = 0 THEN
    RETURN 'not_quarantined';
  END IF;

  UPDATE public.newsletter_dead_letter
     SET status = 'replayed', replayed_at = now(), replayed_by = btrim(p_operator)
   WHERE campaign_id = p_campaign AND email = p_email AND status = 'quarantined';
  GET DIAGNOSTICS v_dlq_rows = ROW_COUNT;
  IF v_dlq_rows <> 1 THEN
    RAISE EXCEPTION 'NEWSLETTER_REPLAY_DLQ_RACE';
  END IF;

  RETURN 'replayed';
END
$fn$;

CREATE OR REPLACE FUNCTION public.opscore_newsletter_discard_dead_letter(
  p_campaign text, p_email text, p_operator text
) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, public, pg_temp
SET row_security = off
AS $fn$
DECLARE
  v_rows integer;
BEGIN
  IF COALESCE(btrim(p_operator), '') = '' THEN
    RAISE EXCEPTION 'NEWSLETTER_DISCARD_OPERATOR_REQUIRED';
  END IF;

  PERFORM 1 FROM public.newsletter_dead_letter
   WHERE campaign_id = p_campaign AND email = p_email
   FOR UPDATE;

  UPDATE public.newsletter_dead_letter
     SET status = 'discarded', replayed_at = now(), replayed_by = btrim(p_operator)
   WHERE campaign_id = p_campaign AND email = p_email AND status = 'quarantined';
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows <> 1 THEN
    RETURN 'not_quarantined';
  END IF;

  RETURN 'discarded';
END
$fn$;

REVOKE ALL ON FUNCTION public.opscore_newsletter_replay_dead_letter(text,text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.opscore_newsletter_discard_dead_letter(text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_replay_dead_letter(text,text,text) TO opscore_runtime;
GRANT EXECUTE ON FUNCTION public.opscore_newsletter_discard_dead_letter(text,text,text) TO opscore_runtime;

DO $verify$
DECLARE forced boolean; pol integer;
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'opscore_newsletter_mark_failed' AND p.prosecdef
  ) THEN
    RAISE EXCEPTION 'NEWSLETTER_MARK_FAILED_FN_MISSING';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'opscore_newsletter_replay_dead_letter' AND p.prosecdef
  ) THEN
    RAISE EXCEPTION 'NEWSLETTER_REPLAY_FN_MISSING';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
     WHERE n.nspname = 'public' AND p.proname = 'opscore_newsletter_discard_dead_letter' AND p.prosecdef
  ) THEN
    RAISE EXCEPTION 'NEWSLETTER_DISCARD_FN_MISSING';
  END IF;
  SELECT relforcerowsecurity INTO forced FROM pg_catalog.pg_class WHERE oid = 'public.newsletter_dead_letter'::regclass;
  SELECT count(*) INTO pol FROM pg_catalog.pg_policies WHERE schemaname='public' AND tablename='newsletter_dead_letter';
  IF forced IS DISTINCT FROM true OR pol <> 0 THEN
    RAISE EXCEPTION 'NEWSLETTER_DEAD_LETTER_RLS_CONTRACT_FAILED';
  END IF;
END
$verify$;
