import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/authGuard';
import { upsertAcknowledgement } from '../services/acknowledgementService';
import { supabase } from '../config/supabase';

const router = Router();

const acknowledgeBodySchema = z.object({
  policy_id: z.string().uuid('policy_id must be a valid UUID'),
});

// ─── GET /api/acknowledgements ───────────────────────────────────────────────

router.get('/', requireAuth(), async (req: Request, res: Response): Promise<void> => {
  const userId = req.user!.id;

  try {
    const { data, error } = await supabase
      .from('policy_acknowledgements')
      .select('policy_id, acknowledged_at, policies!inner(title, version, is_archived)')
      .eq('user_id', userId)
      .order('acknowledged_at', { ascending: false });

    if (error) {
      throw new Error(`Failed to fetch acknowledgements: ${error.message}`);
    }

    const mapped = (data ?? []).map((row: any) => ({
      id: row.policy_id,
      policyId: row.policy_id,
      policyTitle: row.policies.title,
      policyVersion: row.policies.version,
      acknowledgedAt: row.acknowledged_at,
      isArchived: row.policies.is_archived,
    }));

    res.status(200).json({ success: true, data: mapped });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Internal server error' },
    });
  }
});

// ─── POST /api/acknowledgements ──────────────────────────────────────────────

router.post('/', requireAuth(), async (req: Request, res: Response): Promise<void> => {
  const parsed = acknowledgeBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request body',
        details: parsed.error.errors.map((e) => ({
          field: e.path.join('.'),
          message: e.message,
        })),
      },
    });
    return;
  }

  // Always take userId from the verified JWT — never from the request body
  const userId = req.user!.id;
  const policyId = parsed.data.policy_id;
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

export default router;
