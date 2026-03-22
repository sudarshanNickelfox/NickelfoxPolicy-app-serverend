import { Request, Response, NextFunction } from 'express';

interface AttemptRecord {
  timestamps: number[];
}

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_FAILURES = 5;

// In-memory store: IP -> list of failed attempt timestamps within the window
const failureStore = new Map<string, AttemptRecord>();

/**
 * Cleans expired timestamps from a record and removes the record if empty.
 */
function pruneRecord(ip: string, now: number): AttemptRecord {
  const record = failureStore.get(ip) ?? { timestamps: [] };
  record.timestamps = record.timestamps.filter((ts) => now - ts < WINDOW_MS);

  if (record.timestamps.length === 0) {
    failureStore.delete(ip);
  } else {
    failureStore.set(ip, record);
  }

  return record;
}

/**
 * Records a failed authentication attempt for the given IP.
 * Called explicitly from the auth route on credential failure.
 */
export function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const record = pruneRecord(ip, now);
  record.timestamps.push(now);
  failureStore.set(ip, record);
}

/**
 * Clears failed attempt history for an IP on successful login.
 */
export function clearFailedAttempts(ip: string): void {
  failureStore.delete(ip);
}

/**
 * Sliding-window rate limiter middleware for auth endpoints.
 * Blocks the request with 429 if the IP has exceeded MAX_FAILURES in the last 15 minutes.
 */
export function authRateLimiter(req: Request, res: Response, next: NextFunction): void {
  const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
  const now = Date.now();
  const record = pruneRecord(ip, now);

  if (record.timestamps.length >= MAX_FAILURES) {
    const oldestTs = Math.min(...record.timestamps);
    const resetAtMs = oldestTs + WINDOW_MS;
    const retryAfterSec = Math.ceil((resetAtMs - now) / 1000);

    res.set('Retry-After', String(retryAfterSec));
    res.status(429).json({
      success: false,
      error: {
        code: 'RATE_LIMIT_EXCEEDED',
        message: 'Too many failed login attempts. Please try again later.',
        retryAfterSeconds: retryAfterSec,
      },
    });
    return;
  }

  next();
}
