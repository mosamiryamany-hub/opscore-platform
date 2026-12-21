-- Owner-mediated OIDC sign-in approval.
-- Separate one-time bearers: token_hash is emailed only to the owner;
-- resume_token_hash is returned only to the authenticating client.
CREATE TABLE IF NOT EXISTS public.login_approval_requests (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('google','microsoft','apple','github')),
  origin TEXT NOT NULL CHECK (origin IN ('web','mobile')),
  email TEXT NOT NULL,
  email_norm TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  issuer_hash TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  resume_token_hash TEXT,
  status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected','expired','consumed')),
  attempt_count INTEGER NOT NULL DEFAULT 0 CHECK (attempt_count >= 0),
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  decided_at TEXT,
  decided_by TEXT,
  consumed_at TEXT,
  consumed_session_hash TEXT,
  reason TEXT
);
ALTER TABLE public.login_approval_requests
  ADD COLUMN IF NOT EXISTS resume_token_hash TEXT;
UPDATE public.login_approval_requests
  SET status='expired'
  WHERE resume_token_hash IS NULL AND status IN ('pending','approved');
CREATE INDEX IF NOT EXISTS idx_login_approval_status_exp
  ON public.login_approval_requests(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_login_approval_email
  ON public.login_approval_requests(email_norm, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_login_approval_resume_token
  ON public.login_approval_requests(resume_token_hash);

-- This is a platform authentication ledger, not tenant-owned business data.
-- Only the runtime role can access its rows; FORCE RLS keeps the boundary in
-- effect even when a privileged table owner executes ordinary statements.
ALTER TABLE public.login_approval_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.login_approval_requests FORCE ROW LEVEL SECURITY;
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'login_approval_requests'
      AND policyname = 'login_approval_requests_runtime_only'
  ) THEN
    CREATE POLICY login_approval_requests_runtime_only
      ON public.login_approval_requests
      FOR ALL TO opscore_runtime
      USING (true)
      WITH CHECK (true);
  END IF;
END
$$;
