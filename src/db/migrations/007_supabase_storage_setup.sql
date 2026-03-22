-- Migration 007: Supabase Storage RLS policies for policy-documents bucket
--
-- PREREQUISITE — create the bucket first via Supabase dashboard or management API:
--   Name:              policy-documents
--   Public:            false
--   File size limit:   52428800  (50 MB)
--   Allowed MIME types: application/pdf,
--                       application/vnd.openxmlformats-officedocument.wordprocessingml.document
--
-- Then run this SQL in the Supabase SQL editor to lock down access.
-- The backend uses the service role key (bypasses RLS); these policies guard
-- any direct Supabase JS client calls as a defence-in-depth layer.

-- Admins can do everything (upload, download, delete) in the bucket
CREATE POLICY "admin_all_access"
ON storage.objects
FOR ALL
TO authenticated
USING (
  bucket_id = 'policy-documents'
  AND (SELECT role FROM public.users WHERE id = auth.uid()) = 'admin'
)
WITH CHECK (
  bucket_id = 'policy-documents'
  AND (SELECT role FROM public.users WHERE id = auth.uid()) = 'admin'
);

-- Employees can only read (download) files — no upload or delete
CREATE POLICY "employee_read_only"
ON storage.objects
FOR SELECT
TO authenticated
USING (
  bucket_id = 'policy-documents'
  AND (SELECT role FROM public.users WHERE id = auth.uid()) = 'employee'
);
