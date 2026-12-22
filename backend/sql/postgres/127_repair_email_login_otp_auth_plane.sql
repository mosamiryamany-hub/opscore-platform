-- Repair OTP auth-plane access after the initial table migration.
-- OTP rows are platform-scoped and may only be touched during the explicit
-- unauthenticated/authentication request context. Never expose them to PUBLIC.
DO $migration$
DECLARE r text;
BEGIN
  IF to_regclass('public.email_login_otps') IS NULL
     OR to_regclass('public.email_login_otp_rate') IS NULL THEN
    RAISE EXCEPTION 'OPSC_EMAIL_OTP_TABLES_REQUIRED';
  END IF;

  REVOKE ALL ON TABLE public.email_login_otps FROM PUBLIC;
  REVOKE ALL ON TABLE public.email_login_otp_rate FROM PUBLIC;

  ALTER TABLE public.email_login_otps ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.email_login_otps FORCE ROW LEVEL SECURITY;
  ALTER TABLE public.email_login_otp_rate ENABLE ROW LEVEL SECURITY;
  ALTER TABLE public.email_login_otp_rate FORCE ROW LEVEL SECURITY;

  DROP POLICY IF EXISTS email_login_otps_auth_plane ON public.email_login_otps;
  CREATE POLICY email_login_otps_auth_plane ON public.email_login_otps
    FOR ALL
    USING (current_setting('app.access_mode', true) = 'auth')
    WITH CHECK (current_setting('app.access_mode', true) = 'auth');

  DROP POLICY IF EXISTS email_login_otp_rate_auth_plane ON public.email_login_otp_rate;
  CREATE POLICY email_login_otp_rate_auth_plane ON public.email_login_otp_rate
    FOR ALL
    USING (current_setting('app.access_mode', true) = 'auth')
    WITH CHECK (current_setting('app.access_mode', true) = 'auth');

  FOREACH r IN ARRAY ARRAY['opscore_runtime','opscore_accept_runtime','opscore_app_least','opscore_app'] LOOP
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.email_login_otps TO %I', r);
      EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.email_login_otp_rate TO %I', r);
    END IF;
  END LOOP;
END
$migration$;
