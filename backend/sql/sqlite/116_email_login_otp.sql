-- Email OTP sign-in challenges (hashes only).
CREATE TABLE IF NOT EXISTS email_login_otps (
  email TEXT PRIMARY KEY,
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  consumed_at TEXT,
  request_ip_hash TEXT
);
CREATE TABLE IF NOT EXISTS email_login_otp_rate (
  bucket TEXT PRIMARY KEY,
  window_started_at TEXT NOT NULL,
  request_count INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_email_login_otps_expires ON email_login_otps(expires_at);
