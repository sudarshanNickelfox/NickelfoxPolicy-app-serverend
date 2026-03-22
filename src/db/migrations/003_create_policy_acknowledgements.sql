-- Migration 003: Create policy_acknowledgements table

CREATE TABLE IF NOT EXISTS policy_acknowledgements (
  user_id          UUID         NOT NULL REFERENCES users(id)    ON DELETE CASCADE,
  policy_id        UUID         NOT NULL REFERENCES policies(id) ON DELETE CASCADE,
  acknowledged_at  TIMESTAMPTZ  NOT NULL DEFAULT now(),

  PRIMARY KEY (user_id, policy_id)
);

-- Index for fast lookups by policy (used in compliance summary)
CREATE INDEX IF NOT EXISTS idx_ack_policy_id ON policy_acknowledgements (policy_id);

-- Index for fast lookups by user (used in user dashboard)
CREATE INDEX IF NOT EXISTS idx_ack_user_id   ON policy_acknowledgements (user_id);

-- Index for date-range filtering in admin reports
CREATE INDEX IF NOT EXISTS idx_ack_acknowledged_at ON policy_acknowledgements (acknowledged_at);

-- Row Level Security
ALTER TABLE policy_acknowledgements ENABLE ROW LEVEL SECURITY;

-- Users may only read and insert their own acknowledgement rows
CREATE POLICY "users_own_rows_select" ON policy_acknowledgements
  FOR SELECT
  USING (auth.uid() = user_id OR auth.role() = 'service_role');

CREATE POLICY "users_own_rows_insert" ON policy_acknowledgements
  FOR INSERT
  WITH CHECK (auth.uid() = user_id OR auth.role() = 'service_role');

-- Updates are allowed (for re-acknowledgement upsert) — service role only
CREATE POLICY "service_role_can_update" ON policy_acknowledgements
  FOR UPDATE
  USING (auth.role() = 'service_role');

-- No one may delete acknowledgement records (immutable compliance trail)
-- No DELETE policy is created, which means DELETE is denied for all roles under RLS.
