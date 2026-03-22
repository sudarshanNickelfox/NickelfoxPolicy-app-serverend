import { z } from 'zod';

export const adminPaginationSchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 1))
    .pipe(z.number().int().min(1)),
  limit: z
    .string()
    .optional()
    .transform((val) => (val ? parseInt(val, 10) : 20))
    .pipe(z.number().int().min(1).max(100)),
});

export const acknowledgementFilterSchema = adminPaginationSchema.extend({
  policy_id: z.string().uuid().optional(),
  user_id: z.string().uuid().optional(),
  date_from: z.string().datetime({ offset: true }).optional(),
  date_to: z.string().datetime({ offset: true }).optional(),
});

export type AdminPaginationInput = z.infer<typeof adminPaginationSchema>;
export type AcknowledgementFilterInput = z.infer<typeof acknowledgementFilterSchema>;
