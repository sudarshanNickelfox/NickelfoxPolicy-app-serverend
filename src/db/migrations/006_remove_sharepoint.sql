-- Migration 006: Remove SharePoint integration
-- Run this after all SharePoint sync jobs have been stopped.

-- Drop the sharepoint_id column (no FK constraints reference it)
ALTER TABLE policies DROP COLUMN IF EXISTS sharepoint_id;

-- Drop the sync_logs table (SharePoint sync machinery)
DROP TABLE IF EXISTS sync_logs;

-- Note: file_url column is KEPT — it now stores Supabase Storage object paths,
-- e.g. policies/{policy_id}/{filename}.pdf
-- Existing rows with SharePoint URLs should be null-ed out via the
-- migrate-sharepoint-urls script before re-uploading documents.
