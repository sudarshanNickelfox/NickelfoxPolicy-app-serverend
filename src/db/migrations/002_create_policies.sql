-- Migration 002: Create policies table

CREATE TABLE IF NOT EXISTS policies (
  id                     UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
  title                  TEXT         NOT NULL,
  category               TEXT         NOT NULL DEFAULT 'General',
  department             TEXT         NOT NULL DEFAULT 'All',
  version                TEXT         NOT NULL DEFAULT '1.0',
  effective_date         DATE,
  file_url               TEXT,
  content_summary        TEXT,
  sharepoint_id          TEXT         UNIQUE,
  requires_acknowledgement BOOLEAN    NOT NULL DEFAULT true,
  is_archived            BOOLEAN      NOT NULL DEFAULT false,
  created_at             TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at             TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- Indexes for common query patterns
CREATE INDEX IF NOT EXISTS idx_policies_category     ON policies (category);
CREATE INDEX IF NOT EXISTS idx_policies_department   ON policies (department);
CREATE INDEX IF NOT EXISTS idx_policies_is_archived  ON policies (is_archived);
CREATE INDEX IF NOT EXISTS idx_policies_effective_date ON policies (effective_date);
CREATE INDEX IF NOT EXISTS idx_policies_sharepoint_id  ON policies (sharepoint_id);

-- Full-text search index on title + content_summary
CREATE INDEX IF NOT EXISTS idx_policies_fts
  ON policies USING GIN (to_tsvector('english', coalesce(title, '') || ' ' || coalesce(content_summary, '')));

-- Auto-update updated_at (reuses the function defined in migration 001)
CREATE TRIGGER policies_set_updated_at
  BEFORE UPDATE ON policies
  FOR EACH ROW
  EXECUTE FUNCTION set_updated_at();

-- Row Level Security
ALTER TABLE policies ENABLE ROW LEVEL SECURITY;

-- Authenticated users (employees/admins) may read all non-archived policies
CREATE POLICY "authenticated_can_select" ON policies
  FOR SELECT
  USING (auth.role() = 'authenticated' OR auth.role() = 'service_role');

-- Only the service role (backend) may insert/update/delete
CREATE POLICY "service_role_can_write" ON policies
  FOR ALL
  USING (auth.role() = 'service_role');
