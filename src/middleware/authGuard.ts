import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';

export interface JwtPayload {
  id: string;
  email: string;
  role: 'admin' | 'employee';
  iat?: number;
  exp?: number;
}

// Extend Express Request to carry the decoded user
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

/**
 * requireAuth — JWT authentication + optional role authorization middleware factory.
 *
 * Usage:
 *   router.get('/admin/users', requireAuth({ role: 'admin' }), handler)
 *   router.get('/policies',    requireAuth(),                   handler)
 */
export function requireAuth(options?: { role?: 'admin' | 'employee' }) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Unauthorized' },
      });
      return;
    }

    const token = authHeader.slice(7); // strip "Bearer "
    const secret = process.env.JWT_SECRET;

    if (!secret) {
      // Configuration error — fail closed
      res.status(500).json({
        success: false,
        error: { code: 'SERVER_ERROR', message: 'Internal server error' },
      });
      return;
    }

    let decoded: JwtPayload;

    try {
      decoded = jwt.verify(token, secret) as JwtPayload;
    } catch {
      res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Unauthorized' },
      });
      return;
    }

    // Role-based authorization check
    if (options?.role && decoded.role !== options.role) {
      res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'Forbidden' },
      });
      return;
    }

    req.user = decoded;
    next();
  };
}
