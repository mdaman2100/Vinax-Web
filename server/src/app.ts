import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { allowedOrigins } from './env.js';
import { errorHandler, notFound } from './middleware/errors.js';
import { rateLimit } from './middleware/rateLimit.js';
import { actionItemsRouter } from './routes/actionItems.js';
import { askRouter } from './routes/ask.js';
import { healthRouter } from './routes/health.js';
import { meetingsRouter } from './routes/meetings.js';
import { shareRouter } from './routes/share.js';
import { webhookRouter } from './routes/webhook.js';

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' }
    })
  );

  app.use(
    cors({
      origin(origin, cb) {
        if (!origin || allowedOrigins.includes(origin)) return cb(null, true);
        cb(null, false);
      }
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use('/api', rateLimit({ windowMs: 60_000, max: 300 }));

  app.use('/api', healthRouter);
  app.use('/api', meetingsRouter);
  app.use('/api', shareRouter);
  app.use('/api', actionItemsRouter);
  app.use('/api', askRouter);
  app.use('/api', webhookRouter);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
