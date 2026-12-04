import http from 'node:http';
import { createApp } from './app.js';
import { getRepo } from './db/index.js';
import { env, useMockLlm, useMockStt } from './env.js';
import { attachRecordWs } from './ws/record.js';

async function main(): Promise<void> {
  await getRepo();
  const app = createApp();
  const server = http.createServer(app);
  attachRecordWs(server);

  server.listen(env.PORT, () => {
    console.log(`[vinxa] API + WS listening on http://localhost:${env.PORT}`);
    console.log(`[vinxa] web origin: ${env.WEB_ORIGIN}`);
    console.log(
      `[vinxa] db: ${env.DB_DRIVER} | stt: ${useMockStt() ? 'mock' : 'deepgram'} | llm: ${
        useMockLlm() ? 'mock' : env.LLM_PROVIDER
      }`
    );
  });

  const shutdown = () => {
    console.log('[vinxa] shutting down...');
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[vinxa] failed to start:', err);
  process.exit(1);
});
