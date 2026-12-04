import { Router } from 'express';
import { getRepo } from '../db/index.js';
import { env, useMockLlm, useMockStt } from '../env.js';

export const healthRouter = Router();

healthRouter.get('/health', async (_req, res) => {
  let db: 'up' | 'down' = 'down';
  try {
    const repo = await getRepo();
    db = (await repo.ping()) ? 'up' : 'down';
  } catch {
    db = 'down';
  }

  res.json({
    ok: db === 'up',
    db,
    dbDriver: env.DB_DRIVER,
    stt: useMockStt() ? 'mock' : 'deepgram',
    llm: useMockLlm() ? 'mock' : env.LLM_PROVIDER,
    demoMode: env.DEMO_MODE === 'true' || useMockStt() || useMockLlm()
  });
});
