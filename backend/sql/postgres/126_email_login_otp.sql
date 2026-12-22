-- Email OTP sign-in challenges (platform-scoped, not tenant-row data).
-- Hashes only: never store the raw six-digit code.
CREATE TABLE IF NOT EXISTS public.email_login_otps (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL CHECK (char_length(code_hash) = 64),
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  created_at TEXT NOT NULL,
  consumed_at TEXT,
  request_ip_hash TEXT
);
CREATE TABLE IF NOT EXISTS public.email_login_otp_rate (
  bucket TEXT PRIMARY KEY,
  window_started_at TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0 CHECK (request_count >= 0)
);
CREATE INDEX IF NOT EXISTS idx_email_login_otps_expires
  ON public.email_login_otps(expires_at);

-- Platform auth-plane tables: deny public table rights; runtime uses forced auth mode.
REVOKE ALL ON TABLE public.email_login_otps FROM PUBLIC;
REVOKE ALL ON TABLE public.email_login_otp_rate FROM PUBLIC;
ALTER TABLE public.email_login_otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_login_otps FORCE ROW LEVEL SECURITY;
ALTER TABLE public.email_login_otp_rate ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.email_login_otp_rate FORCE ROW LEVEL SECURITY;
-- No tenant policies: only roles that bypass RLS (migration/owner) or SECURITY DEFINER
-- auth helpers may touch these rows. Application access_mode=auth session GUCs are set
-- by the existing auth plane before identity resolution.
