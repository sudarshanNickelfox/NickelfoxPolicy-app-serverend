-- Migration 005: Create sync_logs table
--
-- Records the outcome of every SharePoint sync operation.
-- Accessible only by the service role (backend).

CREATE TABLE IF NOT EXISTS sync_logs (
  id               UUID        PRIMARY KEY DEFAULT gen_random_uuid(),
  started_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
  completed_at     TIMESTAMPTZ,
  status           TEXT        NOT NULL DEFAULT 'running'
                               CHECK (status IN ('running', 'success', 'error')),
  policies_synced  INTEGER,
  error_message    TEXT
);

-- Index for chronological listing
CREATE INDEX IF NOT EXISTS idx_sync_logs_started_at ON sync_logs (started_at DESC);

-- Index for filtering by status
CREATE INDEX IF NOT EXISTS idx_sync_logs_status ON sync_logs (status);

-- Row Level Security — only the service role (backend) may read/write
ALTER TABLE sync_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "service_role_only" ON sync_logs
  USING (auth.role() = 'service_role');
