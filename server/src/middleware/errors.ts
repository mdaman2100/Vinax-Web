import type { ErrorRequestHandler, RequestHandler } from 'express';
import { HttpError } from '../utils/http.js';

export const notFound: RequestHandler = (req, res) => {
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: `No route for ${req.method} ${req.path}` }
  });
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message } });
    return;
  }

  if (
    err &&
    typeof err === 'object' &&
    'issues' in err &&
    Array.isArray((err as { issues: unknown }).issues)
  ) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: (err as { message?: string }).message ?? 'Invalid request payload'
      }
    });
    return;
  }

  console.error('[server] Unhandled error:', err);
  res.status(500).json({ error: { code: 'INTERNAL', message: 'Internal server error' } });
};
