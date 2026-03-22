import { Router, Request, Response } from 'express';
import { randomUUID } from 'crypto';
import jwt from 'jsonwebtoken';
import jwksClient from 'jwks-rsa';
import { loginSchema } from '../validators/authValidators';
import { findByEmail, verifyPassword, toSafeUser, type DbUser } from '../services/userService';
import { authRateLimiter, recordFailedAttempt, clearFailedAttempts } from '../middleware/rateLimiter';
import { supabase } from '../config/supabase';

const router = Router();

// ─── POST /api/auth/login ────────────────────────────────────────────────────

router.post('/login', authRateLimiter, async (req: Request, res: Response): Promise<void> => {
  // 1. Validate input
  const parsed = loginSchema.safeParse(req.body);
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

  const { email, password } = parsed.data;
  const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';

  // 2. Look up user by email
  let user;
  try {
    user = await findByEmail(email);
  } catch (err) {
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Internal server error' },
    });
    return;
  }

  // 3. Verify password — always run bcrypt.compare to prevent timing attacks
  const passwordValid = user ? await verifyPassword(password, user.password_hash) : false;

  if (!user || !passwordValid) {
    // Record failure for rate limiting before responding
    recordFailedAttempt(ip);
    res.status(401).json({
      success: false,
      error: { code: 'INVALID_CREDENTIALS', message: 'Invalid email or password' },
    });
    return;
  }

  // 4. Success: clear failure count, issue JWT
  clearFailedAttempts(ip);

  const secret = process.env.JWT_SECRET;
  if (!secret) {
    res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: 'Internal server error' },
    });
    return;
  }

  const payload = { id: user.id, email: user.email, role: user.role };
  const token = jwt.sign(payload, secret, {
    algorithm: 'HS256',
    expiresIn: '30m',
  });

  res.status(200).json({
    success: true,
    data: {
      token,
      user: toSafeUser(user),
    },
  });
});

// ─── POST /api/auth/azure-login ─────────────────────────────────────────────
// Verifies an Azure AD id_token and issues a backend-signed JWT.

const tenantId = process.env.AZURE_AD_TENANT_ID!;
const clientId = process.env.AZURE_AD_CLIENT_ID!;

const jwks = jwksClient({
  jwksUri: `https://login.microsoftonline.com/${tenantId}/discovery/v2.0/keys`,
  cache: true,
  cacheMaxAge: 600000, // 10 minutes
});

function getSigningKey(header: jwt.JwtHeader): Promise<string> {
  return new Promise((resolve, reject) => {
    jwks.getSigningKey(header.kid!, (err, key) => {
      if (err || !key) return reject(err ?? new Error('Signing key not found'));
      resolve(key.getPublicKey());
    });
  });
}

router.post('/azure-login', async (req: Request, res: Response): Promise<void> => {
  const { id_token } = req.body as { id_token?: string };

  if (!id_token) {
    res.status(400).json({ success: false, error: { code: 'VALIDATION_ERROR', message: 'id_token is required' } });
    return;
  }

  // Decode header to get kid before full verification
  const decoded = jwt.decode(id_token, { complete: true });
  if (!decoded || typeof decoded === 'string') {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Invalid token' } });
    return;
  }

  let signingKey: string;
  try {
    signingKey = await getSigningKey(decoded.header);
  } catch {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Could not retrieve signing key' } });
    return;
  }

  let payload: jwt.JwtPayload;
  try {
    payload = jwt.verify(id_token, signingKey, {
      algorithms: ['RS256'],
      audience: clientId,
      issuer: [
        `https://login.microsoftonline.com/${tenantId}/v2.0`,
        `https://sts.windows.net/${tenantId}/`,
      ],
    }) as jwt.JwtPayload;
  } catch {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'Token verification failed' } });
    return;
  }

  const email = payload.email ?? payload.preferred_username;
  if (!email) {
    res.status(401).json({ success: false, error: { code: 'UNAUTHORIZED', message: 'No email in token' } });
    return;
  }

  let user: DbUser | null;
  try {
    user = await findByEmail(email);
  } catch {
    res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: 'Internal server error' } });
    return;
  }

  // Auto-provision: first Azure AD login creates the user as an employee
  if (!user) {
    const name = (payload.name as string | undefined) ?? email.split('@')[0];
    const { data: created, error: insertError } = await supabase
      .from('users')
      .insert({
        id: randomUUID(),
        email: email.toLowerCase().trim(),
        name,
        role: 'employee',
        password_hash: '', // Azure AD users never use password login
      })
      .select('id, email, name, role, password_hash, created_at, updated_at')
      .single();

    if (insertError || !created) {
      res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: 'Failed to provision user' } });
      return;
    }

    user = created as DbUser;
  }

  const secret = process.env.JWT_SECRET!;
  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    secret,
    { algorithm: 'HS256', expiresIn: '8h' },
  );

  res.status(200).json({ success: true, data: { token, user: toSafeUser(user) } });
});

// ─── POST /api/auth/logout ───────────────────────────────────────────────────
// Stateless — the client is responsible for discarding the token.

router.post('/logout', (_req: Request, res: Response): void => {
  res.status(200).json({
    success: true,
    data: { message: 'Logged out' },
  });
});

export default router;
