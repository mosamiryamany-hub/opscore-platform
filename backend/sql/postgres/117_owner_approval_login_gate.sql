-- Owner-mediated OIDC sign-in approval.
-- Separate one-time bearers: token_hash is emailed only to the owner;
-- resume_token_hash is returned only to the authenticating client.
CREATE TABLE IF NOT EXISTS login_approval_requests (
  id TEXT PRIMARY KEY,
  provider TEXT NOT NULL CHECK (provider IN ('google','microsoft','apple','github')),
  origin TEXT NOT NULL CHECK (origin IN ('web','mobile')),
  email TEXT NOT NULL,
  email_norm TEXT NOT NULL,
  subject_hash TEXT NOT NULL,
  issuer_hash TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  resume_token_hash TEXT UNIQUE,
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
ALTER TABLE login_approval_requests
  ADD COLUMN IF NOT EXISTS resume_token_hash TEXT;
UPDATE login_approval_requests
  SET status='expired'
  WHERE resume_token_hash IS NULL AND status IN ('pending','approved');
CREATE INDEX IF NOT EXISTS idx_login_approval_status_exp
  ON login_approval_requests(status, expires_at);
CREATE INDEX IF NOT EXISTS idx_login_approval_email
  ON login_approval_requests(email_norm, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS uq_login_approval_resume_token
  ON login_approval_requests(resume_token_hash);
