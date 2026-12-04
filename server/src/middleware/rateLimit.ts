import type { RequestHandler } from 'express';

interface Bucket {
  n: number;
  resetAt: number;
}

/** Minimal fixed-window in-memory rate limiter (per IP). */
export function rateLimit(opts: { windowMs: number; max: number }): RequestHandler {
  const hits = new Map<string, Bucket>();
  return (req, res, next) => {
    const key = req.ip ?? 'unknown';
    const now = Date.now();
    let bucket = hits.get(key);
    if (!bucket || bucket.resetAt < now) {
      bucket = { n: 0, resetAt: now + opts.windowMs };
      hits.set(key, bucket);
      if (hits.size > 10_000) hits.clear();
    }
    bucket.n += 1;
    if (bucket.n > opts.max) {
      res.status(429).json({
        error: { code: 'RATE_LIMITED', message: 'Too many requests. Please slow down.' }
      });
      return;
    }
    next();
  };
}
