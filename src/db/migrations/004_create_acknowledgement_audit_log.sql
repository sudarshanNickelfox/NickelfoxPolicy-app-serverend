-- Migration 004: Create acknowledgement_audit_log table
--
-- This is an append-only audit log. Every acknowledgement and re-acknowledgement
-- event is recorded here for compliance and forensic purposes.
-- DELETE and UPDATE are prohibited via RLS.

CREATE TABLE IF NOT EXISTS acknowledgement_audit_log (
  id          UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     UUID        NOT NULL REFERENCES users(id)    ON DELETE RESTRICT,
  policy_id   UUID        NOT NULL REFERENCES policies(id) ON DELETE RESTRICT,
  action      TEXT        NOT NULL CHECK (action IN ('acknowledged', 'reacknowledged')),
  timestamp   TIMESTAMPTZ NOT NULL DEFAULT now(),
  ip_address  TEXT
);

-- Indexes for time-range and entity-based queries
CREATE INDEX IF NOT EXISTS idx_audit_user_id   ON acknowledgement_audit_log (user_id);
CREATE INDEX IF NOT EXISTS idx_audit_policy_id ON acknowledgement_audit_log (policy_id);
CREATE INDEX IF NOT EXISTS idx_audit_timestamp ON acknowledgement_audit_log (timestamp);

-- Row Level Security — append-only: no DELETE or UPDATE allowed for anyone
ALTER TABLE acknowledgement_audit_log ENABLE ROW LEVEL SECURITY;

-- Service role may INSERT new audit rows
CREATE POLICY "service_role_can_insert" ON acknowledgement_audit_log
  FOR INSERT
  WITH CHECK (auth.role() = 'service_role');

-- Service role and authenticated users may SELECT (admins need this for reports)
CREATE POLICY "authenticated_can_select" ON acknowledgement_audit_log
  FOR SELECT
  USING (auth.role() = 'service_role' OR auth.role() = 'authenticated');

-- No DELETE policy — DELETE is denied for all roles under RLS
-- No UPDATE policy — UPDATE is denied for all roles under RLS
