-- Item 3: durable webhook replay guard.
-- Uniqueness is enforced by the primary key so that concurrent duplicate
-- deliveries resolve inside the database instead of process memory.
CREATE TABLE IF NOT EXISTS webhook_replay_keys (
  delivery_id text PRIMARY KEY,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS webhook_replay_keys_expires_at_idx
  ON webhook_replay_keys (expires_at);
