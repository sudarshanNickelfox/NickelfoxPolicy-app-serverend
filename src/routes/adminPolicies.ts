import { Router, Request, Response } from 'express';
import multer from 'multer';
import { randomUUID } from 'crypto';
import { requireAuth } from '../middleware/authGuard';
import { supabase } from '../config/supabase';
import {
  uploadFile,
  deleteFile,
  buildObjectPath,
  StorageUploadError,
} from '../services/storageService';

const router = Router();

// All routes in this file require admin role
router.use(requireAuth({ role: 'admin' }));

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 52_428_800, files: 1 }, // 50 MB
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(null, false); // rejected — caught below via req.file check
    }
  },
});

// ─── POST /api/admin/policies ─────────────────────────────────────────────────

router.post(
  '/',
  upload.single('file'),
  async (req: Request, res: Response): Promise<void> => {
    // multer rejected the MIME type
    if (!req.file) {
      const contentType = req.headers['content-type'] ?? '';
      if (!contentType.includes('multipart/form-data')) {
        res.status(400).json({
          success: false,
          error: { code: 'BAD_REQUEST', message: 'Request must be multipart/form-data' },
        });
        return;
      }
      res.status(415).json({
        success: false,
        error: { code: 'UNSUPPORTED_MEDIA_TYPE', message: 'Only PDF and DOCX files are accepted.' },
      });
      return;
    }

    const { title, category, department, version, effective_date, requires_acknowledgement } =
      req.body as Record<string, string>;

    const missing: string[] = [];
    if (!title?.trim()) missing.push('title');
    if (!category?.trim()) missing.push('category');
    if (!department?.trim()) missing.push('department');
    if (!version?.trim()) missing.push('version');
    if (!effective_date?.trim()) missing.push('effective_date');

    if (missing.length > 0) {
      res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'Missing required fields', fields: missing },
      });
      return;
    }

    // Check for duplicate (title, version)
    const { data: existing, error: dupError } = await supabase
      .from('policies')
      .select('id')
      .eq('title', title.trim())
      .eq('version', version.trim())
      .maybeSingle();

    if (dupError) {
      res.status(500).json({
        success: false,
        error: { code: 'SERVER_ERROR', message: 'Internal server error' },
      });
      return;
    }

    if (existing) {
      res.status(409).json({
        success: false,
        error: {
          code: 'CONFLICT',
          message: 'A policy with this title and version already exists.',
        },
      });
      return;
    }

    const policyId = randomUUID();
    const objectPath = buildObjectPath(policyId, req.file.originalname);

    // Upload file to Supabase Storage
    try {
      await uploadFile(objectPath, req.file.buffer, req.file.mimetype);
    } catch (err) {
      if (err instanceof StorageUploadError) {
        res.status(500).json({
          success: false,
          error: { code: 'SERVER_ERROR', message: 'Failed to upload file to storage.' },
        });
      } else {
        res.status(500).json({
          success: false,
          error: { code: 'SERVER_ERROR', message: 'Internal server error' },
        });
      }
      return;
    }

    // Insert policy row
    const { data: policy, error: insertError } = await supabase
      .from('policies')
      .insert({
        id: policyId,
        title: title.trim(),
        category: category.trim(),
        department: department.trim(),
        version: version.trim(),
        effective_date,
        file_url: objectPath,
        requires_acknowledgement: requires_acknowledgement === 'true',
        is_archived: false,
      })
      .select()
      .single();

    if (insertError || !policy) {
      // Roll back the uploaded file
      await deleteFile(objectPath).catch((rollbackErr) => {
        console.error('[adminPolicies] storage rollback failed after DB insert error', rollbackErr);
      });
      res.status(500).json({
        success: false,
        error: { code: 'SERVER_ERROR', message: 'Failed to save policy record.' },
      });
      return;
    }

    res.status(201).json({ success: true, policy });
  },
);

// ─── DELETE /api/admin/policies/:id ──────────────────────────────────────────

router.delete('/:id', async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  // Basic UUID format check
  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    res.status(400).json({
      success: false,
      error: { code: 'VALIDATION_ERROR', message: 'Invalid policy ID — must be a valid UUID' },
    });
    return;
  }

  // Fetch the policy
  const { data: policy, error: fetchError } = await supabase
    .from('policies')
    .select('id, title, file_url, is_archived')
    .eq('id', id)
    .maybeSingle();

  if (fetchError) {
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Internal server error' },
    });
    return;
  }

  if (!policy) {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Policy not found.' },
    });
    return;
  }

  if (policy.is_archived) {
    res.status(403).json({
      success: false,
      error: { code: 'FORBIDDEN', message: 'Archived policies cannot be deleted.' },
    });
    return;
  }

  // Block delete if acknowledgements exist (protects audit trail)
  const { count: ackCount, error: ackError } = await supabase
    .from('policy_acknowledgements')
    .select('*', { count: 'exact', head: true })
    .eq('policy_id', id);

  if (ackError) {
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Internal server error' },
    });
    return;
  }

  if ((ackCount ?? 0) > 0) {
    res.status(409).json({
      success: false,
      error: {
        code: 'CONFLICT',
        message: 'Cannot delete a policy with existing acknowledgements. Archive it instead.',
      },
    });
    return;
  }

  // Delete the file from storage (non-fatal if already missing)
  if (policy.file_url) {
    try {
      await deleteFile(policy.file_url);
    } catch (err) {
      console.error('[adminPolicies] storage delete failed — aborting DB delete', err);
      res.status(500).json({
        success: false,
        error: { code: 'SERVER_ERROR', message: 'Failed to delete file from storage.' },
      });
      return;
    }
  }

  // Delete the policy row
  const { error: deleteError } = await supabase.from('policies').delete().eq('id', id);

  if (deleteError) {
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Failed to delete policy record.' },
    });
    return;
  }

  res.status(200).json({ success: true, message: 'Policy deleted successfully.', id });
});

export default router;
