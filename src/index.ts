import 'dotenv/config';
import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';

import authRouter from './routes/auth';
import policiesRouter from './routes/policies';
import acknowledgementsRouter from './routes/acknowledgements';
import adminRouter from './routes/admin';
import adminPoliciesRouter from './routes/adminPolicies';

// ─── Hardcoded-data guard ────────────────────────────────────────────────────
// Prevents accidental deployment of mock data in non-development environments.

function assertNoMockData(): void {
  if (process.env.NODE_ENV === 'development') return;

  const MOCK_INDICATORS = ['mock', 'hardcoded', 'TODO: replace', 'FIXME: replace'];
  const JWT_SECRET = process.env.JWT_SECRET ?? '';

  for (const indicator of MOCK_INDICATORS) {
    if (JWT_SECRET.toLowerCase().includes(indicator.toLowerCase())) {
      throw new Error(
        `[STARTUP GUARD] JWT_SECRET appears to contain mock/placeholder data ("${indicator}"). ` +
          'Set a secure random value before running in non-development environments.',
      );
    }
  }

  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      '[STARTUP GUARD] SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in non-development environments.',
    );
  }
}

// ─── App Setup ────────────────────────────────────────────────────────────────

assertNoMockData();

const app = express();

// ─── Global Middleware ────────────────────────────────────────────────────────

const allowedOrigins = (process.env.CORS_ORIGINS ?? 'http://localhost:3000').split(',');

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no origin (e.g., curl, Postman, server-to-server)
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) return callback(null, true);
      callback(new Error(`CORS: origin "${origin}" not allowed`));
    },
    credentials: true,
  }),
);

app.use(express.json({ limit: '1mb' }));

// ─── Health Check ─────────────────────────────────────────────────────────────

app.get('/health', (_req: Request, res: Response) => {
  res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
});

// ─── Routes ───────────────────────────────────────────────────────────────────

app.use('/api/auth', authRouter);
app.use('/api/policies', policiesRouter);
app.use('/api/acknowledgements', acknowledgementsRouter);
app.use('/api/admin', adminRouter);
app.use('/api/admin/policies', adminPoliciesRouter);

// ─── 404 Handler ─────────────────────────────────────────────────────────────

app.use((_req: Request, res: Response) => {
  res.status(404).json({
    success: false,
    error: { code: 'NOT_FOUND', message: 'The requested resource does not exist' },
  });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────

app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  const isDev = process.env.NODE_ENV === 'development';

  // Log the full error server-side in all environments
  console.error('[Unhandled Error]', err);

  res.status(500).json({
    success: false,
    error: {
      code: 'SERVER_ERROR',
      message: 'Internal server error',
      // Only expose stack traces in development
      ...(isDev && { detail: err.message, stack: err.stack }),
    },
  });
});

// ─── Start ────────────────────────────────────────────────────────────────────

const PORT = parseInt(process.env.PORT ?? '4000', 10);

app.listen(PORT, () => {
  console.log(`[NFX Backend] Server running on port ${PORT} (${process.env.NODE_ENV ?? 'development'})`);
});

export default app;
