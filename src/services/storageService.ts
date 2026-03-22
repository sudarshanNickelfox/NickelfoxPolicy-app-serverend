import { supabase } from '../config/supabase';

const BUCKET = 'policy-documents';

export class StorageUploadError extends Error {}
export class StorageDeleteError extends Error {}

/**
 * Sanitises a filename to safe characters only.
 * Strips anything that isn't alphanumeric, dash, underscore, or dot.
 */
function sanitiseFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100);
}

/**
 * Builds the canonical object path for a policy file.
 * Format: policies/{policyId}/{sanitisedFilename}
 */
export function buildObjectPath(policyId: string, originalFilename: string): string {
  return `policies/${policyId}/${sanitiseFilename(originalFilename)}`;
}

/**
 * Uploads a file buffer to Supabase Storage.
 * Throws StorageUploadError on failure.
 */
export async function uploadFile(
  objectPath: string,
  buffer: Buffer,
  mimeType: string,
): Promise<void> {
  const { error } = await supabase.storage
    .from(BUCKET)
    .upload(objectPath, buffer, { contentType: mimeType, upsert: false });

  if (error) {
    console.error('[storageService] upload failed', { objectPath, error });
    throw new StorageUploadError(`Storage upload failed: ${error.message}`);
  }
}

/**
 * Deletes a file from Supabase Storage.
 * Throws StorageDeleteError on failure (except missing-file errors, which are logged and ignored).
 */
export async function deleteFile(objectPath: string): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET).remove([objectPath]);

  if (error) {
    // If the file was already gone, log a warning but don't throw
    if (error.message.toLowerCase().includes('not found')) {
      console.warn('[storageService] file not found during delete — skipping', { objectPath });
      return;
    }
    console.error('[storageService] delete failed', { objectPath, error });
    throw new StorageDeleteError(`Storage delete failed: ${error.message}`);
  }
}

/**
 * Generates a time-limited signed URL for downloading a file.
 * Throws if Supabase returns an error.
 */
export async function getSignedUrl(
  objectPath: string,
  expiresInSeconds = 3600,
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(BUCKET)
    .createSignedUrl(objectPath, expiresInSeconds);

  if (error || !data?.signedUrl) {
    console.error('[storageService] signed URL generation failed', { objectPath, error });
    throw new Error(`Failed to generate signed URL: ${error?.message ?? 'unknown error'}`);
  }

  return data.signedUrl;
}
