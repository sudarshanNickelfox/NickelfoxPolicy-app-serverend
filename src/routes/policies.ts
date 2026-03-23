import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/authGuard';
import { paginationSchema, policyIdSchema } from '../validators/policyValidators';
import { getPolicies, getPolicyById } from '../services/policyService';
import { getSignedUrl } from '../services/storageService';
import { supabase } from '../config/supabase';
import { upsertAcknowledgement } from '../services/acknowledgementService';

const router = Router();

// ─── GET /api/policies ───────────────────────────────────────────────────────

router.get('/', requireAuth(), async (req: Request, res: Response): Promise<void> => {
  const parsed = paginationSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        details: parsed.error.errors.map((e) => ({
          field: e.path.join('.'),
          message: e.message,
        })),
      },
    });
    return;
  }

  const userId = req.user!.id;

  try {
    const result = await getPolicies({
      page: parsed.data.page,
      limit: parsed.data.limit,
      search: parsed.data.search,
      category: parsed.data.category,
      department: parsed.data.department,
      date_from: parsed.data.date_from,
      date_to: parsed.data.date_to,
      userId,
    });

    res.status(200).json({ success: true, ...result });
  } catch (err) {
    const error = err as Error & { statusCode?: number };
    const statusCode = error.statusCode ?? 500;
    res.status(statusCode).json({
      success: false,
      error: {
        code: statusCode === 404 ? 'NOT_FOUND' : 'SERVER_ERROR',
        message: statusCode < 500 ? error.message : 'Internal server error',
      },
    });
  }
});

// ─── GET /api/policies/filters ───────────────────────────────────────────────

router.get('/filters', requireAuth(), async (_req: Request, res: Response): Promise<void> => {
  try {
    const [{ data: cats }, { data: depts }] = await Promise.all([
      supabase
        .from('policies')
        .select('category')
        .eq('is_archived', false)
        .order('category'),
      supabase
        .from('policies')
        .select('department')
        .eq('is_archived', false)
        .order('department'),
    ]);

    const categories = [...new Set((cats ?? []).map((r: any) => r.category).filter(Boolean))];
    const departments = [...new Set((depts ?? []).map((r: any) => r.department).filter(Boolean))];

    res.status(200).json({ success: true, data: { categories, departments } });
  } catch {
    // Best-effort endpoint — return empty arrays rather than an error status
    res.status(200).json({ success: true, data: { categories: [], departments: [] } });
  }
});

// ─── POST /api/policies/:id/acknowledge ──────────────────────────────────────

router.post('/:id/acknowledge', requireAuth(), async (req: Request, res: Response): Promise<void> => {
  const parsed = policyIdSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid policy ID — must be a valid UUID',
        details: parsed.error.errors.map((e) => ({
          field: e.path.join('.'),
          message: e.message,
        })),
      },
    });
    return;
  }

  const userId = req.user!.id;
  const policyId = parsed.data.id;
  const ipAddress = req.ip ?? req.socket.remoteAddress ?? undefined;

  try {
    const result = await upsertAcknowledgement({ userId, policyId, ipAddress });

    res.status(200).json({
      success: true,
      data: {
        acknowledgement_id: `${result.userId}:${result.policyId}`,
        acknowledged_at: result.acknowledgedAt,
        action: result.action,
      },
    });
  } catch (err) {
    const error = err as Error & { statusCode?: number };
    const statusCode = error.statusCode ?? 500;
    res.status(statusCode).json({
      success: false,
      error: {
        code: statusCode === 404 ? 'NOT_FOUND' : 'SERVER_ERROR',
        message: statusCode < 500 ? error.message : 'Internal server error',
      },
    });
  }
});

// ─── GET /api/policies/:id ───────────────────────────────────────────────────

router.get('/:id', requireAuth(), async (req: Request, res: Response): Promise<void> => {
  const parsed = policyIdSchema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid policy ID — must be a valid UUID',
        details: parsed.error.errors.map((e) => ({
          field: e.path.join('.'),
          message: e.message,
        })),
      },
    });
    return;
  }

  const userId = req.user!.id;

  try {
    const policy = await getPolicyById({ id: parsed.data.id, userId });

    // Generate a short-lived signed URL for the file (fresh on every request)
    let signed_url: string | null = null;
    if (policy.file_url) {
      try {
        signed_url = await getSignedUrl(policy.file_url, 3600);
      } catch {
        // Non-fatal — return null so the client shows "No document attached"
        console.warn('[policies] failed to generate signed URL for policy', parsed.data.id);
      }
    }

    res.status(200).json({ success: true, data: { ...policy, signed_url } });
  } catch (err) {
    const error = err as Error & { statusCode?: number };
    const statusCode = error.statusCode ?? 500;
    res.status(statusCode).json({
      success: false,
      error: {
        code: statusCode === 404 ? 'NOT_FOUND' : 'SERVER_ERROR',
        message: statusCode < 500 ? error.message : 'Internal server error',
      },
    });
  }
});

export default router;
