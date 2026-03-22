import { Router, Request, Response } from 'express';
import { requireAuth } from '../middleware/authGuard';
import {
  adminPaginationSchema,
  acknowledgementFilterSchema,
} from '../validators/adminValidators';
import {
  getUsers,
  getAcknowledgements,
  getComplianceSummary,
} from '../services/adminService';

const router = Router();

// All admin routes require admin role
router.use(requireAuth({ role: 'admin' }));

// ─── GET /api/admin/users ────────────────────────────────────────────────────

router.get('/users', async (req: Request, res: Response): Promise<void> => {
  const parsed = adminPaginationSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        details: parsed.error.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
      },
    });
    return;
  }

  try {
    const result = await getUsers({ page: parsed.data.page, limit: parsed.data.limit });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Internal server error' },
    });
  }
});

// ─── GET /api/admin/acknowledgements ─────────────────────────────────────────

router.get('/acknowledgements', async (req: Request, res: Response): Promise<void> => {
  const parsed = acknowledgementFilterSchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid query parameters',
        details: parsed.error.errors.map((e) => ({ field: e.path.join('.'), message: e.message })),
      },
    });
    return;
  }

  try {
    const result = await getAcknowledgements({
      page: parsed.data.page,
      limit: parsed.data.limit,
      policyId: parsed.data.policy_id,
      userId: parsed.data.user_id,
      dateFrom: parsed.data.date_from,
      dateTo: parsed.data.date_to,
    });
    res.status(200).json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Internal server error' },
    });
  }
});

// ─── GET /api/admin/policies/compliance-summary ───────────────────────────────

router.get('/policies/compliance-summary', async (_req: Request, res: Response): Promise<void> => {
  try {
    const summary = await getComplianceSummary();
    res.status(200).json({ success: true, data: summary });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Internal server error' },
    });
  }
});

export default router;
